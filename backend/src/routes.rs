use crate::auth::{check_csrf, current_user, require_user};
use crate::error::{ApiError, ApiResult};
use crate::models::{Attack, Startup, StartupUpdate, ATTACK_SELECT, STARTUP_SELECT};
use crate::validation::{validate_attack, validate_startup};
use crate::AppState;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::Json;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use uuid::Uuid;

// ---------- rate limiting (basic, in-memory, single instance) ----------
// Contract limits: attacks 10/hour, startup submissions 3/day per user.
// NOTE: in-memory = per-process. Fine for one free-tier instance; Step 4/5
// should move this to Postgres/Redis if the backend ever scales out.
pub fn rate_limit(state: &AppState, user_id: Uuid, action: &'static str) -> ApiResult<()> {
    let (max, window_secs): (usize, u64) = match action {
        "attack" => (10, 3600),
        "startup" => (3, 86_400),
        _ => (60, 3600),
    };
    let now = std::time::Instant::now();
    let mut map = state.rate_limits.lock().unwrap();
    let hits = map.entry((user_id, action)).or_default();
    hits.retain(|t| now.duration_since(*t).as_secs() < window_secs);
    if hits.len() >= max {
        let oldest = hits.first().copied().unwrap_or(now);
        let retry = window_secs
            .saturating_sub(now.duration_since(oldest).as_secs())
            .max(1);
        let mut err = ApiError::new(
            StatusCode::TOO_MANY_REQUESTS,
            "rate_limited",
            "Slow down, sensei. Rate limit hit — try again later.",
        );
        err.retry_after_secs = Some(retry);
        return Err(err);
    }
    hits.push(now);
    Ok(())
}

// ---------- cursor pagination ----------

#[derive(Serialize, Deserialize)]
struct Cursor {
    created_at: DateTime<Utc>,
    id: Uuid,
    hot_score: i64,
}

fn encode_cursor(s: &Startup) -> String {
    let c = Cursor {
        created_at: s.created_at,
        id: s.id,
        hot_score: s.hot_score,
    };
    URL_SAFE_NO_PAD.encode(serde_json::to_vec(&c).unwrap_or_default())
}

fn decode_cursor(raw: &str) -> ApiResult<Cursor> {
    let bytes = URL_SAFE_NO_PAD
        .decode(raw)
        .map_err(|_| ApiError::validation([("cursor".into(), "Invalid cursor.".into())].into()))?;
    serde_json::from_slice(&bytes)
        .map_err(|_| ApiError::validation([("cursor".into(), "Invalid cursor.".into())].into()))
}

#[derive(Deserialize)]
pub struct FeedQuery {
    tab: Option<String>,
    limit: Option<i64>,
    cursor: Option<String>,
}

pub async fn list_startups(
    State(state): State<AppState>,
    Query(q): Query<FeedQuery>,
) -> ApiResult<Json<serde_json::Value>> {
    let tab = q.tab.as_deref().unwrap_or("new");
    if !matches!(tab, "new" | "hottest" | "needs_attacks") {
        return Err(ApiError::validation(
            [(
                "tab".into(),
                "Tab must be new, hottest or needs_attacks.".into(),
            )]
            .into(),
        ));
    }
    let limit = q.limit.unwrap_or(20).clamp(1, 50);
    let cursor = match &q.cursor {
        Some(raw) => Some(decode_cursor(raw)?),
        None => None,
    };
    let (c_created, c_id, c_hot) = match &cursor {
        Some(c) => (Some(c.created_at), Some(c.id), Some(c.hot_score)),
        None => (None, None, None),
    };

    // Keyset pagination per tab. $1 limit+1, $2 cursor created_at, $3 cursor id, $4 cursor hot_score.
    let sql = match tab {
        "hottest" => format!(
            "{STARTUP_SELECT} WHERE NOT s.hidden AND (
                $2::timestamptz IS NULL
                OR ((SELECT COUNT(*) FROM attacks a WHERE a.startup_id = s.id AND NOT a.hidden) * 10
                    + (SELECT COUNT(*) FROM votes v JOIN attacks a ON a.id = v.attack_id
                        WHERE a.startup_id = s.id AND NOT a.hidden)) < $4
                OR (((SELECT COUNT(*) FROM attacks a WHERE a.startup_id = s.id AND NOT a.hidden) * 10
                    + (SELECT COUNT(*) FROM votes v JOIN attacks a ON a.id = v.attack_id
                        WHERE a.startup_id = s.id AND NOT a.hidden)) = $4
                    AND (s.created_at, s.id) < ($2, $3))
             )
             ORDER BY hot_score DESC, s.created_at DESC, s.id DESC LIMIT $1"
        ),
        "needs_attacks" => format!(
            "{STARTUP_SELECT} WHERE NOT s.hidden
               AND (SELECT COUNT(*) FROM attacks a WHERE a.startup_id = s.id AND NOT a.hidden) < 3
               AND ($2::timestamptz IS NULL OR (s.created_at, s.id) > ($2, $3))
             ORDER BY s.created_at ASC, s.id ASC LIMIT $1"
        ),
        _ => format!(
            "{STARTUP_SELECT} WHERE NOT s.hidden
               AND ($2::timestamptz IS NULL OR (s.created_at, s.id) < ($2, $3))
             ORDER BY s.created_at DESC, s.id DESC LIMIT $1"
        ),
    };

    let mut rows = sqlx::query_as::<_, Startup>(&sql)
        .bind(limit + 1)
        .bind(c_created)
        .bind(c_id)
        .bind(c_hot)
        .fetch_all(&state.pool)
        .await?;
    let next_cursor = if rows.len() as i64 > limit {
        rows.truncate(limit as usize);
        rows.last().map(encode_cursor)
    } else {
        None
    };
    Ok(Json(json!({ "data": rows, "next_cursor": next_cursor })))
}

