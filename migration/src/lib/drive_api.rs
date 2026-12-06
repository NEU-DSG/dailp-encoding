use std::fmt;
use std::time::Duration;

use serde::Deserialize;
use tokio::time::sleep;

/// Number of max attempts on retryable failures
const MAX_ATTEMPTS: u32 = 6;
/// base backoff delay in ms that is doubled after every retry
const BASE_DELAY: u64 = 1000;

/// Represents every way a call to the Google Drive, Sheets, or Docs API fails
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DriveError {
    /// 404 where file is in the trash
    NotFound(String),
    /// 401/403 where the file is not shared publicly
    Unauthorized(String),
    /// 403 where rate limit reached and still failing after every backoff retry
    RateLimited(String),
    /// 403 where daily limit is reached
    DailyLimit(String),
    /// File exists but is not the MIME type
    WrongMimeType { expected: String, found: String },
    /// DriveObject has no doctype from Drive properties or its SheetInput
    MissingDoctype,
    /// Missing GOOGLE_API_KEY, bad location, malformed response, etc
    Other(String),
}

/// Represents the operations performed on a DriveError
impl DriveError {
    /// Whether waiting and calling again may succeed
    pub fn is_retryable(&self) -> bool {
        matches!(self, DriveError::RateLimited(_))
    }

    /// Maps an unsuccessful status and its JSON error body into a DriveError
    pub fn classify(status: u16, body: &str) -> DriveError {
        let reasons = GoogleErrorBody::reasons(body);
        let has_reason = |wanted: &[&str]| {
            reasons
                .iter()
                .any(|reason| wanted.iter().any(|w| reason.eq_ignore_ascii_case(w)))
        };
        let message = format!("HTTP {}: {}", status, body.trim());

        match status {
            404 => DriveError::NotFound(message),
            429 => DriveError::RateLimited(message),
            401 | 403 if has_reason(&["dailyLimitExceeded", "dailyLimitExceededUnreg", "quotaExceeded"]) => {
                DriveError::DailyLimit(message)
            }
            401 | 403
                if has_reason(&[
                    "rateLimitExceeded",
                    "userRateLimitExceeded",
                    "RATE_LIMIT_EXCEEDED",
                ]) =>
            {
                DriveError::RateLimited(message)
            }
            401 | 403 => DriveError::Unauthorized(message),
            _ => DriveError::Other(message),
        }
    }
}

impl fmt::Display for DriveError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            DriveError::NotFound(msg) => write!(f, "Not found or deleted: {}", msg),
            DriveError::Unauthorized(msg) => write!(f, "Unauthorized: {}", msg),
            DriveError::RateLimited(msg) => write!(f, "Rate limited: {}", msg),
            DriveError::DailyLimit(msg) => write!(f, "Daily limit reached: {}", msg),
            DriveError::WrongMimeType { expected, found } => {
                write!(f, "Expected MIME type '{}', found '{}'", expected, found)
            }
            DriveError::MissingDoctype => write!(f, "Missing DAILP doctype"),
            DriveError::Other(msg) => write!(f, "{}", msg),
        }
    }
}

impl std::error::Error for DriveError {}

/// Represents the JSON error body Google APIs return on failures
#[derive(Debug, Deserialize)]
struct GoogleErrorBody {
    error: GoogleError,
}

/// Represents the "error" object inside a Google error body
#[derive(Debug, Deserialize)]
struct GoogleError {
    /// Required legacy reason list
    #[serde(default)]
    errors: Vec<GoogleErrorReason>,
    /// Newer reason list with newer conventions
    #[serde(default)]
    details: Vec<GoogleErrorReason>,
}

/// Represents one entry with a "reason" field in either reason list
#[derive(Debug, Deserialize)]
struct GoogleErrorReason {
    #[serde(default)]
    reason: Option<String>,
}

impl GoogleErrorBody {
    /// Collects every reason from both reason lists
    fn reasons(body: &str) -> Vec<String> {
        serde_json::from_str::<GoogleErrorBody>(body)
            .map(|parsed| {
                parsed
                    .error
                    .errors
                    .into_iter()
                    .chain(parsed.error.details)
                    .filter_map(|r| r.reason)
                    .collect()
            })
            .unwrap_or_default()
    }
}

