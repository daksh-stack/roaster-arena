//! OAuth (Google/GitHub authorization-code) + DB-backed sessions + CSRF.
//! Session cookie: random token, only HMAC hash stored. CSRF: double-submit
//! (readable csrf cookie + x-csrf-token header, checked against stored hash).

use crate::config::Config;
use crate::error::{ApiError, ApiResult};
use crate::models::{User, USER_SELECT};
use crate::validation::handle_base;
use crate::AppState;
use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Redirect, Response};
use axum::Json;
use hmac::{Hmac, Mac};
use rand::RngCore;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use uuid::Uuid;

type HmacSha256 = Hmac<Sha256>;
pub const SESSION_COOKIE: &str = "roast_session";
pub const CSRF_COOKIE: &str = "roast_csrf";
const SESSION_DAYS: i64 = 30;

pub fn random_token() -> String {
    let mut bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    hex::encode(bytes)
}

pub fn hash_token(secret: &str, token: &str) -> String {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).expect("hmac key any length");
    mac.update(token.as_bytes());
    hex::encode(mac.finalize().into_bytes())
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    a.len() == b.len()
        && a.bytes()
            .zip(b.bytes())
            .fold(0u8, |acc, (x, y)| acc | (x ^ y))
            == 0
}

pub fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get(header::COOKIE)?.to_str().ok()?;
    raw.split(';').find_map(|part| {
        let (k, v) = part.trim().split_once('=')?;
        (k == name).then(|| v.to_string())
    })
}

fn cookie(
    cfg: &Config,
    name: &str,
    value: &str,
    http_only: bool,
    max_age: i64,
    path: &str,
) -> String {
    let samesite = if cfg.cookie_samesite == "none" {
        "None"
    } else {
        "Lax"
    };
    format!(
        "{name}={value}; Path={path}; Max-Age={max_age}; SameSite={samesite}{}{}",
        if http_only { "; HttpOnly" } else { "" },
        if cfg.cookie_secure { "; Secure" } else { "" }
    )
}

pub struct SessionUser {
    pub user: User,
    pub token_hash: String,
}

/// Resolve the session cookie to a user, or None for visitors/expired sessions.
pub async fn current_user(state: &AppState, headers: &HeaderMap) -> Option<SessionUser> {
    let token = cookie_value(headers, SESSION_COOKIE)?;
    let token_hash = hash_token(&state.config.session_secret, &token);
    let row: Option<(Uuid,)> =
        sqlx::query_as("SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > now()")
            .bind(&token_hash)
            .fetch_optional(&state.pool)
            .await
            .ok()?;
    let (user_id,) = row?;
    let user = sqlx::query_as::<_, User>(&format!("{USER_SELECT} WHERE u.id = $1"))
        .bind(user_id)
        .fetch_optional(&state.pool)
        .await
        .ok()??;
    Some(SessionUser { user, token_hash })
}

pub async fn require_user(state: &AppState, headers: &HeaderMap) -> ApiResult<SessionUser> {
    current_user(state, headers)
        .await
        .ok_or_else(ApiError::unauthenticated)
}

/// CSRF token for a session, derived server-side from the stored session
/// token hash: HMAC(secret, "csrf:" + token_hash). Step 4 change: the
/// readable csrf cookie cannot be read by frontend JS when frontend and
/// backend are cross-site (Cloudflare Pages + Render), so GET /auth/me
/// returns this token in JSON (strict-CORS origin only) and the frontend
/// keeps it in memory. The cookie is still set for same-site debugging.
/// An attacker needs SESSION_SECRET to forge it; a DB leak alone is not
/// enough, and the token dies with the session.
pub fn csrf_token_for(state: &AppState, token_hash: &str) -> String {
    hash_token(&state.config.session_secret, &format!("csrf:{token_hash}"))
}

/// CSRF: header must match the session's derived CSRF token.
pub fn check_csrf(state: &AppState, session: &SessionUser, headers: &HeaderMap) -> ApiResult<()> {
    let provided = headers
        .get("x-csrf-token")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| ApiError::forbidden("Missing CSRF token. Reload and try again."))?;
    let expected = csrf_token_for(state, &session.token_hash);
    if constant_time_eq(provided, &expected) {
        Ok(())
    } else {
        Err(ApiError::forbidden(
            "CSRF check failed. Reload and try again.",
        ))
    }
}

