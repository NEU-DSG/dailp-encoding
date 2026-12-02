use anyhow::{ensure, Context};
use dailp::auth::{JWTUserInfo, UserInfo};
use jsonwebtoken::{jwk::JwkSet, Algorithm, DecodingKey, Validation};
use lambda_http::tower::load;
use std::time::{Duration, Instant};
use std::{env, fs::File, io::BufReader, path::PathBuf};
use tokio::sync::Mutex;

const JWKS_TTL: Duration = Duration::from_secs(3600);
const REFRESH_COOLDOWN: Duration = Duration::from_secs(30);

#[derive(Default)]
struct JwksCache {
    keys: Option<(Instant, JwkSet)>,
    last_attempt: Option<Instant>,
}

pub struct Verifier {
    pub jwks_url: String,
    pub validation: Validation,
    client: reqwest::Client,
    cache: Mutex<JwksCache>,
}

fn required_env(name: &str) -> anyhow::Result<String> {
    env::var(name).with_context(|| format!("missing required env var {name}"))
}

impl Verifier {
    pub fn from_env() -> anyhow::Result<Self> {
        let region = required_env("DAILP_AWS_REGION")?;
        let user_pool = required_env("DAILP_USER_POOL")?;
        let app_client = required_env("DAILP_USER_POOL_CLIENT")?;

        let issuer = format!("https://cognito-idp.{region}.amazonaws.com/{user_pool}");
        let jwks_url = format!("{issuer}/.well-known/jwks.json");

        Ok(Self {
            client: Self::make_request_client(),
            jwks_url,
            validation: Self::make_validation_set(&issuer, &app_client),
            cache: Mutex::new(JwksCache::default()),
        })
    }

    fn make_request_client() -> reqwest::Client {
        reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap()
    }

    fn make_validation_set(issuer: &str, app_client: &str) -> Validation {
        let mut validation = Validation::new(Algorithm::RS256);

        validation.set_issuer(&[issuer]);
        validation.set_audience(&[app_client]);
        validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
        return validation;
    }

    async fn fetch_jwks(&self) -> anyhow::Result<JwkSet> {
        let response = self.client.get(&self.jwks_url).send().await?;
        ensure!(
            response.status().is_success(),
            "Cognito JWKS returned {}",
            response.status()
        );

        response
            .json::<JwkSet>()
            .await
            .context("failed to decode Cognito JWKS")
    }

    pub async fn warm_up(&self) -> anyhow::Result<()> {
        let mut cache = self.cache.lock().await;

        if cache
            .keys
            .as_ref()
            .is_some_and(|(fetched_at, _)| fetched_at.elapsed() < JWKS_TTL)
        {
            return Ok(());
        }

        self.refresh_jwks(&mut cache).await
    }

    pub async fn key_for(&self, kid: &str) -> anyhow::Result<DecodingKey> {
        let mut cache = self.cache.lock().await;

        let cached_key = cache
            .keys
            .as_ref()
            .filter(|(fetched_at, _)| fetched_at.elapsed() < JWKS_TTL)
            .and_then(|(_, keys)| keys.find(kid));

        if let Some(key) = cached_key {
            return Ok(DecodingKey::from_jwk(key)?);
        }

        self.refresh_jwks(&mut cache).await?;
        let key = cache
            .keys
            .as_ref()
            .and_then(|(_, keys)| keys.find(kid))
            .context("No matching Cognito signing key")?;
        Ok(DecodingKey::from_jwk(key)?)
    }

    async fn refresh_jwks(&self, cache: &mut JwksCache) -> anyhow::Result<()> {
        ensure!(
            !cache
                .last_attempt
                .is_some_and(|t| t.elapsed() < REFRESH_COOLDOWN),
            "No usable Cognito signing key; refresh is on cooldown"
        );

        cache.last_attempt = Some(Instant::now());

        let keys = self.fetch_jwks().await?;
        cache.keys = Some((Instant::now(), keys));
        Ok(())
    }
}

/// Load the set of keys that can be used to validate Cognito identity tokens
fn get_jwk_set() -> Result<JwkSet, serde_json::Error> {
    // this file is pulled from:
    // https://cognito-idp.<Region>.amazonaws.com/<userPoolId>/.well-known/jwks.json
    serde_json::from_str::<JwkSet>(include_str!("dailp_user_pool_jwks.json"))
}