/// Shared HTTP client so every Drive, Sheets, and Docs call reuses one connection pool
pub fn client() -> &'static reqwest::Client {
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    CLIENT.get_or_init(reqwest::Client::new)
}

/// Reads GOOGLE_API_KEY
pub fn api_key() -> Result<String, DriveError> {
    match std::env::var("GOOGLE_API_KEY") {
        Ok(key) if !key.trim().is_empty() => Ok(key),
        _ => Err(DriveError::Other(
            "GOOGLE_API_KEY environment variable is not set or empty".to_string(),
        )),
    }
}

/// Sends a request built by `build` with the following:
/// 1. retrying rate limits, 5xx responses, and network errors 
/// 2. Every other failure returns immediately so it can be reported
pub async fn send_with_backoff<F>(label: &str, build: F) -> Result<reqwest::Response, DriveError>
where
    F: Fn() -> reqwest::RequestBuilder,
{
    let mut attempt = 0;

    loop {
        attempt += 1;

        // Network errors and server errors are treated as transient
        let error = match build().send().await {
            Ok(response) if response.status().is_success() => return Ok(response),
            Ok(response) => {
                let status = response.status().as_u16();
                let body = response
                    .text()
                    .await
                    .unwrap_or_else(|_| String::from("[Failed to read error response]"));
                let error = DriveError::classify(status, &body);

                let transient = error.is_retryable() || status >= 500;
                if !transient {
                    return Err(error);
                }
                error
            }
            Err(e) => DriveError::Other(format!("Network error: {}", e)),
        };

        if attempt >= MAX_ATTEMPTS {
            return Err(error);
        }

        let delay = Duration::from_millis(BASE_DELAY * 2_u64.pow(attempt - 1));
        println!(
            "{} failed for '{}', retrying in {:?} (attempt {}/{})",
            error, label, delay, attempt, MAX_ATTEMPTS
        );
        sleep(delay).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Build a Google style error body with the given reason
    fn body(code: u16, reason: &str) -> String {
        format!(
            r#"{{"error": {{"code": {}, "message": "msg", "errors": [{{"domain": "usageLimits", "reason": "{}"}}]}}}}"#,
            code, reason
        )
    }

    /// 404 is a missing or deleted file
    #[test]
    fn classifies_not_found() {
        assert!(matches!(
            DriveError::classify(404, &body(404, "notFound")),
            DriveError::NotFound(_)
        ));
    }

    /// 403 with a daily limit when not retryable today
    #[test]
    fn classifies_daily_limit() {
        let error = DriveError::classify(403, &body(403, "dailyLimitExceeded"));
        assert!(matches!(error, DriveError::DailyLimit(_)));
        assert!(!error.is_retryable());
    }

    /// 403 with a rate limit reason and 429 are retryable
    #[test]
    fn classifies_rate_limits() {
        let error = DriveError::classify(403, &body(403, "userRateLimitExceeded"));
        assert!(matches!(error, DriveError::RateLimited(_)));
        assert!(error.is_retryable());
        assert!(matches!(
            DriveError::classify(429, "Too Many Requests"),
            DriveError::RateLimited(_)
        ));
    }

    /// Newer "details" reasons are also read
    #[test]
    fn classifies_rate_limit_from_details() {
        let body = r#"{"error": {"code": 403, "status": "PERMISSION_DENIED", "details": [{"reason": "RATE_LIMIT_EXCEEDED"}]}}"#;
        assert!(matches!(
            DriveError::classify(403, body),
            DriveError::RateLimited(_)
        ));
    }

    /// 403 without a quota with incorrect permissions 
    #[test]
    fn classifies_unauthorized() {
        assert!(matches!(
            DriveError::classify(403, &body(403, "insufficientFilePermissions")),
            DriveError::Unauthorized(_)
        ));
        assert!(matches!(
            DriveError::classify(401, "not json"),
            DriveError::Unauthorized(_)
        ));
    }

    /// Other erros
    #[test]
    fn classifies_other() {
        assert!(matches!(
            DriveError::classify(500, "Internal"),
            DriveError::Other(_)
        ));
    }
}