async fn create_session(state: &AppState, user_id: Uuid) -> ApiResult<Vec<String>> {
    let token = random_token();
    let token_hash = hash_token(&state.config.session_secret, &token);
    let csrf = csrf_token_for(state, &token_hash);
    let _ = sqlx::query("DELETE FROM sessions WHERE expires_at <= now()")
        .execute(&state.pool)
        .await;
    sqlx::query(
        "INSERT INTO sessions (user_id, token_hash, csrf_hash, expires_at)
         VALUES ($1, $2, $3, now() + ($4 || ' days')::interval)",
    )
    .bind(user_id)
    .bind(&token_hash)
    .bind(hash_token(&state.config.session_secret, &csrf))
    .bind(SESSION_DAYS.to_string())
    .execute(&state.pool)
    .await?;
    let max_age = SESSION_DAYS * 24 * 3600;
    Ok(vec![
        cookie(&state.config, SESSION_COOKIE, &token, true, max_age, "/"),
        cookie(&state.config, CSRF_COOKIE, &csrf, false, max_age, "/"),
    ])
}

// ---------- OAuth ----------

#[derive(Deserialize)]
pub struct CallbackQuery {
    code: Option<String>,
    state: Option<String>,
    error: Option<String>,
}

fn provider_config<'a>(
    cfg: &'a Config,
    provider: &str,
) -> ApiResult<&'a crate::config::OAuthProvider> {
    if !matches!(provider, "google" | "github") {
        return Err(ApiError::not_found("Provider"));
    }
    let found = match provider {
        "google" => cfg.google.as_ref(),
        "github" => cfg.github.as_ref(),
        _ => None,
    };
    found.ok_or_else(|| {
        ApiError::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "oauth_not_configured",
            format!("{provider} login is not configured on this server yet."),
        )
    })
}

pub async fn oauth_start(
    State(state): State<AppState>,
    Path(provider): Path<String>,
) -> ApiResult<Response> {
    let cfg = &state.config;
    let creds = provider_config(cfg, &provider)?;
    let oauth_state = random_token();
    let redirect_uri = format!("{}/auth/{provider}/callback", cfg.oauth_redirect_base);
    let mut cookies = vec![cookie(
        cfg,
        "roast_oauth_state",
        &oauth_state,
        true,
        600,
        "/auth",
    )];

    let authorize_url = match provider.as_str() {
        "google" => {
            // PKCE S256 for Google.
            let verifier = random_token();
            let challenge = {
                use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
                URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
            };
            cookies.push(cookie(cfg, "roast_pkce", &verifier, true, 600, "/auth"));
            let mut u = url::Url::parse("https://accounts.google.com/o/oauth2/v2/auth").unwrap();
            u.query_pairs_mut()
                .append_pair("client_id", &creds.client_id)
                .append_pair("redirect_uri", &redirect_uri)
                .append_pair("response_type", "code")
                .append_pair("scope", "openid email profile")
                .append_pair("state", &oauth_state)
                .append_pair("code_challenge", &challenge)
                .append_pair("code_challenge_method", "S256");
            u.to_string()
        }
        "github" => {
            let mut u = url::Url::parse("https://github.com/login/oauth/authorize").unwrap();
            u.query_pairs_mut()
                .append_pair("client_id", &creds.client_id)
                .append_pair("redirect_uri", &redirect_uri)
                .append_pair("scope", "read:user user:email")
                .append_pair("state", &oauth_state);
            u.to_string()
        }
        _ => return Err(ApiError::not_found("Provider")),
    };

    let mut resp = Redirect::to(&authorize_url).into_response();
    for c in cookies {
        resp.headers_mut()
            .append(header::SET_COOKIE, HeaderValue::from_str(&c).unwrap());
    }
    Ok(resp)
}

struct Profile {
    provider_user_id: String,
    handle_hint: String,
    display_name: String,
    avatar_url: Option<String>,
    email: Option<String>,
}

