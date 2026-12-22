//! Response shapes mirroring docs/API_CONTRACT.md / frontend/src/types.ts.

use chrono::{DateTime, Utc};
use serde::{Serialize, Serializer};
use uuid::Uuid;

/// ISO 8601 UTC with millis + Z, as in the contract examples.
pub fn ts<S: Serializer>(dt: &DateTime<Utc>, s: S) -> Result<S::Ok, S::Error> {
    s.serialize_str(&dt.format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string())
}

#[derive(Debug, Clone, sqlx::FromRow, Serialize)]
pub struct User {
    pub id: Uuid,
    pub handle: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub role: String,
    pub attack_count: i64,
    pub give_to_get_waived: bool,
    #[serde(serialize_with = "ts")]
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, sqlx::FromRow, Serialize)]
pub struct Startup {
    pub id: Uuid,
    pub challenger_id: Uuid,
    pub challenger_handle: String,
    pub name: String,
    pub url: String,
    pub pitch: String,
    pub screenshot_url: Option<String>,
    pub roast_level: String,
    pub hp: i32,
    pub attack_count: i64,
    pub total_funny_votes: i64,
    pub total_useful_votes: i64,
    pub is_boss_of_day: bool,
    #[serde(serialize_with = "ts")]
    pub created_at: DateTime<Utc>,
    #[serde(serialize_with = "ts")]
    pub updated_at: DateTime<Utc>,
    /// Hottest-tab sort key; internal, never serialized.
    #[serde(skip)]
    #[sqlx(default)]
    pub hot_score: i64,
    /// Only present in admin responses / admin startup detail (Step 4).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[sqlx(default)]
    pub hidden: Option<bool>,
}

#[derive(Debug, Clone, sqlx::FromRow, Serialize)]
pub struct Attack {
    pub id: Uuid,
    pub startup_id: Uuid,
    pub sensei_id: Uuid,
    pub sensei_handle: String,
    pub burn: String,
    pub real_problem: String,
    pub power_up: String,
    pub funny_votes: i64,
    pub useful_votes: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub viewer_votes: Option<Vec<String>>,
    #[serde(serialize_with = "ts")]
    pub created_at: DateTime<Utc>,
    /// Only present for admin viewers (Step 4 moderation).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[sqlx(default)]
    pub hidden: Option<bool>,
    /// Only present on profile attacks (which startup was attacked).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[sqlx(default)]
    pub startup_name: Option<String>,
}

#[derive(Debug, Clone, sqlx::FromRow, Serialize)]
pub struct StartupUpdate {
    pub id: Uuid,
    pub startup_id: Uuid,
    pub challenger_handle: String,
    pub title: String,
    pub body: String,
    #[serde(serialize_with = "ts")]
    pub created_at: DateTime<Utc>,
}

/// Startup SELECT with derived HP / counts. HP derived from votes (see migration).
pub const STARTUP_SELECT: &str = r#"
SELECT s.id, s.challenger_id, u.handle AS challenger_handle, s.name, s.url,
       s.pitch, s.screenshot_url, s.roast_level,
       GREATEST(0, 100 - 5 * (
           SELECT COUNT(*) FROM attacks a
           WHERE a.startup_id = s.id AND NOT a.hidden
             AND (SELECT COUNT(*) FROM votes v WHERE v.attack_id = a.id AND v.kind = 'useful') >= 3
       ))::int AS hp,
       (SELECT COUNT(*) FROM attacks a WHERE a.startup_id = s.id AND NOT a.hidden) AS attack_count,
       (SELECT COUNT(*) FROM votes v JOIN attacks a ON a.id = v.attack_id
         WHERE a.startup_id = s.id AND NOT a.hidden AND v.kind = 'funny') AS total_funny_votes,
       (SELECT COUNT(*) FROM votes v JOIN attacks a ON a.id = v.attack_id
         WHERE a.startup_id = s.id AND NOT a.hidden AND v.kind = 'useful') AS total_useful_votes,
       s.is_boss_of_day, s.created_at, s.updated_at, NULL::boolean AS hidden,
       ((SELECT COUNT(*) FROM attacks a WHERE a.startup_id = s.id AND NOT a.hidden) * 10
        + (SELECT COUNT(*) FROM votes v JOIN attacks a ON a.id = v.attack_id
            WHERE a.startup_id = s.id AND NOT a.hidden)) AS hot_score
FROM startups s JOIN users u ON u.id = s.challenger_id
"#;

pub const ATTACK_SELECT: &str = r#"
SELECT a.id, a.startup_id, a.sensei_id, u.handle AS sensei_handle,
       a.burn, a.real_problem, a.power_up,
       (SELECT COUNT(*) FROM votes v WHERE v.attack_id = a.id AND v.kind = 'funny') AS funny_votes,
       (SELECT COUNT(*) FROM votes v WHERE v.attack_id = a.id AND v.kind = 'useful') AS useful_votes,
       CASE WHEN $2::uuid IS NULL THEN NULL
            ELSE COALESCE((SELECT array_agg(v.kind ORDER BY v.kind) FROM votes v
                            WHERE v.attack_id = a.id AND v.user_id = $2), '{}'::text[])
       END AS viewer_votes,
       a.created_at,
       CASE WHEN $3 THEN a.hidden ELSE NULL END AS hidden,
       NULL::text AS startup_name
FROM attacks a JOIN users u ON u.id = a.sensei_id
WHERE a.startup_id = $1 AND ($3 OR NOT a.hidden)
ORDER BY useful_votes DESC, funny_votes DESC, a.created_at ASC
"#;

pub const USER_SELECT: &str = r#"
SELECT u.id, u.handle, u.display_name, u.avatar_url, u.role,
       (SELECT COUNT(*) FROM attacks a WHERE a.sensei_id = u.id AND NOT a.hidden) AS attack_count,
       u.give_to_get_waived, u.created_at
FROM users u
"#;

#[derive(Debug, Clone, sqlx::FromRow, Serialize)]
pub struct Report {
    pub id: Uuid,
    pub reporter_id: Uuid,
    pub target_type: String,
    pub target_id: Uuid,
    pub reason: String,
    pub status: String,
    #[serde(serialize_with = "ts")]
    pub created_at: DateTime<Utc>,
    /// Admin list only: who reported.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[sqlx(default)]
    pub reporter_handle: Option<String>,
    /// Admin list only: startup name, or attack burn excerpt.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[sqlx(default)]
    pub target_label: Option<String>,
    /// Admin list only: is the target currently hidden?
    #[serde(skip_serializing_if = "Option::is_none")]
    #[sqlx(default)]
    pub target_hidden: Option<bool>,
}

#[derive(Debug, Clone, sqlx::FromRow, Serialize)]
pub struct AuditEntry {
    pub id: Uuid,
    pub admin_id: Uuid,
    pub admin_handle: String,
    pub action: String,
    pub target_type: String,
    pub target_id: Uuid,
    pub details: serde_json::Value,
    #[serde(serialize_with = "ts")]
    pub created_at: DateTime<Utc>,
}

/// Admin variant of STARTUP_SELECT that exposes the hidden flag.
pub fn startup_select_admin() -> String {
    STARTUP_SELECT.replace("NULL::boolean AS hidden", "s.hidden AS hidden")
}
