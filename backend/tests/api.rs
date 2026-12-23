//! API integration tests against a REAL Postgres (Step 5).
//!
//! These replace Step 4's ad-hoc 55 curl checks with repeatable in-repo
//! tests covering the PRD quality bar: auth-required paths, give-to-get,
//! voting uniqueness/toggle/own-vote, HP crossing, permissions, hidden
//! exclusion, reports, Boss invariant, validation, CORS, CSRF, logout.
//!
//! Run:  TEST_DATABASE_URL=postgres://postgres@localhost:5432/roastarena_test \
//!         cargo test --test api
//! The database must be DISPOSABLE: every test truncates all tables.
//! Without TEST_DATABASE_URL the tests print a skip notice and pass
//! (so plain `cargo test` works with no DB) — CI always sets it.
//!
//! Sessions are DB fixtures (inserted rows with a known token): real
//! OAuth cannot run without provider credentials. That limitation is
//! labelled here and in docs/STEP5_REVIEW.md; OAuth start/callback
//! behaviour is only tested for the not-configured path.

use axum::body::Body;
use axum::http::{header, HeaderMap, Method, Request, StatusCode};
use roastarena_backend::auth::{csrf_token_for, hash_token};
use roastarena_backend::config::Config;
use roastarena_backend::{build_app, AppState};
use serde_json::{json, Value};
use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;
use std::sync::OnceLock;
use tokio::sync::{Mutex, MutexGuard};
use tower::ServiceExt;
use uuid::Uuid;

const SECRET: &str = "integration-test-secret-at-least-32-chars";
const ORIGIN: &str = "http://localhost:5173";

/// Tests share one disposable DB, so they run serially behind this lock.
fn lock() -> &'static Mutex<()> {
    static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| Mutex::new(()))
}

struct Harness {
    _guard: MutexGuard<'static, ()>,
    pool: PgPool,
    app: axum::Router,
    state: AppState,
}

/// None => TEST_DATABASE_URL unset, test is skipped (with a loud notice).
async fn harness() -> Option<Harness> {
    let url = match std::env::var("TEST_DATABASE_URL") {
        Ok(u) if !u.trim().is_empty() => u,
        _ => {
            eprintln!("SKIP: TEST_DATABASE_URL not set — API integration test not run");
            return None;
        }
    };
    let guard = lock().lock().await;
    let pool = PgPoolOptions::new()
        .max_connections(5)
        .connect(&url)
        .await
        .expect("connect TEST_DATABASE_URL");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("migrations");
    sqlx::query(
        "TRUNCATE admin_audit_log, reports, votes, updates, attacks, startups, sessions, users
         RESTART IDENTITY CASCADE",
    )
    .execute(&pool)
    .await
    .expect("truncate disposable test db");
    let config = Config {
        database_url: url,
        session_secret: SECRET.into(),
        frontend_origin: ORIGIN.into(),
        oauth_redirect_base: "http://localhost:8080".into(),
        port: 8080,
        cookie_secure: false,
        cookie_samesite: "lax".into(),
        google: None,
        github: None,
    };
    let state = AppState::new(pool.clone(), config);
    let app = build_app(state.clone());
    Some(Harness {
        _guard: guard,
        pool,
        app,
        state,
    })
}

#[derive(Clone)]
struct Actor {
    id: Uuid,
    handle: String,
    token: String,
    csrf: String,
}

impl Harness {
    /// Insert a user + DB session fixture with a known token.
    async fn actor(&self, handle: &str, role: &str, waived: bool) -> Actor {
        let (id,): (Uuid,) = sqlx::query_as(
            "INSERT INTO users (provider, provider_user_id, handle, display_name, role, give_to_get_waived)
             VALUES ('github', $1, $2, $3, $4, $5) RETURNING id",
        )
        .bind(format!("test-{handle}"))
        .bind(handle)
        .bind(handle)
        .bind(role)
        .bind(waived)
        .fetch_one(&self.pool)
        .await
        .expect("insert user fixture");
        let token = format!("test-token-{handle}-{}", Uuid::new_v4());
        let token_hash = hash_token(SECRET, &token);
        let csrf = csrf_token_for(&self.state, &token_hash);
        sqlx::query(
            "INSERT INTO sessions (user_id, token_hash, csrf_hash, expires_at)
             VALUES ($1, $2, $3, now() + interval '1 day')",
        )
        .bind(id)
        .bind(&token_hash)
        .bind(hash_token(SECRET, &csrf))
        .execute(&self.pool)
        .await
        .expect("insert session fixture");
        Actor {
            id,
            handle: handle.into(),
            token,
            csrf,
        }
    }

