-- Step 4: admin audit log (contract: "Admin actions are audit-logged").
-- One row per admin mutation: who did what to which target, when.
-- details is small JSON context (e.g. {"waived": true}); never secrets.

CREATE TABLE admin_audit_log (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action      TEXT NOT NULL CHECK (char_length(action) BETWEEN 1 AND 60),
    target_type TEXT NOT NULL CHECK (target_type IN ('startup', 'attack', 'report', 'user')),
    target_id   UUID NOT NULL,
    details     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_admin_audit_created ON admin_audit_log(created_at DESC, id DESC);
CREATE INDEX idx_admin_audit_admin ON admin_audit_log(admin_id, created_at DESC);
