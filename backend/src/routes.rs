use crate::auth::{check_csrf, current_user, require_user};
use crate::error::{ApiError, ApiResult};
use crate::models::{
    startup_select_admin, Attack, AuditEntry, Report, Startup, StartupUpdate, User, ATTACK_SELECT,
    STARTUP_SELECT, USER_SELECT,
};
use crate::validation::{
    validate_attack, validate_report_reason, validate_startup, validate_update,
};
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
    // Contract: attacks 10/h, votes 60/h, reports 10/h, updates 10/h,
    // startup submissions 3/day. (Step 4 added vote/report/update.)
    let (max, window_secs): (usize, u64) = match action {
        "attack" => (10, 3600),
        "startup" => (3, 86_400),
        "vote" => (60, 3600),
        "report" => (10, 3600),
        "update" => (10, 3600),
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

#[derive(Debug, Serialize, Deserialize)]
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
    // Step 4: Boss rides along with every feed response so the panel works
    // even when the Boss is not on this tab's first page. Still also in
    // `data` at its tab position; frontend dedupes for display.
    let boss = sqlx::query_as::<_, Startup>(&format!(
        "{STARTUP_SELECT} WHERE s.is_boss_of_day AND NOT s.hidden"
    ))
    .fetch_optional(&state.pool)
    .await?;
    Ok(Json(
        json!({ "data": rows, "next_cursor": next_cursor, "boss": boss }),
    ))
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
    let startup = if is_admin {
        sqlx::query_as::<_, Startup>(&format!("{} WHERE s.id = $1", startup_select_admin()))
            .bind(id)
            .fetch_optional(&state.pool)
            .await?
    } else {
        fetch_startup(&state, id).await?
    }
    .ok_or_else(|| ApiError::not_found("Startup"))?;
    let attacks = sqlx::query_as::<_, Attack>(ATTACK_SELECT)
        .bind(id)
        .bind(viewer_id)
        .bind(is_admin)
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
                '{}'::text[] AS viewer_votes, a.created_at,
                NULL::boolean AS hidden, NULL::text AS startup_name
         FROM attacks a JOIN users u ON u.id = a.sensei_id WHERE a.id = $1",
    )
    .bind(attack_id)
    .fetch_one(&state.pool)
    .await?;
    Ok((StatusCode::CREATED, Json(attack)))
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

// ---------- Step 4: voting ----------

#[derive(Deserialize)]
pub struct VoteBody {
    kind: Option<String>,
    active: Option<bool>,
}