    async fn req(
        &self,
        method: Method,
        path: &str,
        actor: Option<&Actor>,
        csrf: Option<&str>,
        body: Option<Value>,
    ) -> (StatusCode, Value, HeaderMap) {
        let mut builder = Request::builder().method(method).uri(path);
        if let Some(a) = actor {
            builder = builder.header(header::COOKIE, format!("roast_session={}", a.token));
        }
        if let Some(c) = csrf {
            builder = builder.header("x-csrf-token", c);
        }
        let body = match body {
            Some(v) => {
                builder = builder.header(header::CONTENT_TYPE, "application/json");
                Body::from(v.to_string())
            }
            None => Body::empty(),
        };
        let resp = self
            .app
            .clone()
            .oneshot(builder.body(body).unwrap())
            .await
            .unwrap();
        let status = resp.status();
        let headers = resp.headers().clone();
        let bytes = axum::body::to_bytes(resp.into_body(), 1 << 20)
            .await
            .unwrap();
        let value: Value = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
        (status, value, headers)
    }

    /// Authenticated mutation with correct CSRF.
    async fn post(&self, path: &str, actor: &Actor, body: Value) -> (StatusCode, Value) {
        let (s, v, _) = self
            .req(
                Method::POST,
                path,
                Some(actor),
                Some(&actor.csrf),
                Some(body),
            )
            .await;
        (s, v)
    }

    async fn get(&self, path: &str, actor: Option<&Actor>) -> (StatusCode, Value) {
        let (s, v, _) = self.req(Method::GET, path, actor, None, None).await;
        (s, v)
    }

    async fn make_startup(&self, owner: &Actor, name: &str) -> Value {
        let (s, v) = self
            .post(
                "/startups",
                owner,
                json!({
                    "name": name,
                    "url": "https://example.com",
                    "pitch": "A pitch that is long enough to pass.",
                    "screenshot_url": null,
                    "roast_level": "medium"
                }),
            )
            .await;
        assert_eq!(s, StatusCode::CREATED, "make_startup {name}: {v}");
        v
    }

    async fn make_attack(&self, sensei: &Actor, startup_id: &str) -> Value {
        let (s, v) = self
            .post(
                &format!("/startups/{startup_id}/attacks"),
                sensei,
                json!({
                    "burn": "Your landing page says nothing at all.",
                    "real_problem": "No clear user, no clear pain, no price.",
                    "power_up": "Pick one user and rewrite the hero for them."
                }),
            )
            .await;
        assert_eq!(s, StatusCode::CREATED, "make_attack: {v}");
        v
    }
}