async fn fetch_profile(
    state: &AppState,
    provider: &str,
    code: &str,
    pkce_verifier: Option<&str>,
) -> ApiResult<Profile> {
    let cfg = &state.config;
    let creds = provider_config(cfg, provider)?;
    let redirect_uri = format!("{}/auth/{provider}/callback", cfg.oauth_redirect_base);
    let http = &state.http;
    let fail = |what: &str| {
        eprintln!("oauth {provider} failed at {what}");
        ApiError::new(
            StatusCode::BAD_GATEWAY,
            "oauth_failed",
            "Login provider hiccup. Try again.",
        )
    };

    match provider {
        "google" => {
            let mut form = vec![
                ("client_id", creds.client_id.as_str()),
                ("client_secret", creds.client_secret.as_str()),
                ("code", code),
                ("grant_type", "authorization_code"),
                ("redirect_uri", redirect_uri.as_str()),
            ];
            if let Some(v) = pkce_verifier {
                form.push(("code_verifier", v));
            }
            let token: serde_json::Value = http
                .post("https://oauth2.googleapis.com/token")
                .form(&form)
                .send()
                .await
                .map_err(|_| fail("token request"))?
                .error_for_status()
                .map_err(|_| fail("token status"))?
                .json()
                .await
                .map_err(|_| fail("token json"))?;
            let access = token["access_token"]
                .as_str()
                .ok_or_else(|| fail("no access_token"))?;
            let info: serde_json::Value = http
                .get("https://openidconnect.googleapis.com/v1/userinfo")
                .bearer_auth(access)
                .send()
                .await
                .map_err(|_| fail("userinfo request"))?
                .error_for_status()
                .map_err(|_| fail("userinfo status"))?
                .json()
                .await
                .map_err(|_| fail("userinfo json"))?;
            let sub = info["sub"]
                .as_str()
                .ok_or_else(|| fail("no sub"))?
                .to_string();
            let email = info["email"].as_str().map(str::to_string);
            let name = info["name"].as_str().unwrap_or("Sensei").to_string();
            let hint = email
                .as_deref()
                .and_then(|e| e.split('@').next())
                .unwrap_or(&name)
                .to_string();
            Ok(Profile {
                provider_user_id: sub,
                handle_hint: hint,
                display_name: name.chars().take(80).collect(),
                avatar_url: info["picture"].as_str().map(str::to_string),
                email,
            })
        }
        "github" => {
            let token: serde_json::Value = http
                .post("https://github.com/login/oauth/access_token")
                .header(header::ACCEPT, "application/json")
                .form(&[
                    ("client_id", creds.client_id.as_str()),
                    ("client_secret", creds.client_secret.as_str()),
                    ("code", code),
                    ("redirect_uri", redirect_uri.as_str()),
                ])
                .send()
                .await
                .map_err(|_| fail("token request"))?
                .error_for_status()
                .map_err(|_| fail("token status"))?
                .json()
                .await
                .map_err(|_| fail("token json"))?;
            let access = token["access_token"]
                .as_str()
                .ok_or_else(|| fail("no access_token"))?;
            let info: serde_json::Value = http
                .get("https://api.github.com/user")
                .bearer_auth(access)
                .header(header::USER_AGENT, "roastarena-backend")
                .header(header::ACCEPT, "application/vnd.github+json")
                .send()
                .await
                .map_err(|_| fail("user request"))?
                .error_for_status()
                .map_err(|_| fail("user status"))?
                .json()
                .await
                .map_err(|_| fail("user json"))?;
            let id = info["id"]
                .as_i64()
                .ok_or_else(|| fail("no id"))?
                .to_string();
            let login = info["login"].as_str().unwrap_or("sensei").to_string();
            Ok(Profile {
                provider_user_id: id,
                handle_hint: login.clone(),
                display_name: info["name"]
                    .as_str()
                    .unwrap_or(&login)
                    .chars()
                    .take(80)
                    .collect(),
                avatar_url: info["avatar_url"].as_str().map(str::to_string),
                email: info["email"].as_str().map(str::to_string),
            })
        }
        _ => Err(ApiError::not_found("Provider")),
    }
}