// ---------- startups ----------

#[derive(Deserialize)]
pub struct CreateStartupBody {
    name: Option<String>,
    url: Option<String>,
    pitch: Option<String>,
    screenshot_url: Option<String>,
    roast_level: Option<String>,
}

pub async fn create_startup(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Result<Json<CreateStartupBody>, axum::extract::rejection::JsonRejection>,
) -> ApiResult<(StatusCode, Json<Startup>)> {
    let session = require_user(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let Json(body) = body.map_err(|_| {
        ApiError::validation([("body".into(), "Request body must be valid JSON.".into())].into())
    })?;
    let input = validate_startup(
        body.name.as_deref().unwrap_or(""),
        body.url.as_deref().unwrap_or(""),
        body.pitch.as_deref().unwrap_or(""),
        body.screenshot_url.as_deref(),
        body.roast_level.as_deref().unwrap_or(""),
    )
    .map_err(ApiError::validation)?;

    // Give-to-get (contract: enforced server-side on POST /startups).
    if !session.user.give_to_get_waived && session.user.attack_count < 2 {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "give_to_get_required",
            format!(
                "Give before you get: post 2 attacks before submitting (you have {} of 2).",
                session.user.attack_count
            ),
        ));
    }
    rate_limit(&state, session.user.id, "startup")?;

    let (id,): (Uuid,) = sqlx::query_as(
        "INSERT INTO startups (challenger_id, name, url, pitch, screenshot_url, roast_level)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    )
    .bind(session.user.id)
    .bind(&input.name)
    .bind(&input.url)
    .bind(&input.pitch)
    .bind(&input.screenshot_url)
    .bind(&input.roast_level)
    .fetch_one(&state.pool)
    .await?;

    let startup = fetch_startup(&state, id)
        .await?
        .ok_or_else(ApiError::internal)?;
    Ok((StatusCode::CREATED, Json(startup)))
}

async fn fetch_startup(state: &AppState, id: Uuid) -> ApiResult<Option<Startup>> {
    Ok(
        sqlx::query_as::<_, Startup>(&format!("{STARTUP_SELECT} WHERE s.id = $1"))
            .bind(id)
            .fetch_optional(&state.pool)
            .await?,
    )
}

pub async fn get_startup(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    let id = Uuid::parse_str(&id).map_err(|_| ApiError::not_found("Startup"))?;
    let viewer = current_user(&state, &headers).await;
    let viewer_id = viewer.as_ref().map(|v| v.user.id);
    let is_admin = viewer
        .as_ref()
        .map(|v| v.user.role == "admin")
        .unwrap_or(false);

    let (hidden,): (bool,) = match sqlx::query_as("SELECT hidden FROM startups WHERE id = $1")
        .bind(id)
        .fetch_optional(&state.pool)
        .await?
    {
        Some(row) => row,
        None => return Err(ApiError::not_found("Startup")),
    };
    if hidden && !is_admin {
        return Err(ApiError::not_found("Startup"));
    }
    let startup = fetch_startup(&state, id)
        .await?
        .ok_or_else(|| ApiError::not_found("Startup"))?;
    let attacks = sqlx::query_as::<_, Attack>(ATTACK_SELECT)
        .bind(id)
        .bind(viewer_id)
        .fetch_all(&state.pool)
        .await?;
    let updates = sqlx::query_as::<_, StartupUpdate>(
        "SELECT up.id, up.startup_id, u.handle AS challenger_handle, up.title, up.body, up.created_at
         FROM updates up JOIN users u ON u.id = up.author_id
         WHERE up.startup_id = $1 ORDER BY up.created_at DESC",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(
        json!({ "startup": startup, "attacks": attacks, "updates": updates }),
    ))
}