#[tokio::test]
async fn auth_required_me_and_logout_invalidation() {
    let Some(h) = harness().await else { return };
    let user = h.actor("meera", "user", false).await;

    // Unauthenticated paths.
    let (s, v) = h.get("/auth/me", None).await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
    assert_eq!(v["error"]["code"], "unauthenticated");
    let (s, _, _) = h
        .req(
            Method::POST,
            "/startups",
            None,
            None,
            Some(json!({"name":"Nope Co","url":"https://example.com","pitch":"a pitch long enough","roast_level":"mild"})),
        )
        .await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
    let (s, _) = h.get("/admin/reports", None).await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
    let (s, _) = h
        .get(
            "/auth/me",
            Some(&Actor {
                token: "bogus".into(),
                ..user.clone()
            }),
        )
        .await;
    assert_eq!(s, StatusCode::UNAUTHORIZED, "bogus session token");

    // /auth/me shape + csrf token.
    let (s, v) = h.get("/auth/me", Some(&user)).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["handle"], "meera");
    assert_eq!(v["csrf_token"], user.csrf);
    assert_eq!(v["attack_count"], 0);

    // Logout needs CSRF: missing and wrong both 403, session survives.
    let (s, _, _) = h
        .req(Method::POST, "/auth/logout", Some(&user), None, None)
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    let (s, _, _) = h
        .req(
            Method::POST,
            "/auth/logout",
            Some(&user),
            Some("wrong-token"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    let (s, _) = h.get("/auth/me", Some(&user)).await;
    assert_eq!(s, StatusCode::OK);

    // Proper logout: 204, then the same cookie is dead.
    let (s, _, headers) = h
        .req(
            Method::POST,
            "/auth/logout",
            Some(&user),
            Some(&user.csrf),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::NO_CONTENT);
    let cookies: Vec<String> = headers
        .get_all(header::SET_COOKIE)
        .iter()
        .map(|c| c.to_str().unwrap().to_string())
        .collect();
    assert!(
        cookies.iter().any(|c| c.starts_with("roast_session=")
            && c.contains("HttpOnly")
            && c.contains("Max-Age=0")),
        "session cookie cleared HttpOnly: {cookies:?}"
    );
    let (s, _) = h.get("/auth/me", Some(&user)).await;
    assert_eq!(
        s,
        StatusCode::UNAUTHORIZED,
        "session invalidated server-side"
    );
}

#[tokio::test]
async fn give_to_get_locked_unlocked_and_waived() {
    let Some(h) = harness().await else { return };
    let host = h.actor("host_founder", "user", true).await;
    let founder = h.actor("new_founder", "user", false).await;
    let waived = h.actor("waived_user", "user", true).await;
    let s1 = h.make_startup(&host, "Host One").await;
    let s2 = h.make_startup(&host, "Host Two").await;

    // Locked at 0 attacks.
    let (s, v) = h
        .post("/startups", &founder, json!({"name":"Founder Co","url":"https://example.com","pitch":"a pitch long enough","roast_level":"mild"}))
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    assert_eq!(v["error"]["code"], "give_to_get_required");

    // One attack is not enough.
    h.make_attack(&founder, s1["id"].as_str().unwrap()).await;
    let (s, _) = h
        .post("/startups", &founder, json!({"name":"Founder Co","url":"https://example.com","pitch":"a pitch long enough","roast_level":"mild"}))
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);

    // Second attack unlocks.
    h.make_attack(&founder, s2["id"].as_str().unwrap()).await;
    let (s, v) = h
        .post("/startups", &founder, json!({"name":"Founder Co","url":"https://example.com","pitch":"a pitch long enough","roast_level":"mild"}))
        .await;
    assert_eq!(s, StatusCode::CREATED, "{v}");
    assert_eq!(v["hp"], 100);

    // Waived user submits with zero attacks.
    let (s, _) = h
        .post("/startups", &waived, json!({"name":"Waived Co","url":"https://example.com","pitch":"a pitch long enough","roast_level":"mild"}))
        .await;
    assert_eq!(s, StatusCode::CREATED);

    // Own-startup attack is forbidden.
    let (s, _) = h
        .post(
            &format!("/startups/{}/attacks", s1["id"].as_str().unwrap()),
            &host,
            json!({"burn":"attacking my own startup here","real_problem":"this should be blocked fully","power_up":"this should never be stored"}),
        )
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn validation_field_errors() {
    let Some(h) = harness().await else { return };
    let user = h.actor("validator", "user", true).await;
    let host = h.actor("val_host", "user", true).await;
    let startup = h.make_startup(&host, "Val Host Co").await;
    let sid = startup["id"].as_str().unwrap();

    let (s, v) = h
        .post("/startups", &user, json!({"name":"x","url":"javascript:alert(1)","pitch":"short","screenshot_url":"https://user:pass@example.com","roast_level":"nuclear"}))
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(v["error"]["code"], "validation_failed");
    for field in ["name", "url", "pitch", "screenshot_url", "roast_level"] {
        assert!(
            v["error"]["fields"][field].is_string(),
            "field {field}: {v}"
        );
    }

    let (s, v) = h
        .post(
            &format!("/startups/{sid}/attacks"),
            &user,
            json!({"burn":"short","real_problem":"short","power_up":"short"}),
        )
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    for field in ["burn", "real_problem", "power_up"] {
        assert!(v["error"]["fields"][field].is_string(), "field {field}");
    }

    let attack = h.make_attack(&user, sid).await;
    let aid = attack["id"].as_str().unwrap();
    let voter = h.actor("val_voter", "user", false).await;
    let (s, v) = h
        .post(
            &format!("/attacks/{aid}/vote"),
            &voter,
            json!({"kind":"meh","active":true}),
        )
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(v["error"]["fields"]["kind"].is_string());
    let (s, v) = h
        .post(
            &format!("/attacks/{aid}/vote"),
            &voter,
            json!({"kind":"funny"}),
        )
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(v["error"]["fields"]["active"].is_string());

    let (s, v) = h
        .post(
            "/reports",
            &voter,
            json!({"target_type":"attack","target_id":aid,"reason":"x"}),
        )
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(v["error"]["fields"]["reason"].is_string());

    let (s, _) = h.get("/startups?tab=bogus", None).await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    let (s, _) = h.get("/startups?cursor=!!!garbage!!!", None).await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);

    // Malformed JSON body -> 422 envelope, not a 500/panic.
    let req = Request::builder()
        .method(Method::POST)
        .uri("/startups")
        .header(header::COOKIE, format!("roast_session={}", user.token))
        .header("x-csrf-token", &user.csrf)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from("{not json"))
        .unwrap();
    let resp = h.app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn voting_uniqueness_toggle_own_vote_and_hp_crossing() {
    let Some(h) = harness().await else { return };
    let host = h.actor("vote_host", "user", true).await;
    let sensei = h.actor("vote_sensei", "user", false).await;
    let startup = h.make_startup(&host, "Vote Co").await;
    let sid = startup["id"].as_str().unwrap();
    let attack = h.make_attack(&sensei, sid).await;
    let aid = attack["id"].as_str().unwrap();

    let v1 = h.actor("voter_one", "user", false).await;
    let v2 = h.actor("voter_two", "user", false).await;
    let v3 = h.actor("voter_three", "user", false).await;

    // Own-attack vote forbidden; ghost attack 404.
    let (s, _) = h
        .post(
            &format!("/attacks/{aid}/vote"),
            &sensei,
            json!({"kind":"useful","active":true}),
        )
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    let (s, _) = h
        .post(
            &format!("/attacks/{}/vote", Uuid::new_v4()),
            &v1,
            json!({"kind":"useful","active":true}),
        )
        .await;
    assert_eq!(s, StatusCode::NOT_FOUND);

    // Two useful: HP still 100. Third crosses: HP 95.
    for (voter, expect_hp) in [(&v1, 100), (&v2, 100), (&v3, 95)] {
        let (s, v) = h
            .post(
                &format!("/attacks/{aid}/vote"),
                voter,
                json!({"kind":"useful","active":true}),
            )
            .await;
        assert_eq!(s, StatusCode::OK, "{v}");
        assert_eq!(v["startup_hp"], expect_hp);
    }
    // Idempotent repeat: count unchanged.
    let (s, v) = h
        .post(
            &format!("/attacks/{aid}/vote"),
            &v3,
            json!({"kind":"useful","active":true}),
        )
        .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["useful_votes"], 3);
    assert_eq!(v["viewer_votes"], json!(["useful"]));

    // Funny is independent of Useful.
    let (s, v) = h
        .post(
            &format!("/attacks/{aid}/vote"),
            &v3,
            json!({"kind":"funny","active":true}),
        )
        .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["funny_votes"], 1);
    assert_eq!(v["useful_votes"], 3);
    assert_eq!(v["startup_hp"], 95);

    // Toggle useful off: back below threshold, HP restored.
    let (s, v) = h
        .post(
            &format!("/attacks/{aid}/vote"),
            &v3,
            json!({"kind":"useful","active":false}),
        )
        .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["useful_votes"], 2);
    assert_eq!(v["startup_hp"], 100);

    // Detail agrees with vote responses.
    let (s, v) = h.get(&format!("/startups/{sid}"), Some(&v1)).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["startup"]["hp"], 100);
    assert_eq!(v["attacks"][0]["viewer_votes"], json!(["useful"]));
}

