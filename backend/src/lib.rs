//! RoastArena backend library: router construction shared by the binary
//! (main.rs) and the integration tests (tests/api.rs, Step 5).

pub mod auth;
pub mod config;
pub mod error;
pub mod models;
pub mod routes;
pub mod validation;

use axum::extract::DefaultBodyLimit;
use axum::http::{header, HeaderName, HeaderValue, Method};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::{get, post};
use axum::Router;
use config::Config;
use error::ApiError;
use sqlx::PgPool;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tower_http::cors::CorsLayer;
use uuid::Uuid;

pub type RateLimitMap = Arc<Mutex<HashMap<(Uuid, &'static str), Vec<Instant>>>>;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub config: Arc<Config>,
    pub http: reqwest::Client,
    pub rate_limits: RateLimitMap,
}

impl AppState {
    pub fn new(pool: PgPool, config: Config) -> Self {
        Self {
            pool,
            config: Arc::new(config),
            http: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(10))
                .build()
                .expect("http client"),
            rate_limits: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

async fn security_headers(req: axum::extract::Request, next: Next) -> Response {
    let mut resp = next.run(req).await;
    let h = resp.headers_mut();
    h.insert(
        "x-content-type-options",
        HeaderValue::from_static("nosniff"),
    );
    h.insert(
        "referrer-policy",
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    resp
}

async fn not_found() -> ApiError {
    ApiError::not_found("Route")
}

/// Full application router (routes + body limit + security headers + CORS).
pub fn build_app(state: AppState) -> Router {
    let config = state.config.clone();
    // Strict CORS: exactly the configured frontend origin, credentials allowed.
    let origin: HeaderValue = config
        .frontend_origin
        .parse()
        .expect("FRONTEND_ORIGIN must be a valid header value");
    let cors = CorsLayer::new()
        .allow_origin(origin)
        .allow_credentials(true)
        .allow_methods([Method::GET, Method::POST])
        .allow_headers([
            header::CONTENT_TYPE,
            HeaderName::from_static("x-csrf-token"),
        ]);

    Router::new()
        .route("/health", get(routes::health))
        .route("/auth/{provider}", get(auth::oauth_start))
        .route("/auth/{provider}/callback", get(auth::oauth_callback))
        .route("/auth/me", get(auth::me))
        .route("/auth/logout", post(auth::logout))
        .route(
            "/startups",
            get(routes::list_startups).post(routes::create_startup),
        )
        .route("/startups/{id}", get(routes::get_startup))
        .route("/startups/{id}/attacks", post(routes::create_attack))
        // Step 4: voting, comeback updates, reports, profile, admin.
        .route("/attacks/{id}/vote", post(routes::vote_attack))
        .route("/startups/{id}/updates", post(routes::create_update))
        .route("/reports", post(routes::create_report))
        .route("/users/{handle}", get(routes::get_profile))
        .route("/admin/reports", get(routes::admin_list_reports))
        .route(
            "/admin/reports/{id}/resolve",
            post(routes::admin_resolve_report),
        )
        .route("/admin/startups", get(routes::admin_list_startups))
        .route(
            "/admin/startups/{id}/hide",
            post(routes::admin_hide_startup),
        )
        .route(
            "/admin/startups/{id}/unhide",
            post(routes::admin_unhide_startup),
        )
        .route("/admin/attacks/{id}/hide", post(routes::admin_hide_attack))
        .route(
            "/admin/attacks/{id}/unhide",
            post(routes::admin_unhide_attack),
        )
        .route("/admin/boss-of-day", post(routes::admin_set_boss))
        .route(
            "/admin/users/{id}/waive-give-to-get",
            post(routes::admin_waive_give_to_get),
        )
        .route("/admin/audit-log", get(routes::admin_audit_log))
        .fallback(not_found)
        .layer(DefaultBodyLimit::max(64 * 1024))
        .layer(middleware::from_fn(security_headers))
        .layer(cors)
        .with_state(state)
}