/// Construct a jsonwebtoken valdiation scheme that is compliant with AWS JWT validation guidelines.
/// https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-tokens-verifying-a-jwt.html
fn cognito_validation() -> Result<Validation, anyhow::Error> {
    let mut validation = Validation::new(jsonwebtoken::Algorithm::RS256);
    validation.set_audience(&[std::env::var("DAILP_USER_POOL_CLIENT")?]); // app client ID
    validation.set_issuer(&[format!(
        "https://cognito-idp.{}.amazonaws.com/{}",
        std::env::var("DAILP_AWS_REGION")?,
        std::env::var("DAILP_USER_POOL")?
    )]);
    Ok(validation)
}

fn load_local_jwk_set() -> anyhow::Result<JwkSet> {
    let path = PathBuf::from(
        env::var_os("DAILP_COGNITO_JWKS_PATH")
            .context("DAILP_COGNITO_JWKS_PATH must be set when TF_STAGE is local")?,
    );

    let file = File::open(&path)
        .with_context(|| format!("failed to open Cognito JWKS at {}", path.display()))?;

    serde_json::from_reader(BufReader::new(file))
        .with_context(|| format!("failed to parse Cognito JWKS at {}", path.display()))
}

const BEARER: &str = "Bearer ";
pub fn user_info_from_existing_keys(auth: &str) -> Result<UserInfo, anyhow::Error> {
    let token = auth.trim_start_matches(BEARER);
    let header = jsonwebtoken::decode_header(token)?;

    let (key_set, validation) = if matches!(std::env::var("TF_STAGE").as_deref(), Ok("local")) {
        let key_set = load_local_jwk_set()?;

        let pool = std::env::var("DAILP_USER_POOL")
            .with_context(|| "DAILP_USER_POOL must be set when TF_STAGE is local")?;

        let issuer_base = std::env::var("DAILP_COGNITO_ISSUER_BASE")
            .with_context(|| "DAILP_COGNITO_ISSUER_BASE must be set when TF_STAGE is local")?;

        let client_pool = std::env::var("DAILP_USER_POOL_CLIENT")
            .with_context(|| "DAILP_USER_POOL_CLIENT must be set when TF_STAGE is local")?;

        let mut validation = Validation::new(jsonwebtoken::Algorithm::RS256);
        validation.set_issuer(&[format!("{issuer_base}/{pool}")]);
        validation.set_audience(&[client_pool]);
        validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
        (key_set, validation)
    } else {
        (get_jwk_set()?, cognito_validation()?)
    };

    match header.kid.and_then(|token_kid| key_set.find(&token_kid)) {
        Some(key) => {
            let decoded = jsonwebtoken::decode::<JWTUserInfo>(
                token,
                &jsonwebtoken::DecodingKey::from_jwk(key)?,
                &validation,
            )?;
            Ok(decoded.claims.0)
        }
        _ => Err(anyhow::format_err!(
            "No matching validation key found for JWT"
        )),
    }
}