#[tokio::test]
async fn permissions_updates_hidden_exclusion_and_profile_stats() {
    let Some(h) = harness().await else { return };
    let owner = h.actor("perm_owner", "user", true).await;
    let other = h.actor("perm_other", "user", false).await;
    let admin = h.actor("perm_admin", "admin", false).await;
    let startup = h.make_startup(&owner, "Perm Co").await;
    let sid = startup["id"].as_str().unwrap();
    let attack = h.make_attack(&other, sid).await;
    let aid = attack["id"].as_str().unwrap();

    // Comeback update: owner only.
    let (s, _) = h
        .post(
            &format!("/startups/{sid}/updates"),
            &other,
            json!({"title":"Hijack","body":"Trying to post on someone else's startup."}),
        )
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    let (s, v) = h
        .post(
            &format!("/startups/{sid}/updates"),
            &owner,
            json!({"title":"Fixed the hero","body":"Rewrote the hero for one clear user."}),
        )
        .await;
    assert_eq!(s, StatusCode::CREATED, "{v}");

    // Non-admin cannot use admin endpoints.
    let (s, _) = h.get("/admin/reports", Some(&other)).await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    let (s, _) = h
        .post(&format!("/admin/startups/{sid}/hide"), &other, json!({}))
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);

    // Admin hides the startup: gone from feed/detail/profile for others,
    // still visible to admin with the hidden flag.
    let (s, v) = h
        .post(&format!("/admin/startups/{sid}/hide"), &admin, json!({}))
        .await;
    assert_eq!(s, StatusCode::OK, "{v}");
    assert_eq!(v["hidden"], true);
    let (s, _) = h.get(&format!("/startups/{sid}"), Some(&other)).await;
    assert_eq!(s, StatusCode::NOT_FOUND);
    let (s, _) = h.get(&format!("/startups/{sid}"), None).await;
    assert_eq!(s, StatusCode::NOT_FOUND);
    let (s, v) = h.get(&format!("/startups/{sid}"), Some(&admin)).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["startup"]["hidden"], true);
    let (s, v) = h.get("/startups?tab=new", None).await;
    assert_eq!(s, StatusCode::OK);
    assert!(v["data"].as_array().unwrap().iter().all(|x| x["id"] != sid));

    // Profile stats regression (Step 5 fix): the sensei's attack sits on a
    // hidden startup, so attacks_given must match the visible list (0),
    // while give-to-get credit (attack_count via /auth/me) is kept (1).
    let (s, v) = h.get(&format!("/users/{}", other.handle), None).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["attacks"].as_array().unwrap().len(), 0);
    assert_eq!(v["stats"]["attacks_given"], 0);
    let (s, v) = h.get("/auth/me", Some(&other)).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["attack_count"], 1);

    // Unhide restores visibility; hiding the attack drops it from detail.
    let (s, _) = h
        .post(&format!("/admin/startups/{sid}/unhide"), &admin, json!({}))
        .await;
    assert_eq!(s, StatusCode::OK);
    let (s, _) = h
        .post(&format!("/admin/attacks/{aid}/hide"), &admin, json!({}))
        .await;
    assert_eq!(s, StatusCode::OK);
    let (s, v) = h.get(&format!("/startups/{sid}"), None).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["attacks"].as_array().unwrap().len(), 0);
    assert_eq!(v["startup"]["attack_count"], 0);
    // Voting on a hidden attack is 404.
    let voter = h.actor("perm_voter", "user", false).await;
    let (s, _) = h
        .post(
            &format!("/attacks/{aid}/vote"),
            &voter,
            json!({"kind":"funny","active":true}),
        )
        .await;
    assert_eq!(s, StatusCode::NOT_FOUND);

    // Unknown profile 404.
    let (s, _) = h.get("/users/no_such_handle", None).await;
    assert_eq!(s, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn reports_duplicate_self_ghost_and_resolve() {
    let Some(h) = harness().await else { return };
    let owner = h.actor("rep_owner", "user", true).await;
    let sensei = h.actor("rep_sensei", "user", false).await;
    let reporter = h.actor("rep_reporter", "user", false).await;
    let admin = h.actor("rep_admin", "admin", false).await;
    let startup = h.make_startup(&owner, "Report Co").await;
    let sid = startup["id"].as_str().unwrap();
    let attack = h.make_attack(&sensei, sid).await;
    let aid = attack["id"].as_str().unwrap();

    // Self-report 403 (own attack and own startup).
    let (s, _) = h
        .post(
            "/reports",
            &sensei,
            json!({"target_type":"attack","target_id":aid,"reason":"reporting myself"}),
        )
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    let (s, _) = h
        .post(
            "/reports",
            &owner,
            json!({"target_type":"startup","target_id":sid,"reason":"reporting myself"}),
        )
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    // Ghost target 404.
    let (s, _) = h.post("/reports", &reporter, json!({"target_type":"attack","target_id":Uuid::new_v4().to_string(),"reason":"ghost target here"})).await;
    assert_eq!(s, StatusCode::NOT_FOUND);

    // Create + duplicate open 409.
    let (s, v) = h.post("/reports", &reporter, json!({"target_type":"attack","target_id":aid,"reason":"Personal attack, not product roast"})).await;
    assert_eq!(s, StatusCode::CREATED, "{v}");
    let report_id = v["id"].as_str().unwrap().to_string();
    let (s, v) = h.post("/reports", &reporter, json!({"target_type":"attack","target_id":aid,"reason":"Reporting the same thing again"})).await;
    assert_eq!(s, StatusCode::CONFLICT);
    assert_eq!(v["error"]["code"], "conflict");

    // Admin queue shows it with labels; resolve; re-resolve 409; ghost 404.
    let (s, v) = h.get("/admin/reports?status=open", Some(&admin)).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["data"][0]["reporter_handle"], "rep_reporter");
    assert!(v["data"][0]["target_label"].is_string());
    let (s, v) = h
        .post(
            &format!("/admin/reports/{report_id}/resolve"),
            &admin,
            json!({"status":"actioned"}),
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{v}");
    assert_eq!(v["status"], "actioned");
    let (s, _) = h
        .post(
            &format!("/admin/reports/{report_id}/resolve"),
            &admin,
            json!({"status":"dismissed"}),
        )
        .await;
    assert_eq!(s, StatusCode::CONFLICT);
    let (s, _) = h
        .post(
            &format!("/admin/reports/{}/resolve", Uuid::new_v4()),
            &admin,
            json!({"status":"actioned"}),
        )
        .await;
    assert_eq!(s, StatusCode::NOT_FOUND);
    // After resolution the reporter may report again (open-only uniqueness).
    let (s, _) = h.post("/reports", &reporter, json!({"target_type":"attack","target_id":aid,"reason":"It happened again after resolve"})).await;
    assert_eq!(s, StatusCode::CREATED);
}

#[tokio::test]
async fn boss_single_invariant_and_hidden_boss() {
    let Some(h) = harness().await else { return };
    let owner = h.actor("boss_owner", "user", true).await;
    let admin = h.actor("boss_admin", "admin", false).await;
    let a = h.make_startup(&owner, "Boss Alpha").await;
    let b = h.make_startup(&owner, "Boss Beta").await;
    let (a_id, b_id) = (a["id"].as_str().unwrap(), b["id"].as_str().unwrap());

    let (s, v) = h
        .post("/admin/boss-of-day", &admin, json!({"startup_id": a_id}))
        .await;
    assert_eq!(s, StatusCode::OK, "{v}");
    assert_eq!(v["is_boss_of_day"], true);
    let (s, v) = h
        .post("/admin/boss-of-day", &admin, json!({"startup_id": b_id}))
        .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["is_boss_of_day"], true);

    // Exactly one Boss in DB and in the feed payload.
    let (count,): (i64,) = sqlx::query_as("SELECT COUNT(*) FROM startups WHERE is_boss_of_day")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    assert_eq!(count, 1);
    let (s, v) = h.get("/startups?tab=new", None).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["boss"]["id"], b_id);

    // Hiding the Boss clears it; a hidden startup cannot be made Boss.
    let (s, _) = h
        .post(&format!("/admin/startups/{b_id}/hide"), &admin, json!({}))
        .await;
    assert_eq!(s, StatusCode::OK);
    let (s, v) = h.get("/startups?tab=new", None).await;
    assert_eq!(s, StatusCode::OK);
    assert!(v["boss"].is_null());
    let (s, v) = h
        .post("/admin/boss-of-day", &admin, json!({"startup_id": b_id}))
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(v["error"]["fields"]["startup_id"].is_string());
    let (s, _) = h
        .post(
            "/admin/boss-of-day",
            &admin,
            json!({"startup_id": Uuid::new_v4().to_string()}),
        )
        .await;
    assert_eq!(s, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn feed_tabs_order_and_cursor_pagination() {
    let Some(h) = harness().await else { return };
    let owner = h.actor("feed_owner", "user", true).await;
    let sensei = h.actor("feed_sensei", "user", false).await;
    // Two owners: the 3/day submit rate limit is real (tested separately).
    let owner2 = h.actor("feed_owner2", "user", true).await;
    let mut ids = Vec::new();
    for (i, name) in ["Feed One", "Feed Two", "Feed Three", "Feed Four"]
        .iter()
        .enumerate()
    {
        let s = h
            .make_startup(if i % 2 == 0 { &owner } else { &owner2 }, name)
            .await;
        ids.push(s["id"].as_str().unwrap().to_string());
    }
    // Feed One gets 3 attacks (leaves needs_attacks), Feed Two gets 1.
    for _ in 0..3 {
        h.make_attack(&sensei, &ids[0]).await;
    }
    h.make_attack(&sensei, &ids[1]).await;

    // New: newest first.
    let (s, v) = h.get("/startups?tab=new&limit=2", None).await;
    assert_eq!(s, StatusCode::OK);
    let page1: Vec<&str> = v["data"]
        .as_array()
        .unwrap()
        .iter()
        .map(|x| x["id"].as_str().unwrap())
        .collect();
    assert_eq!(page1, vec![ids[3].as_str(), ids[2].as_str()]);
    let cursor = v["next_cursor"].as_str().expect("next_cursor").to_string();
    let (s, v) = h
        .get(&format!("/startups?tab=new&limit=2&cursor={cursor}"), None)
        .await;
    assert_eq!(s, StatusCode::OK);
    let page2: Vec<&str> = v["data"]
        .as_array()
        .unwrap()
        .iter()
        .map(|x| x["id"].as_str().unwrap())
        .collect();
    assert_eq!(page2, vec![ids[1].as_str(), ids[0].as_str()]);
    assert!(v["next_cursor"].is_null());

    // Needs attacks: only <3 attacks, oldest first.
    let (s, v) = h.get("/startups?tab=needs_attacks", None).await;
    assert_eq!(s, StatusCode::OK);
    let needs: Vec<&str> = v["data"]
        .as_array()
        .unwrap()
        .iter()
        .map(|x| x["id"].as_str().unwrap())
        .collect();
    assert_eq!(
        needs,
        vec![ids[1].as_str(), ids[2].as_str(), ids[3].as_str()]
    );

    // Hottest: most attacks first.
    let (s, v) = h.get("/startups?tab=hottest", None).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["data"][0]["id"], ids[0]);
    assert_eq!(v["data"][1]["id"], ids[1]);
}