// ---------- attacks ----------

#[derive(Deserialize)]
pub struct CreateAttackBody {
    burn: Option<String>,
    real_problem: Option<String>,
    power_up: Option<String>,
}

pub async fn create_attack(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Result<Json<CreateAttackBody>, axum::extract::rejection::JsonRejection>,
) -> ApiResult<(StatusCode, Json<Attack>)> {
    let session = require_user(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let startup_id = Uuid::parse_str(&id).map_err(|_| ApiError::not_found("Startup"))?;
    let Json(body) = body.map_err(|_| {
        ApiError::validation([("body".into(), "Request body must be valid JSON.".into())].into())
    })?;
    let input = validate_attack(
        body.burn.as_deref().unwrap_or(""),
        body.real_problem.as_deref().unwrap_or(""),
        body.power_up.as_deref().unwrap_or(""),
    )
    .map_err(ApiError::validation)?;

    let owner: Option<(Uuid, bool)> =
        sqlx::query_as("SELECT challenger_id, hidden FROM startups WHERE id = $1")
            .bind(startup_id)
            .fetch_optional(&state.pool)
            .await?;
    let (challenger_id, hidden) = owner.ok_or_else(|| ApiError::not_found("Startup"))?;
    if hidden && session.user.role != "admin" {
        return Err(ApiError::not_found("Startup"));
    }
    if challenger_id == session.user.id {
        return Err(ApiError::forbidden(
            "You cannot attack your own startup, challenger.",
        ));
    }
    rate_limit(&state, session.user.id, "attack")?;

    let (attack_id,): (Uuid,) = sqlx::query_as(
        "INSERT INTO attacks (startup_id, sensei_id, burn, real_problem, power_up)
         VALUES ($1, $2, $3, $4, $5) RETURNING id",
    )
    .bind(startup_id)
    .bind(session.user.id)
    .bind(&input.burn)
    .bind(&input.real_problem)
    .bind(&input.power_up)
    .fetch_one(&state.pool)
    .await?;
    sqlx::query("UPDATE startups SET updated_at = now() WHERE id = $1")
        .bind(startup_id)
        .execute(&state.pool)
        .await?;

    // Re-read through ATTACK_SELECT shape (viewer = author, no votes yet).
    let attack = sqlx::query_as::<_, Attack>(
        "SELECT a.id, a.startup_id, a.sensei_id, u.handle AS sensei_handle,
                a.burn, a.real_problem, a.power_up,
                0::bigint AS funny_votes, 0::bigint AS useful_votes,
                '{}'::text[] AS viewer_votes, a.created_at
         FROM attacks a JOIN users u ON u.id = a.sensei_id WHERE a.id = $1",
    )
    .bind(attack_id)
    .fetch_one(&state.pool)
    .await?;
    Ok((StatusCode::CREATED, Json(attack)))
}

// ---------- Step 4 endpoints: honest 501, never half-faked ----------

pub async fn not_yet_vote() -> ApiError {
    ApiError::not_implemented("Voting")
}
pub async fn not_yet_update() -> ApiError {
    ApiError::not_implemented("Comeback-arc updates")
}
pub async fn not_yet_report() -> ApiError {
    ApiError::not_implemented("Reports")
}
pub async fn not_yet_admin() -> ApiError {
    ApiError::not_implemented("Admin moderation")
}

pub async fn health(State(state): State<AppState>) -> ApiResult<Json<serde_json::Value>> {
    sqlx::query("SELECT 1")
        .execute(&state.pool)
        .await
        .map_err(|_| {
            ApiError::new(
                StatusCode::SERVICE_UNAVAILABLE,
                "internal",
                "Database unreachable.",
            )
        })?;
    Ok(Json(json!({ "status": "ok" })))
}
