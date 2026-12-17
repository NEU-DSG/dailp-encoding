use anyhow::{ensure, Context};
use reqwest::{redirect, Client};
use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Deserialize)]
struct SiteverifyResponse {
    success: bool,
    hostname: Option<String>,
}

impl SiteverifyResponse {
    fn accepts(&self, expected_hostname: Option<&str>) -> bool {
        self.success && expected_hostname.is_none_or(|host| self.hostname.as_deref() == Some(host))
    }
}

pub async fn validate_token(
    token: String,
    expected_hostname: Option<&str>,
) -> anyhow::Result<bool> {
    const TURNSTILE_API: &str = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
    if token.trim().is_empty() || token.len() > 2048 {
        return Ok(false);
    }

    let secret = std::env::var("TURNSTILE_SECRET_KEY").context("Missing Turnstile secret")?;
    ensure!(!secret.trim().is_empty(), "Empty Turnstile secret");

    let response = Client::builder()
        .timeout(Duration::from_secs(5))
        .redirect(redirect::Policy::none())
        .build()?
        .post(TURNSTILE_API)
        .form(&[("secret", &secret), ("response", &token)])
        .send()
        .await?;

    ensure!(
        response.status().is_success(),
        "Turnstile Siteverify returned {}",
        response.status()
    );

    let response = response.json::<SiteverifyResponse>().await?;
    Ok(response.accepts(expected_hostname))
}

// Even though a dedicated struct for inputs is overkill for now,
// we expect more service integrations soon for our backup strategy
#[derive(Deserialize, Serialize, Debug)]
pub struct OutboundRequest {
    pub data: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn successful_response_must_match_the_expected_hostname() {
        let response = SiteverifyResponse {
            success: true,
            hostname: Some("staging.example.test".into()),
        };
        assert!(response.accepts(Some("staging.example.test")));
        assert!(!response.accepts(Some("other.example.test")));
    }

    #[test]
    fn staging_rejects_missing_hostname_and_failed_verification() {
        let host = Some("staging.example.test");
        let missing_hostname = SiteverifyResponse {
            success: true,
            hostname: None,
        };
        assert!(!missing_hostname.accepts(host));
        assert!(missing_hostname.accepts(None));

        let failed = SiteverifyResponse {
            success: false,
            hostname: host.map(str::to_owned),
        };
        assert!(!failed.accepts(host));
        assert!(!failed.accepts(None));
    }
}