#[tokio::test]
async fn cors_security_headers_and_error_envelope() {
    let Some(h) = harness().await else { return };

    // Allowed origin preflight.
    let req = Request::builder()
        .method(Method::OPTIONS)
        .uri("/startups")
        .header(header::ORIGIN, ORIGIN)
        .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
        .header(
            header::ACCESS_CONTROL_REQUEST_HEADERS,
            "content-type,x-csrf-token",
        )
        .body(Body::empty())
        .unwrap();
    let resp = h.app.clone().oneshot(req).await.unwrap();
    assert_eq!(
        resp.headers()
            .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
            .unwrap(),
        ORIGIN
    );
    assert_eq!(
        resp.headers()
            .get(header::ACCESS_CONTROL_ALLOW_CREDENTIALS)
            .unwrap(),
        "true"
    );

    // Evil origin gets no CORS grant.
    let req = Request::builder()
        .method(Method::OPTIONS)
        .uri("/startups")
        .header(header::ORIGIN, "https://evil.example")
        .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
        .body(Body::empty())
        .unwrap();
    let resp = h.app.clone().oneshot(req).await.unwrap();
    // tower-http always emits the one configured origin; a browser at
    // evil.example blocks the response because ACAO != its origin.
    let acao = resp.headers().get(header::ACCESS_CONTROL_ALLOW_ORIGIN);
    assert!(
        acao.map(|v| v != "https://evil.example").unwrap_or(true),
        "evil origin must never be granted: {acao:?}"
    );

    // Security headers on API responses.
    let (s, v, headers) = h.req(Method::GET, "/health", None, None, None).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["status"], "ok");
    assert_eq!(headers.get("x-content-type-options").unwrap(), "nosniff");
    assert!(headers.get("referrer-policy").is_some());
    assert_eq!(headers.get(header::CACHE_CONTROL).unwrap(), "no-store");

    // Unknown route: contract envelope, no internals leaked.
    let (s, v) = h.get("/definitely/not/a/route", None).await;
    assert_eq!(s, StatusCode::NOT_FOUND);
    assert_eq!(v["error"]["code"], "not_found");
    let text = v.to_string();
    assert!(!text.contains("sqlx") && !text.contains("panicked") && !text.contains(SECRET));
}

