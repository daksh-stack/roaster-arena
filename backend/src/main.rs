use roastarena_backend::config::Config;
use roastarena_backend::{build_app, AppState};
use sqlx::postgres::PgPoolOptions;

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

    let port = config.port;
    let app = build_app(AppState::new(pool, config));

    let addr = format!("0.0.0.0:{port}");
    let listener = tokio::net::TcpListener::bind(&addr).await.expect("bind");
    println!("roastarena-backend listening on {addr}");
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await
        .expect("serve");
}
