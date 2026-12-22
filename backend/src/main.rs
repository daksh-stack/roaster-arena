mod auth;
mod config;
mod error;
mod models;
mod routes;
mod validation;

use axum::extract::DefaultBodyLimit;
use axum::http::{header, HeaderName, HeaderValue, Method};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::{get, post};
use axum::Router;
use config::Config;
use error::ApiError;
use sqlx::postgres::PgPoolOptions;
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

#[tokio::main]
async fn main() {
    let config = match Config::from_env() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("config error: {e}");
            std::process::exit(2);
        }
    };
    let pool = match PgPoolOptions::new()
        .max_connections(5)
        .connect(&config.database_url)
        .await
    {
        Ok(p) => p,
        Err(e) => {
            eprintln!("database connection failed: {e}");
            std::process::exit(2);
        }
    };
    if std::env::var("RUN_MIGRATIONS")
        .map(|v| v != "false")
        .unwrap_or(true)
    {
        if let Err(e) = sqlx::migrate!("./migrations").run(&pool).await {
            eprintln!("migrations failed: {e}");
            std::process::exit(2);
        }
        println!("migrations applied");
    }
    if config.google.is_none() {
        println!("note: GOOGLE_CLIENT_ID/SECRET unset — Google login returns 503 until configured");
    }
    if config.github.is_none() {
        println!("note: GITHUB_CLIENT_ID/SECRET unset — GitHub login returns 503 until configured");
    }

    let state = AppState {
        pool,
        config: Arc::new(config.clone()),
        http: reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()
            .expect("http client"),
        rate_limits: Arc::new(Mutex::new(HashMap::new())),
    };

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

    let app = Router::new()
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
        // Step 4 endpoints exist in the contract; honest 501 until then.
        .route("/attacks/{id}/vote", post(routes::not_yet_vote))
        .route("/startups/{id}/updates", post(routes::not_yet_update))
        .route("/reports", post(routes::not_yet_report))
        .route(
            "/admin/{*rest}",
            get(routes::not_yet_admin).post(routes::not_yet_admin),
        )
        .fallback(not_found)
        .layer(DefaultBodyLimit::max(64 * 1024))
        .layer(middleware::from_fn(security_headers))
        .layer(cors)
        .with_state(state);

    let addr = format!("0.0.0.0:{}", config.port);
    let listener = tokio::net::TcpListener::bind(&addr).await.expect("bind");
    println!("roastarena-backend listening on {addr}");
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await
        .expect("serve");
}