#[tokio::test]
async fn rate_limit_attack_exhaustion() {
    let Some(h) = harness().await else { return };
    let owner = h.actor("rl_owner", "user", true).await;
    let sensei = h.actor("rl_sensei", "user", false).await;
    let startup = h.make_startup(&owner, "Rate Co").await;
    let sid = startup["id"].as_str().unwrap();
    for i in 0..10 {
        let (s, v) = h
            .post(&format!("/startups/{sid}/attacks"), &sensei, json!({"burn":format!("burn number {i} is here ok"),"real_problem":"the real problem is stated here","power_up":"the power up is stated here ok"}))
            .await;
        assert_eq!(s, StatusCode::CREATED, "attack {i}: {v}");
    }
    let (s, v, headers) = h
        .req(
            Method::POST,
            &format!("/startups/{sid}/attacks"),
            Some(&sensei),
            Some(&sensei.csrf),
            Some(json!({"burn":"one burn too many here","real_problem":"the real problem is stated here","power_up":"the power up is stated here ok"})),
        )
        .await;
    assert_eq!(s, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(v["error"]["code"], "rate_limited");
    assert!(headers.get(header::RETRY_AFTER).is_some());
}

#[tokio::test]
async fn oauth_not_configured_and_unknown_provider() {
    let Some(h) = harness().await else { return };
    // No provider credentials in test config: honest 503, unknown 404.
    let (s, v) = h.get("/auth/google", None).await;
    assert_eq!(s, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(v["error"]["code"], "oauth_not_configured");
    let (s, _) = h.get("/auth/github", None).await;
    assert_eq!(s, StatusCode::SERVICE_UNAVAILABLE);
    let (s, _) = h.get("/auth/bogus", None).await;
    assert_eq!(s, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn admin_actions_are_audit_logged() {
    let Some(h) = harness().await else { return };
    let owner = h.actor("audit_owner", "user", true).await;
    let admin = h.actor("audit_admin", "admin", false).await;
    let target = h.actor("audit_target", "user", false).await;
    let startup = h.make_startup(&owner, "Audit Co").await;
    let sid = startup["id"].as_str().unwrap();

    let (s, _) = h
        .post(&format!("/admin/startups/{sid}/hide"), &admin, json!({}))
        .await;
    assert_eq!(s, StatusCode::OK);
    let (s, v) = h
        .post(
            &format!("/admin/users/{}/waive-give-to-get", target.id),
            &admin,
            json!({"waived": true}),
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{v}");
    assert_eq!(v["give_to_get_waived"], true);
    // Waived target can now submit with zero attacks.
    let (s, _) = h.post("/startups", &target, json!({"name":"Target Co","url":"https://example.com","pitch":"a pitch long enough","roast_level":"mild"})).await;
    assert_eq!(s, StatusCode::CREATED);

    let (s, v) = h.get("/admin/audit-log", Some(&admin)).await;
    assert_eq!(s, StatusCode::OK);
    let actions: Vec<&str> = v["data"]
        .as_array()
        .unwrap()
        .iter()
        .map(|x| x["action"].as_str().unwrap())
        .collect();
    assert_eq!(actions, vec!["waive_give_to_get", "hide_startup"]);
    assert_eq!(v["data"][0]["admin_handle"], "audit_admin");
    // Non-admin cannot read the audit log.
    let (s, _) = h.get("/admin/audit-log", Some(&owner)).await;
    assert_eq!(s, StatusCode::FORBIDDEN);
}
