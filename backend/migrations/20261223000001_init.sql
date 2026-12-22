-- RoastArena initial schema (Step 3). Tables per docs/PRD.md + docs/API_CONTRACT.md.
-- HP is DERIVED at read time (100 - 5 per non-hidden attack with >= 3 useful
-- votes, floor 0), never stored, so it cannot disagree with the votes table.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider            TEXT NOT NULL CHECK (provider IN ('google', 'github')),
    provider_user_id    TEXT NOT NULL,
    handle              TEXT NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9_]{3,30}$'),
    display_name        TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 80),
    avatar_url          TEXT,
    email               TEXT,
    role                TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    give_to_get_waived  BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_user_id)
);

-- DB-backed sessions: cookie carries a random token; only its HMAC hash is stored.
CREATE TABLE sessions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  TEXT NOT NULL UNIQUE,
    csrf_hash   TEXT NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE startups (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challenger_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
    url             TEXT NOT NULL CHECK (char_length(url) <= 2048),
    pitch           TEXT NOT NULL CHECK (char_length(pitch) BETWEEN 10 AND 140),
    screenshot_url  TEXT CHECK (screenshot_url IS NULL OR char_length(screenshot_url) <= 2048),
    roast_level     TEXT NOT NULL CHECK (roast_level IN ('mild', 'medium', 'extra_spicy')),
    is_boss_of_day  BOOLEAN NOT NULL DEFAULT FALSE,
    hidden          BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- At most one Boss of the Day, enforced by the database.
CREATE UNIQUE INDEX idx_startups_single_boss ON startups(is_boss_of_day) WHERE is_boss_of_day;
CREATE INDEX idx_startups_created ON startups(created_at DESC, id DESC) WHERE NOT hidden;
CREATE INDEX idx_startups_challenger ON startups(challenger_id);

CREATE TABLE attacks (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    startup_id  UUID NOT NULL REFERENCES startups(id) ON DELETE CASCADE,
    sensei_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    burn        TEXT NOT NULL CHECK (char_length(burn) BETWEEN 10 AND 280),
    real_problem TEXT NOT NULL CHECK (char_length(real_problem) BETWEEN 10 AND 500),
    power_up    TEXT NOT NULL CHECK (char_length(power_up) BETWEEN 10 AND 500),
    hidden      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_attacks_startup ON attacks(startup_id) WHERE NOT hidden;
CREATE INDEX idx_attacks_sensei ON attacks(sensei_id);

CREATE TABLE votes (
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attack_id   UUID NOT NULL REFERENCES attacks(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('funny', 'useful')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, attack_id, kind)
);
CREATE INDEX idx_votes_attack_kind ON votes(attack_id, kind);

CREATE TABLE updates (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    startup_id  UUID NOT NULL REFERENCES startups(id) ON DELETE CASCADE,
    author_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
    body        TEXT NOT NULL CHECK (char_length(body) BETWEEN 10 AND 1000),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_updates_startup ON updates(startup_id, created_at DESC);

CREATE TABLE reports (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('startup', 'attack')),
    target_id   UUID NOT NULL,
    reason      TEXT NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 500),
    status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- One open report per user per target (contract: duplicate -> 409).
CREATE UNIQUE INDEX idx_reports_one_open ON reports(reporter_id, target_type, target_id) WHERE status = 'open';
CREATE INDEX idx_reports_status ON reports(status, created_at DESC);