pub async fn user_info_from_authorization(
    auth: &str,
    verifier: Option<&Verifier>,
) -> anyhow::Result<UserInfo> {
    if !matches!(env::var("TF_STAGE").as_deref(), Ok("staging")) {
        return user_info_from_existing_keys(auth);
    }

    let verifier = verifier.context("Cognito verifier is required in staging")?;

    let token = auth
        .strip_prefix(BEARER)
        .context("Expected a bearer token")?;

    let header = jsonwebtoken::decode_header(token)?;
    ensure!(
        header.alg == Algorithm::RS256,
        "Unexpected JWT signing algorithm"
    );
    let kid = header
        .kid
        .as_deref()
        .filter(|id| !id.is_empty())
        .context("JWT is missing a signing key ID")?;

    let key = verifier.key_for(kid).await?;
    let claims =
        jsonwebtoken::decode::<serde_json::Value>(token, &key, &verifier.validation)?.claims;

    ensure!(
        claims.get("token_use").and_then(|value| value.as_str()) == Some("id"),
        "Expected a Cognito ID token"
    );

    let JWTUserInfo(user) = serde_json::from_value(claims)?;
    Ok(user)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::future::Future;
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
    use tokio::net::TcpListener;

    #[tokio::test]
    async fn fresh_cached_key_is_used_without_refresh() -> anyhow::Result<()> {
        let (keys, kid) = jwks_fixture()?;

        let verifier = Verifier {
            client: Verifier::make_request_client(),
            jwks_url: "not-a-url".into(),
            validation: Validation::new(Algorithm::RS256),
            cache: Mutex::new(JwksCache {
                keys: Some((Instant::now(), keys)),
                last_attempt: None,
            }),
        };

        verifier.key_for(&kid).await?;
        assert!(verifier.cache.lock().await.last_attempt.is_none());
        Ok(())
    }

    #[tokio::test]
    async fn fetches_jwks_once_then_reuses_cached_key() -> anyhow::Result<()> {
        let (keys, kid) = jwks_fixture()?;
        let (url, serve_once) = mock_jwks_once(keys).await?;
        let verifier = test_verifier(url, JwksCache::default())?;

        let lookups = async {
            verifier.key_for(&kid).await.context("cold-cache lookup")?;
            verifier.key_for(&kid).await.context("warm-cache lookup")?;
            Ok::<(), anyhow::Error>(())
        };

        tokio::time::timeout(Duration::from_secs(5), async {
            tokio::try_join!(serve_once, lookups)
        })
        .await??;

        Ok(())
    }

    #[tokio::test]
    async fn expired_cache_is_refreshed_and_replaced() -> anyhow::Result<()> {
        let (keys, kid) = jwks_fixture()?;
        let mut expired_keys = keys.clone();
        let retired_kid = "retired-test-key";
        let mut retired_key = expired_keys.keys[0].clone();
        retired_key.common.key_id = Some(retired_kid.into());
        expired_keys.keys.push(retired_key);

        let (url, serve_once) = mock_jwks_once(keys).await?;
        let verifier = test_verifier(
            url,
            JwksCache {
                keys: Some((Instant::now() - JWKS_TTL, expired_keys)),
                last_attempt: None,
            },
        )?;

        tokio::time::timeout(Duration::from_secs(5), async {
            tokio::try_join!(serve_once, verifier.key_for(&kid))
        })
        .await??;

        let cache = verifier.cache.lock().await;
        let (fetched_at, keys) = cache.keys.as_ref().context("missing refreshed keys")?;
        assert!(fetched_at.elapsed() < JWKS_TTL);
        assert!(keys.find(retired_kid).is_none());
        Ok(())
    }

    #[tokio::test]
    async fn warm_up_fetches_once_and_reuses_fresh_keys() -> anyhow::Result<()> {
        let (keys, kid) = jwks_fixture()?;
        let (url, serve_once) = mock_jwks_once(keys).await?;
        let verifier = test_verifier(url, JwksCache::default())?;

        tokio::time::timeout(Duration::from_secs(5), async {
            tokio::try_join!(serve_once, verifier.warm_up())
        })
        .await??;

        verifier.warm_up().await?;
        verifier.key_for(&kid).await?;
        Ok(())
    }

    fn jwks_fixture() -> anyhow::Result<(JwkSet, String)> {
        let keys = get_jwk_set()?;
        let kid = keys
            .keys
            .iter()
            .find_map(|key| key.common.key_id.clone())
            .context("embedded JWKS has no key ID")?;
        Ok((keys, kid))
    }

    fn test_verifier(url: impl Into<String>, cache: JwksCache) -> anyhow::Result<Verifier> {
        Ok(Verifier {
            client: reqwest::Client::builder().no_proxy().build()?,
            jwks_url: url.into(),
            validation: Validation::new(Algorithm::RS256),
            cache: Mutex::new(cache),
        })
    }

    async fn mock_jwks_once(
        keys: JwkSet,
    ) -> anyhow::Result<(String, impl Future<Output = anyhow::Result<()>>)> {
        let body = serde_json::to_string(&keys)?;
        let listener = TcpListener::bind("127.0.0.1:0").await?;
        let url = format!("http://{}/.well-known/jwks.json", listener.local_addr()?);

        let serve_once = async move {
            let (stream, _) = listener.accept().await?;
            // force second HTTP request to fail.
            drop(listener);

            let mut stream = BufReader::new(stream);
            let mut line = String::new();
            stream.read_line(&mut line).await?;
            ensure!(
                line.starts_with("GET /.well-known/jwks.json "),
                "unexpected request: {line:?}"
            );

            while line != "\r\n" {
                line.clear();
                ensure!(
                    stream.read_line(&mut line).await? != 0,
                    "incomplete HTTP request"
                );
            }

            let response = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n\
                    Content-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len(),
            );
            stream.get_mut().write_all(response.as_bytes()).await?;
            Ok(())
        };

        Ok((url, serve_once))
    }
}
