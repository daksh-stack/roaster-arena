use std::env;

#[derive(Clone, Debug)]
pub struct OAuthProvider {
    pub client_id: String,
    pub client_secret: String,
}

#[derive(Clone, Debug)]
pub struct Config {
    pub database_url: String,
    pub session_secret: String,
    pub frontend_origin: String,
    pub oauth_redirect_base: String,
    pub port: u16,
    pub cookie_secure: bool,
    pub cookie_samesite: String,
    pub google: Option<OAuthProvider>,
    pub github: Option<OAuthProvider>,
}

fn required(name: &str) -> Result<String, String> {
    env::var(name)
        .ok()
        .filter(|v| !v.trim().is_empty())
        .ok_or_else(|| {
            format!("missing required environment variable {name} (see backend/.env.example)")
        })
}

fn optional_pair(id_name: &str, secret_name: &str) -> Result<Option<OAuthProvider>, String> {
    let id = env::var(id_name).ok().filter(|v| !v.trim().is_empty());
    let secret = env::var(secret_name).ok().filter(|v| !v.trim().is_empty());
    match (id, secret) {
        (Some(client_id), Some(client_secret)) => Ok(Some(OAuthProvider { client_id, client_secret })),
        (None, None) => Ok(None),
        _ => Err(format!(
            "{id_name} and {secret_name} must be set together (or both left unset; that provider's login then returns 503)"
        )),
    }
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let database_url = required("DATABASE_URL")?;
        let session_secret = required("SESSION_SECRET")?;
        if session_secret.len() < 32 {
            return Err("SESSION_SECRET must be at least 32 characters".into());
        }
        let frontend_origin = required("FRONTEND_ORIGIN")?
            .trim_end_matches('/')
            .to_string();
        let parsed = url::Url::parse(&frontend_origin).map_err(|_| {
            "FRONTEND_ORIGIN must be a valid origin URL, e.g. http://localhost:5173".to_string()
        })?;
        if !matches!(parsed.scheme(), "http" | "https") || parsed.host_str().is_none() {
            return Err("FRONTEND_ORIGIN must be an http(s) origin".into());
        }
        let oauth_redirect_base = env::var("OAUTH_REDIRECT_BASE_URL")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .unwrap_or_else(|| "http://localhost:8080".into())
            .trim_end_matches('/')
            .to_string();
        let port: u16 = env::var("PORT")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .map(|v| v.parse().map_err(|_| "PORT must be a number".to_string()))
            .transpose()?
            .unwrap_or(8080);
        // Secure cookies by default on https frontends; explicit env wins.
        // Local http dev (compose) sets COOKIE_SECURE=false.
        let cookie_secure = match env::var("COOKIE_SECURE")
            .ok()
            .filter(|v| !v.trim().is_empty())
        {
            Some(v) => matches!(v.to_ascii_lowercase().as_str(), "1" | "true" | "yes"),
            None => parsed.scheme() == "https",
        };
        // Lax works same-site/local. Cross-site prod (e.g. Cloudflare Pages
        // frontend + Render backend) needs COOKIE_SAMESITE=none + Secure,
        // otherwise browsers will not send the session cookie on fetch().
        let cookie_samesite = env::var("COOKIE_SAMESITE")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .unwrap_or_else(|| "lax".into())
            .to_ascii_lowercase();
        if !matches!(cookie_samesite.as_str(), "lax" | "none") {
            return Err("COOKIE_SAMESITE must be 'lax' or 'none'".into());
        }
        if cookie_samesite == "none" && !cookie_secure {
            return Err("COOKIE_SAMESITE=none requires COOKIE_SECURE=true (https)".into());
        }
        Ok(Self {
            database_url,
            session_secret,
            frontend_origin,
            oauth_redirect_base,
            port,
            cookie_secure,
            cookie_samesite,
            google: optional_pair("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET")?,
            github: optional_pair("GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET")?,
        })
    }
}