/// POST /attacks/{id}/vote — idempotent set/unset per (user, attack, kind).
/// Funny and Useful are independent; own-attack vote is 403; hidden attack
/// (or attack on a hidden startup) is 404 for everyone, admin included —
/// moderation state is not votable. HP is derived, so the response HP
/// already reflects crossing the 3-Useful threshold.
pub async fn vote_attack(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Result<Json<VoteBody>, axum::extract::rejection::JsonRejection>,
) -> ApiResult<Json<serde_json::Value>> {
    let session = require_user(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let attack_id = Uuid::parse_str(&id).map_err(|_| ApiError::not_found("Attack"))?;
    let Json(body) = body.map_err(|_| {
        ApiError::validation([("body".into(), "Request body must be valid JSON.".into())].into())
    })?;
    let kind = body.kind.as_deref().unwrap_or("");
    if !matches!(kind, "funny" | "useful") || body.active.is_none() {
        let mut fields = std::collections::BTreeMap::new();
        if !matches!(kind, "funny" | "useful") {
            fields.insert("kind".into(), "Kind must be funny or useful.".into());
        }
        if body.active.is_none() {
            fields.insert("active".into(), "Active (true/false) is required.".into());
        }
        return Err(ApiError::validation(fields));
    }
    let active = body.active.unwrap();

    let row: Option<(Uuid, Uuid, bool, bool)> = sqlx::query_as(
        "SELECT a.sensei_id, a.startup_id, a.hidden, s.hidden
         FROM attacks a JOIN startups s ON s.id = a.startup_id WHERE a.id = $1",
    )
    .bind(attack_id)
    .fetch_optional(&state.pool)
    .await?;
    let (sensei_id, startup_id, attack_hidden, startup_hidden) =
        row.ok_or_else(|| ApiError::not_found("Attack"))?;
    if attack_hidden || startup_hidden {
        return Err(ApiError::not_found("Attack"));
    }
    if sensei_id == session.user.id {
        return Err(ApiError::forbidden(
            "You cannot vote on your own attack, sensei.",
        ));
    }
    rate_limit(&state, session.user.id, "vote")?;

    if active {
        sqlx::query(
            "INSERT INTO votes (user_id, attack_id, kind) VALUES ($1, $2, $3)
             ON CONFLICT (user_id, attack_id, kind) DO NOTHING",
        )
        .bind(session.user.id)
        .bind(attack_id)
        .bind(kind)
        .execute(&state.pool)
        .await?;
    } else {
        sqlx::query("DELETE FROM votes WHERE user_id = $1 AND attack_id = $2 AND kind = $3")
            .bind(session.user.id)
            .bind(attack_id)
            .bind(kind)
            .execute(&state.pool)
            .await?;
    }

    let (funny, useful, viewer_votes): (i64, i64, Vec<String>) = sqlx::query_as(
        "SELECT
           (SELECT COUNT(*) FROM votes WHERE attack_id = $1 AND kind = 'funny'),
           (SELECT COUNT(*) FROM votes WHERE attack_id = $1 AND kind = 'useful'),
           COALESCE((SELECT array_agg(kind ORDER BY kind) FROM votes
                     WHERE attack_id = $1 AND user_id = $2), '{}'::text[])",
    )
    .bind(attack_id)
    .bind(session.user.id)
    .fetch_one(&state.pool)
    .await?;
    let startup = fetch_startup(&state, startup_id)
        .await?
        .ok_or_else(ApiError::internal)?;
    Ok(Json(json!({
        "attack_id": attack_id,
        "funny_votes": funny,
        "useful_votes": useful,
        "viewer_votes": viewer_votes,
        "startup_hp": startup.hp,
    })))
}

// ---------- Step 4: comeback-arc updates ----------

#[derive(Deserialize)]
pub struct CreateUpdateBody {
    title: Option<String>,
    body: Option<String>,
}

/// POST /startups/{id}/updates — challenger (owner) only.
pub async fn create_update(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Result<Json<CreateUpdateBody>, axum::extract::rejection::JsonRejection>,
) -> ApiResult<(StatusCode, Json<StartupUpdate>)> {
    let session = require_user(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let startup_id = Uuid::parse_str(&id).map_err(|_| ApiError::not_found("Startup"))?;
    let Json(body) = body.map_err(|_| {
        ApiError::validation([("body".into(), "Request body must be valid JSON.".into())].into())
    })?;
    let input = validate_update(
        body.title.as_deref().unwrap_or(""),
        body.body.as_deref().unwrap_or(""),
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
    if challenger_id != session.user.id {
        return Err(ApiError::forbidden(
            "Only the challenger can post a comeback arc for this startup.",
        ));
    }
    rate_limit(&state, session.user.id, "update")?;

    let update = sqlx::query_as::<_, StartupUpdate>(
        "INSERT INTO updates (startup_id, author_id, title, body)
         VALUES ($1, $2, $3, $4)
         RETURNING id, startup_id, $5::text AS challenger_handle, title, body, created_at",
    )
    .bind(startup_id)
    .bind(session.user.id)
    .bind(&input.title)
    .bind(&input.body)
    .bind(&session.user.handle)
    .fetch_one(&state.pool)
    .await?;
    sqlx::query("UPDATE startups SET updated_at = now() WHERE id = $1")
        .bind(startup_id)
        .execute(&state.pool)
        .await?;
    Ok((StatusCode::CREATED, Json(update)))
}

// ---------- Step 4: reports ----------

#[derive(Deserialize)]
pub struct CreateReportBody {
    target_type: Option<String>,
    target_id: Option<String>,
    reason: Option<String>,
}

const REPORT_SELECT: &str =
    "SELECT id, reporter_id, target_type, target_id, reason, status, created_at,
    NULL::text AS reporter_handle, NULL::text AS target_label, NULL::boolean AS target_hidden
    FROM reports";

/// POST /reports — target must exist and be visible; one open report per
/// user per target (409); reporting your own startup/attack is 403.
pub async fn create_report(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Result<Json<CreateReportBody>, axum::extract::rejection::JsonRejection>,
) -> ApiResult<(StatusCode, Json<Report>)> {
    let session = require_user(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let Json(body) = body.map_err(|_| {
        ApiError::validation([("body".into(), "Request body must be valid JSON.".into())].into())
    })?;
    let target_type = body.target_type.as_deref().unwrap_or("");
    if !matches!(target_type, "startup" | "attack") {
        return Err(ApiError::validation(
            [(
                "target_type".into(),
                "Target type must be startup or attack.".into(),
            )]
            .into(),
        ));
    }
    let target_id = body
        .target_id
        .as_deref()
        .and_then(|raw| Uuid::parse_str(raw).ok())
        .ok_or_else(|| {
            ApiError::validation([("target_id".into(), "Target id is required.".into())].into())
        })?;
    let reason = validate_report_reason(body.reason.as_deref().unwrap_or(""))
        .map_err(ApiError::validation)?;

    // Validate the polymorphic target (Step 3 review obligation): it must
    // exist, be visible to the reporter, and not be the reporter's own.
    let (owner_id, hidden): (Uuid, bool) = if target_type == "startup" {
        sqlx::query_as("SELECT challenger_id, hidden FROM startups WHERE id = $1")
            .bind(target_id)
            .fetch_optional(&state.pool)
            .await?
            .ok_or_else(|| ApiError::not_found("Startup"))?
    } else {
        sqlx::query_as(
            "SELECT a.sensei_id, (a.hidden OR s.hidden) FROM attacks a
             JOIN startups s ON s.id = a.startup_id WHERE a.id = $1",
        )
        .bind(target_id)
        .fetch_optional(&state.pool)
        .await?
        .ok_or_else(|| ApiError::not_found("Attack"))?
    };
    if hidden && session.user.role != "admin" {
        return Err(ApiError::not_found(if target_type == "startup" {
            "Startup"
        } else {
            "Attack"
        }));
    }
    if owner_id == session.user.id {
        return Err(ApiError::forbidden("You cannot report your own content."));
    }
    rate_limit(&state, session.user.id, "report")?;

    let inserted: Result<(Uuid,), sqlx::Error> = sqlx::query_as(
        "INSERT INTO reports (reporter_id, target_type, target_id, reason)
         VALUES ($1, $2, $3, $4) RETURNING id",
    )
    .bind(session.user.id)
    .bind(target_type)
    .bind(target_id)
    .bind(&reason)
    .fetch_one(&state.pool)
    .await;
    let (report_id,) = match inserted {
        Ok(row) => row,
        Err(sqlx::Error::Database(db)) if db.is_unique_violation() => {
            return Err(ApiError::new(
                StatusCode::CONFLICT,
                "conflict",
                "You already have an open report on this. Admins are on it.",
            ));
        }
        Err(e) => return Err(e.into()),
    };
    let report = sqlx::query_as::<_, Report>(&format!("{REPORT_SELECT} WHERE id = $1"))
        .bind(report_id)
        .fetch_one(&state.pool)
        .await?;
    Ok((StatusCode::CREATED, Json(report)))
}

// ---------- Step 4: public profile ----------

/// GET /users/{handle} — public profile: user, their visible startups,
/// their visible attacks (newest 50, with startup_name), and stats over
/// ALL their visible attacks. Hidden content never appears here.
pub async fn get_profile(
    State(state): State<AppState>,
    Path(handle): Path<String>,
) -> ApiResult<Json<serde_json::Value>> {
    let user = sqlx::query_as::<_, User>(&format!("{USER_SELECT} WHERE u.handle = $1"))
        .bind(handle.to_ascii_lowercase())
        .fetch_optional(&state.pool)
        .await?
        .ok_or_else(|| ApiError::not_found("User"))?;
    let startups = sqlx::query_as::<_, Startup>(&format!(
        "{STARTUP_SELECT} WHERE s.challenger_id = $1 AND NOT s.hidden
         ORDER BY s.created_at DESC, s.id DESC"
    ))
    .bind(user.id)
    .fetch_all(&state.pool)
    .await?;
    let attacks = sqlx::query_as::<_, Attack>(
        "SELECT a.id, a.startup_id, a.sensei_id, u.handle AS sensei_handle,
                a.burn, a.real_problem, a.power_up,
                (SELECT COUNT(*) FROM votes v WHERE v.attack_id = a.id AND v.kind = 'funny') AS funny_votes,
                (SELECT COUNT(*) FROM votes v WHERE v.attack_id = a.id AND v.kind = 'useful') AS useful_votes,
                NULL::text[] AS viewer_votes, a.created_at,
                NULL::boolean AS hidden, s.name AS startup_name
         FROM attacks a
         JOIN users u ON u.id = a.sensei_id
         JOIN startups s ON s.id = a.startup_id
         WHERE a.sensei_id = $1 AND NOT a.hidden AND NOT s.hidden
         ORDER BY a.created_at DESC, a.id DESC LIMIT 50",
    )
    .bind(user.id)
    .fetch_all(&state.pool)
    .await?;
    // Step 5: attacks_given uses the same visibility rule as the attacks
    // list + vote totals (non-hidden attack on a non-hidden startup), so
    // the numbers cannot disagree after moderation. (user.attack_count,
    // used for give-to-get, still counts attacks on later-hidden startups
    // — a sensei does not lose submit credit for someone else's takedown.)
    let (attacks_given, funny_received, useful_received): (i64, i64, i64) = sqlx::query_as(
        "SELECT
           (SELECT COUNT(*) FROM attacks a JOIN startups s ON s.id = a.startup_id
             WHERE a.sensei_id = $1 AND NOT a.hidden AND NOT s.hidden),
           (SELECT COUNT(*) FROM votes v JOIN attacks a ON a.id = v.attack_id
             JOIN startups s ON s.id = a.startup_id
             WHERE a.sensei_id = $1 AND NOT a.hidden AND NOT s.hidden AND v.kind = 'funny'),
           (SELECT COUNT(*) FROM votes v JOIN attacks a ON a.id = v.attack_id
             JOIN startups s ON s.id = a.startup_id
             WHERE a.sensei_id = $1 AND NOT a.hidden AND NOT s.hidden AND v.kind = 'useful')",
    )
    .bind(user.id)
    .fetch_one(&state.pool)
    .await?;
    Ok(Json(json!({
        "user": user,
        "startups": startups,
        "attacks": attacks,
        "stats": {
            "attacks_given": attacks_given,
            "startups_submitted": startups.len(),
            "funny_received": funny_received,
            "useful_received": useful_received,
        },
    })))
}

// ---------- Step 4: admin moderation ----------

async fn require_admin(
    state: &AppState,
    headers: &HeaderMap,
) -> ApiResult<crate::auth::SessionUser> {
    let session = require_user(state, headers).await?;
    if session.user.role != "admin" {
        return Err(ApiError::forbidden("Admins only beyond this point."));
    }
    Ok(session)
}

/// Audit insert inside the caller's transaction (Step 5): the admin action
/// and its audit row commit or roll back together — never one without
/// the other.
async fn audit_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    admin_id: Uuid,
    action: &str,
    target_type: &str,
    target_id: Uuid,
    details: serde_json::Value,
) -> ApiResult<()> {
    sqlx::query(
        "INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, details)
         VALUES ($1, $2, $3, $4, $5)",
    )
    .bind(admin_id)
    .bind(action)
    .bind(target_type)
    .bind(target_id)
    .bind(details)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

#[derive(Deserialize)]
pub struct AdminListQuery {
    status: Option<String>,
    limit: Option<i64>,
    cursor: Option<String>,
}

fn page_cursor(cursor: &Option<String>) -> ApiResult<(Option<DateTime<Utc>>, Option<Uuid>)> {
    match cursor {
        Some(raw) => {
            let c = decode_cursor(raw)?;
            Ok((Some(c.created_at), Some(c.id)))
        }
        None => Ok((None, None)),
    }
}

fn encode_page_cursor(created_at: DateTime<Utc>, id: Uuid) -> String {
    let c = Cursor {
        created_at,
        id,
        hot_score: 0,
    };
    URL_SAFE_NO_PAD.encode(serde_json::to_vec(&c).unwrap_or_default())
}

/// GET /admin/reports?status=open|actioned|dismissed|all (default open)
pub async fn admin_list_reports(
    State(state): State<AppState>,
    Query(q): Query<AdminListQuery>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    require_admin(&state, &headers).await?;
    let status = q.status.as_deref().unwrap_or("open");
    if !matches!(status, "open" | "actioned" | "dismissed" | "all") {
        return Err(ApiError::validation(
            [(
                "status".into(),
                "Status must be open, actioned, dismissed or all.".into(),
            )]
            .into(),
        ));
    }
    let limit = q.limit.unwrap_or(20).clamp(1, 50);
    let (c_created, c_id) = page_cursor(&q.cursor)?;
    let mut rows = sqlx::query_as::<_, Report>(
        "SELECT r.id, r.reporter_id, r.target_type, r.target_id, r.reason, r.status, r.created_at,
                u.handle AS reporter_handle,
                CASE WHEN r.target_type = 'startup'
                     THEN (SELECT s.name FROM startups s WHERE s.id = r.target_id)
                     ELSE (SELECT left(a.burn, 120) FROM attacks a WHERE a.id = r.target_id)
                END AS target_label,
                CASE WHEN r.target_type = 'startup'
                     THEN (SELECT s.hidden FROM startups s WHERE s.id = r.target_id)
                     ELSE (SELECT a.hidden FROM attacks a WHERE a.id = r.target_id)
                END AS target_hidden
         FROM reports r JOIN users u ON u.id = r.reporter_id
         WHERE ($1 = 'all' OR r.status = $1)
           AND ($3::timestamptz IS NULL OR (r.created_at, r.id) < ($3, $4))
         ORDER BY r.created_at DESC, r.id DESC LIMIT $2",
    )
    .bind(status)
    .bind(limit + 1)
    .bind(c_created)
    .bind(c_id)
    .fetch_all(&state.pool)
    .await?;
    let next_cursor = if rows.len() as i64 > limit {
        rows.truncate(limit as usize);
        rows.last().map(|r| encode_page_cursor(r.created_at, r.id))
    } else {
        None
    };
    Ok(Json(json!({ "data": rows, "next_cursor": next_cursor })))
}

#[derive(Deserialize)]
pub struct ResolveReportBody {
    status: Option<String>,
}

/// POST /admin/reports/{id}/resolve {status: actioned|dismissed}
pub async fn admin_resolve_report(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Result<Json<ResolveReportBody>, axum::extract::rejection::JsonRejection>,
) -> ApiResult<Json<Report>> {
    let session = require_admin(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let report_id = Uuid::parse_str(&id).map_err(|_| ApiError::not_found("Report"))?;
    let Json(body) = body.map_err(|_| {
        ApiError::validation([("body".into(), "Request body must be valid JSON.".into())].into())
    })?;
    let status = body.status.as_deref().unwrap_or("");
    if !matches!(status, "actioned" | "dismissed") {
        return Err(ApiError::validation(
            [(
                "status".into(),
                "Status must be actioned or dismissed.".into(),
            )]
            .into(),
        ));
    }
    let mut tx = state.pool.begin().await?;
    let updated = sqlx::query("UPDATE reports SET status = $2 WHERE id = $1 AND status = 'open'")
        .bind(report_id)
        .bind(status)
        .execute(&mut *tx)
        .await?;
    if updated.rows_affected() == 0 {
        // Distinguish unknown report (404) from already-resolved (409).
        let exists: Option<(Uuid,)> = sqlx::query_as("SELECT id FROM reports WHERE id = $1")
            .bind(report_id)
            .fetch_optional(&state.pool)
            .await?;
        return Err(match exists {
            Some(_) => ApiError::new(
                StatusCode::CONFLICT,
                "conflict",
                "This report was already resolved.",
            ),
            None => ApiError::not_found("Report"),
        });
    }
    audit_tx(
        &mut tx,
        session.user.id,
        "resolve_report",
        "report",
        report_id,
        json!({ "status": status }),
    )
    .await?;
    tx.commit().await?;
    let report = sqlx::query_as::<_, Report>(&format!("{REPORT_SELECT} WHERE id = $1"))
        .bind(report_id)
        .fetch_one(&state.pool)
        .await?;
    Ok(Json(report))
}

/// POST /admin/startups/{id}/hide and /unhide. Hiding the Boss also clears
/// Boss of the Day (a hidden startup cannot stay Boss).
pub async fn admin_set_startup_hidden(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    hidden: bool,
) -> ApiResult<Json<Startup>> {
    let session = require_admin(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let startup_id = Uuid::parse_str(&id).map_err(|_| ApiError::not_found("Startup"))?;
    let mut tx = state.pool.begin().await?;
    let updated = if hidden {
        sqlx::query(
            "UPDATE startups SET hidden = TRUE, is_boss_of_day = FALSE, updated_at = now()
             WHERE id = $1",
        )
        .bind(startup_id)
        .execute(&mut *tx)
        .await?
    } else {
        sqlx::query("UPDATE startups SET hidden = FALSE, updated_at = now() WHERE id = $1")
            .bind(startup_id)
            .execute(&mut *tx)
            .await?
    };
    if updated.rows_affected() == 0 {
        return Err(ApiError::not_found("Startup"));
    }
    audit_tx(
        &mut tx,
        session.user.id,
        if hidden {
            "hide_startup"
        } else {
            "unhide_startup"
        },
        "startup",
        startup_id,
        json!({}),
    )
    .await?;
    tx.commit().await?;
    let startup =
        sqlx::query_as::<_, Startup>(&format!("{} WHERE s.id = $1", startup_select_admin()))
            .bind(startup_id)
            .fetch_one(&state.pool)
            .await?;
    Ok(Json(startup))
}

/// POST /admin/attacks/{id}/hide and /unhide. HP/counts are derived from
/// non-hidden attacks, so they recompute on the next read automatically.
pub async fn admin_set_attack_hidden(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    hidden: bool,
) -> ApiResult<Json<Attack>> {
    let session = require_admin(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let attack_id = Uuid::parse_str(&id).map_err(|_| ApiError::not_found("Attack"))?;
    let mut tx = state.pool.begin().await?;
    let updated = sqlx::query("UPDATE attacks SET hidden = $2 WHERE id = $1")
        .bind(attack_id)
        .bind(hidden)
        .execute(&mut *tx)
        .await?;
    if updated.rows_affected() == 0 {
        return Err(ApiError::not_found("Attack"));
    }
    audit_tx(
        &mut tx,
        session.user.id,
        if hidden {
            "hide_attack"
        } else {
            "unhide_attack"
        },
        "attack",
        attack_id,
        json!({}),
    )
    .await?;
    tx.commit().await?;
    let attack = sqlx::query_as::<_, Attack>(
        "SELECT a.id, a.startup_id, a.sensei_id, u.handle AS sensei_handle,
                a.burn, a.real_problem, a.power_up,
                (SELECT COUNT(*) FROM votes v WHERE v.attack_id = a.id AND v.kind = 'funny') AS funny_votes,
                (SELECT COUNT(*) FROM votes v WHERE v.attack_id = a.id AND v.kind = 'useful') AS useful_votes,
                NULL::text[] AS viewer_votes, a.created_at,
                a.hidden AS hidden, NULL::text AS startup_name
         FROM attacks a JOIN users u ON u.id = a.sensei_id WHERE a.id = $1",
    )
    .bind(attack_id)
    .fetch_one(&state.pool)
    .await?;
    Ok(Json(attack))
}

#[derive(Deserialize)]
pub struct BossBody {
    startup_id: Option<String>,
}

/// POST /admin/boss-of-day {startup_id} — single-Boss invariant enforced by
/// clearing the old Boss in the same transaction (+ partial unique index).
pub async fn admin_set_boss(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Result<Json<BossBody>, axum::extract::rejection::JsonRejection>,
) -> ApiResult<Json<Startup>> {
    let session = require_admin(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let Json(body) = body.map_err(|_| {
        ApiError::validation([("body".into(), "Request body must be valid JSON.".into())].into())
    })?;
    let startup_id = body
        .startup_id
        .as_deref()
        .and_then(|raw| Uuid::parse_str(raw).ok())
        .ok_or_else(|| {
            ApiError::validation([("startup_id".into(), "Startup id is required.".into())].into())
        })?;
    let hidden: Option<(bool,)> = sqlx::query_as("SELECT hidden FROM startups WHERE id = $1")
        .bind(startup_id)
        .fetch_optional(&state.pool)
        .await?;
    match hidden {
        None => return Err(ApiError::not_found("Startup")),
        Some((true,)) => {
            return Err(ApiError::validation(
                [(
                    "startup_id".into(),
                    "A hidden startup cannot be Boss of the Day. Unhide it first.".into(),
                )]
                .into(),
            ));
        }
        Some((false,)) => {}
    }
    let mut tx = state.pool.begin().await?;
    sqlx::query("UPDATE startups SET is_boss_of_day = FALSE WHERE is_boss_of_day")
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE startups SET is_boss_of_day = TRUE, updated_at = now() WHERE id = $1")
        .bind(startup_id)
        .execute(&mut *tx)
        .await?;
    audit_tx(
        &mut tx,
        session.user.id,
        "set_boss_of_day",
        "startup",
        startup_id,
        json!({}),
    )
    .await?;
    tx.commit().await?;
    let startup = fetch_startup(&state, startup_id)
        .await?
        .ok_or_else(ApiError::internal)?;
    Ok(Json(startup))
}

#[derive(Deserialize)]
pub struct WaiveBody {
    waived: Option<bool>,
}

/// POST /admin/users/{id}/waive-give-to-get {waived}
pub async fn admin_waive_give_to_get(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Result<Json<WaiveBody>, axum::extract::rejection::JsonRejection>,
) -> ApiResult<Json<User>> {
    let session = require_admin(&state, &headers).await?;
    check_csrf(&state, &session, &headers)?;
    let user_id = Uuid::parse_str(&id).map_err(|_| ApiError::not_found("User"))?;
    let Json(body) = body.map_err(|_| {
        ApiError::validation([("body".into(), "Request body must be valid JSON.".into())].into())
    })?;
    let waived = body.waived.ok_or_else(|| {
        ApiError::validation([("waived".into(), "Waived (true/false) is required.".into())].into())
    })?;
    let mut tx = state.pool.begin().await?;
    let updated =
        sqlx::query("UPDATE users SET give_to_get_waived = $2, updated_at = now() WHERE id = $1")
            .bind(user_id)
            .bind(waived)
            .execute(&mut *tx)
            .await?;
    if updated.rows_affected() == 0 {
        return Err(ApiError::not_found("User"));
    }
    audit_tx(
        &mut tx,
        session.user.id,
        "waive_give_to_get",
        "user",
        user_id,
        json!({ "waived": waived }),
    )
    .await?;
    tx.commit().await?;
    let user = sqlx::query_as::<_, User>(&format!("{USER_SELECT} WHERE u.id = $1"))
        .bind(user_id)
        .fetch_one(&state.pool)
        .await?;
    Ok(Json(user))
}

/// GET /admin/startups?status=all|hidden|visible — for Boss picker and
/// hide/unhide management. Includes the hidden flag (admin only).
pub async fn admin_list_startups(
    State(state): State<AppState>,
    Query(q): Query<AdminListQuery>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    require_admin(&state, &headers).await?;
    let status = q.status.as_deref().unwrap_or("all");
    if !matches!(status, "all" | "hidden" | "visible") {
        return Err(ApiError::validation(
            [(
                "status".into(),
                "Status must be all, hidden or visible.".into(),
            )]
            .into(),
        ));
    }
    let limit = q.limit.unwrap_or(20).clamp(1, 50);
    let (c_created, c_id) = page_cursor(&q.cursor)?;
    let mut rows = sqlx::query_as::<_, Startup>(&format!(
        "{} WHERE ($1 = 'all' OR ($1 = 'hidden') = s.hidden)
           AND ($3::timestamptz IS NULL OR (s.created_at, s.id) < ($3, $4))
         ORDER BY s.created_at DESC, s.id DESC LIMIT $2",
        startup_select_admin()
    ))
    .bind(status)
    .bind(limit + 1)
    .bind(c_created)
    .bind(c_id)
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

/// GET /admin/audit-log — newest first.
pub async fn admin_audit_log(
    State(state): State<AppState>,
    Query(q): Query<AdminListQuery>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    require_admin(&state, &headers).await?;
    let limit = q.limit.unwrap_or(20).clamp(1, 50);
    let (c_created, c_id) = page_cursor(&q.cursor)?;
    let mut rows = sqlx::query_as::<_, AuditEntry>(
        "SELECT l.id, l.admin_id, u.handle AS admin_handle, l.action, l.target_type,
                l.target_id, l.details, l.created_at
         FROM admin_audit_log l JOIN users u ON u.id = l.admin_id
         WHERE ($2::timestamptz IS NULL OR (l.created_at, l.id) < ($2, $3))
         ORDER BY l.created_at DESC, l.id DESC LIMIT $1",
    )
    .bind(limit + 1)
    .bind(c_created)
    .bind(c_id)
    .fetch_all(&state.pool)
    .await?;
    let next_cursor = if rows.len() as i64 > limit {
        rows.truncate(limit as usize);
        rows.last().map(|r| encode_page_cursor(r.created_at, r.id))
    } else {
        None
    };
    Ok(Json(json!({ "data": rows, "next_cursor": next_cursor })))
}

// Hide/unhide route wrappers (bool-parameterised handlers above).
pub async fn admin_hide_startup(
    state: State<AppState>,
    path: Path<String>,
    headers: HeaderMap,
) -> ApiResult<Json<Startup>> {
    admin_set_startup_hidden(state, path, headers, true).await
}
pub async fn admin_unhide_startup(
    state: State<AppState>,
    path: Path<String>,
    headers: HeaderMap,
) -> ApiResult<Json<Startup>> {
    admin_set_startup_hidden(state, path, headers, false).await
}
pub async fn admin_hide_attack(
    state: State<AppState>,
    path: Path<String>,
    headers: HeaderMap,
) -> ApiResult<Json<Attack>> {
    admin_set_attack_hidden(state, path, headers, true).await
}
pub async fn admin_unhide_attack(
    state: State<AppState>,
    path: Path<String>,
    headers: HeaderMap,
) -> ApiResult<Json<Attack>> {
    admin_set_attack_hidden(state, path, headers, false).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::Config;
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};

    fn test_state() -> AppState {
        AppState {
            pool: sqlx::postgres::PgPoolOptions::new()
                .connect_lazy("postgres://unused:unused@localhost/unused")
                .unwrap(),
            config: Arc::new(Config {
                database_url: "postgres://unused".into(),
                session_secret: "test-secret-at-least-32-chars-long!!".into(),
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

    #[test]
    fn cursor_round_trip() {
        let now = Utc::now();
        let id = Uuid::new_v4();
        let encoded = encode_page_cursor(now, id);
        let (created, decoded_id) = page_cursor(&Some(encoded)).unwrap();
        assert_eq!(decoded_id, Some(id));
        // Millisecond precision survives the JSON round trip.
        assert_eq!(created.unwrap().timestamp_millis(), now.timestamp_millis());
        assert_eq!(page_cursor(&None).unwrap(), (None, None));
    }

    #[test]
    fn cursor_garbage_is_validation_error_not_panic() {
        assert!(decode_cursor("!!!not-base64!!!").is_err());
        assert!(decode_cursor("aGVsbG8").is_err()); // base64 of "hello", not JSON cursor
        let err = decode_cursor("!!!").unwrap_err();
        assert_eq!(err.status, StatusCode::UNPROCESSABLE_ENTITY);
    }

    #[tokio::test]
    async fn rate_limit_blocks_after_max_and_is_per_user() {
        let state = test_state();
        let user = Uuid::new_v4();
        // startup limit: 3/day
        for _ in 0..3 {
            assert!(rate_limit(&state, user, "startup").is_ok());
        }
        let err = rate_limit(&state, user, "startup").unwrap_err();
        assert_eq!(err.status, StatusCode::TOO_MANY_REQUESTS);
        assert!(err.retry_after_secs.unwrap() > 0);
        // Another user and another action are unaffected.
        assert!(rate_limit(&state, Uuid::new_v4(), "startup").is_ok());
        assert!(rate_limit(&state, user, "attack").is_ok());
    }
}