/// Insert-or-fetch the user; handle collisions get a numeric suffix.
async fn upsert_user(state: &AppState, provider: &str, profile: &Profile) -> ApiResult<Uuid> {
    if let Some((id,)) = sqlx::query_as::<_, (Uuid,)>(
        "SELECT id FROM users WHERE provider = $1 AND provider_user_id = $2",
    )
    .bind(provider)
    .bind(&profile.provider_user_id)
    .fetch_optional(&state.pool)
    .await?
    {
        sqlx::query(
            "UPDATE users SET display_name = $2, avatar_url = $3, email = COALESCE($4, email), updated_at = now() WHERE id = $1",
        )
        .bind(id)
        .bind(&profile.display_name)
        .bind(&profile.avatar_url)
        .bind(&profile.email)
        .execute(&state.pool)
        .await?;
        return Ok(id);
    }
    let base = handle_base(&profile.handle_hint);
    for attempt in 0..50 {
        let handle = if attempt == 0 {
            base.clone()
        } else {
            let suffix = format!("_{}", attempt + 1);
            let keep = 30usize.saturating_sub(suffix.len());
            format!("{}{suffix}", base.chars().take(keep).collect::<String>())
        };
        let inserted = sqlx::query_as::<_, (Uuid,)>(
            "INSERT INTO users (provider, provider_user_id, handle, display_name, avatar_url, email)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        )
        .bind(provider)
        .bind(&profile.provider_user_id)
        .bind(&handle)
        .bind(&profile.display_name)
        .bind(&profile.avatar_url)
        .bind(&profile.email)
        .fetch_one(&state.pool)
        .await;
        match inserted {
            Ok((id,)) => return Ok(id),
            Err(sqlx::Error::Database(db)) if db.is_unique_violation() => continue,
            Err(e) => return Err(e.into()),
        }
    }
    Err(ApiError::internal())
}

pub async fn oauth_callback(
    State(state): State<AppState>,
    Path(provider): Path<String>,
    Query(query): Query<CallbackQuery>,
    headers: HeaderMap,
) -> ApiResult<Response> {
    let cfg = state.config.clone();
    // Fixed allow-listed redirect target: frontend origin only, no open redirect.
    let fail_redirect = format!("{}/?auth_error=1#/login", cfg.frontend_origin);

    let state_ok = match (&query.state, cookie_value(&headers, "roast_oauth_state")) {
        (Some(given), Some(expected)) => constant_time_eq(given, &expected),
        _ => false,
    };
    if query.error.is_some() || !state_ok {
        return Ok(Redirect::to(&fail_redirect).into_response());
    }
    let code = match &query.code {
        Some(c) => c.clone(),
        None => return Ok(Redirect::to(&fail_redirect).into_response()),
    };
    let pkce = cookie_value(&headers, "roast_pkce");
    let profile = match fetch_profile(&state, &provider, &code, pkce.as_deref()).await {
        Ok(p) => p,
        Err(_) => return Ok(Redirect::to(&fail_redirect).into_response()),
    };
    let user_id = upsert_user(&state, &provider, &profile).await?;
    let mut cookies = create_session(&state, user_id).await?;
    cookies.push(cookie(&cfg, "roast_oauth_state", "", true, 0, "/auth"));
    cookies.push(cookie(&cfg, "roast_pkce", "", true, 0, "/auth"));

    let mut resp = Redirect::to(&format!("{}/#/", cfg.frontend_origin)).into_response();
    for c in cookies {
        resp.headers_mut()
            .append(header::SET_COOKIE, HeaderValue::from_str(&c).unwrap());
    }
    Ok(resp)
}

/// GET /auth/me -> User + csrf_token (Step 4, see csrf_token_for).
/// The token is for the x-csrf-token header on mutations; frontend keeps
/// it in memory only, never localStorage.
pub async fn me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    let session = require_user(&state, &headers).await?;
    let mut body = serde_json::to_value(&session.user).map_err(|_| ApiError::internal())?;
    body["csrf_token"] = serde_json::json!(csrf_token_for(&state, &session.token_hash));
    Ok(Json(body))
}

pub async fn logout(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<Response> {
    let session = require_user(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
        .bind(&session.token_hash)
        .execute(&state.pool)
        .await?;
    let mut resp = StatusCode::NO_CONTENT.into_response();
    for c in [
        cookie(&state.config, SESSION_COOKIE, "", true, 0, "/"),
        cookie(&state.config, CSRF_COOKIE, "", false, 0, "/"),
    ] {
        resp.headers_mut()
            .append(header::SET_COOKIE, HeaderValue::from_str(&c).unwrap());
    }
    Ok(resp)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::Config;
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};

    fn test_state(secret: &str) -> AppState {
        AppState {
            pool: sqlx::postgres::PgPoolOptions::new()
                .connect_lazy("postgres://unused:unused@localhost/unused")
                .unwrap(),
            config: Arc::new(Config {
                database_url: "postgres://unused".into(),
                session_secret: secret.into(),
                frontend_origin: "http://localhost:5173".into(),
                oauth_redirect_base: "http://localhost:8080".into(),
                port: 8080,
                cookie_secure: false,
                cookie_samesite: "lax".into(),
                google: None,
                github: None,
            }),
            http: reqwest::Client::new(),
            rate_limits: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    #[tokio::test]
    async fn csrf_derivation_is_deterministic_and_session_bound() {
        let state = test_state("test-secret-at-least-32-chars-long!!");
        let a = csrf_token_for(&state, "hash-a");
        assert_eq!(a, csrf_token_for(&state, "hash-a"));
        assert_ne!(a, csrf_token_for(&state, "hash-b"));
        // Different server secret -> different token (DB leak alone insufficient).
        let other = test_state("other-secret-at-least-32-chars-long!");
        assert_ne!(a, csrf_token_for(&other, "hash-a"));
        // CSRF token is not the session token hash itself.
        assert_ne!(a, "hash-a");
    }

    #[test]
    fn hash_token_depends_on_secret() {
        assert_ne!(hash_token("s1", "tok"), hash_token("s2", "tok"));
        assert_eq!(hash_token("s1", "tok"), hash_token("s1", "tok"));
        assert_eq!(hash_token("s1", "tok").len(), 64); // hex sha256
    }

    #[test]
    fn cookie_parsing() {
        let mut h = HeaderMap::new();
        h.insert(
            header::COOKIE,
            HeaderValue::from_static("a=1; roast_session=abc123; roast_csrf=xyz"),
        );
        assert_eq!(cookie_value(&h, SESSION_COOKIE).as_deref(), Some("abc123"));
        assert_eq!(cookie_value(&h, CSRF_COOKIE).as_deref(), Some("xyz"));
        assert_eq!(cookie_value(&h, "missing"), None);
        assert_eq!(cookie_value(&HeaderMap::new(), SESSION_COOKIE), None);
    }

    #[test]
    fn constant_time_eq_basics() {
        assert!(constant_time_eq("abc", "abc"));
        assert!(!constant_time_eq("abc", "abd"));
        assert!(!constant_time_eq("abc", "abcd"));
        assert!(constant_time_eq("", ""));
    }

    #[tokio::test]
    async fn check_csrf_missing_and_wrong() {
        let state = test_state("test-secret-at-least-32-chars-long!!");
        let session = SessionUser {
            user: User {
                id: Uuid::nil(),
                handle: "tester".into(),
                display_name: "Tester".into(),
                avatar_url: None,
                role: "user".into(),
                attack_count: 0,
                give_to_get_waived: false,
                created_at: chrono::Utc::now(),
            },
            token_hash: "hash-a".into(),
        };
        assert!(check_csrf(&state, &session, &HeaderMap::new()).is_err());
        let mut wrong = HeaderMap::new();
        wrong.insert("x-csrf-token", HeaderValue::from_static("nope"));
        assert!(check_csrf(&state, &session, &wrong).is_err());
        let mut right = HeaderMap::new();
        right.insert(
            "x-csrf-token",
            HeaderValue::from_str(&csrf_token_for(&state, "hash-a")).unwrap(),
        );
        assert!(check_csrf(&state, &session, &right).is_ok());
    }
}
