#!/usr/bin/env python3
"""RoastArena end-to-end founder + roaster flow (Step 5).

Runs against a RUNNING backend + its Postgres database:

    DATABASE_URL=postgres://postgres@localhost:5432/roastarena_test \\
    SESSION_SECRET=<same secret the backend runs with> \\
    API_BASE=http://localhost:8080 \\
    python3 scripts/e2e_flow.py

WARNING: the database must be disposable — this script truncates all
app tables first. It needs the `psql` client on PATH.

Sessions are DB fixtures (inserted rows with known tokens) because real
OAuth needs Google/GitHub credentials that do not exist yet. Everything
else goes through the real HTTP API exactly as the frontend calls it.
This is API-level E2E; browser/UI E2E is NOT covered here (no browser
in the build VM — see docs/STEP5_REVIEW.md).
"""

import hashlib
import hmac
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
import uuid

API_BASE = os.environ.get("API_BASE", "http://localhost:8080").rstrip("/")
DATABASE_URL = os.environ.get("DATABASE_URL", "")
SESSION_SECRET = os.environ.get("SESSION_SECRET", "")

checks = 0
failures = []


def check(label, condition, detail=""):
    global checks
    checks += 1
    if condition:
        print(f"  ok {checks:2d}. {label}")
    else:
        failures.append(label)
        print(f"  FAIL {checks:2d}. {label} {detail}")


def psql(sql):
    out = subprocess.run(
        ["psql", DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-q", "-tA", "-c", sql],
        capture_output=True,
        text=True,
    )
    if out.returncode != 0:
        raise SystemExit(f"psql failed: {out.stderr.strip()}")
    return out.stdout.strip()


def hash_token(token):
    return hmac.new(SESSION_SECRET.encode(), token.encode(), hashlib.sha256).hexdigest()


def make_actor(handle, role="user", waived=False):
    user_id = psql(
        "INSERT INTO users (provider, provider_user_id, handle, display_name, role, give_to_get_waived) "
        f"VALUES ('github', 'e2e-{handle}', '{handle}', '{handle}', '{role}', {str(waived).lower()}) "
        "RETURNING id;"
    )
    token = f"e2e-token-{handle}-{uuid.uuid4()}"
    token_hash = hash_token(token)
    csrf = hash_token(f"csrf:{token_hash}")
    psql(
        "INSERT INTO sessions (user_id, token_hash, csrf_hash, expires_at) "
        f"VALUES ('{user_id}', '{token_hash}', '{hash_token(csrf)}', now() + interval '1 day');"
    )
    return {"id": user_id, "handle": handle, "token": token, "csrf": csrf}


def call(method, path, actor=None, body=None, csrf=True):
    req = urllib.request.Request(f"{API_BASE}{path}", method=method)
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        req.add_header("Content-Type", "application/json")
    if actor:
        req.add_header("Cookie", f"roast_session={actor['token']}")
        if method != "GET" and csrf:
            req.add_header("x-csrf-token", actor["csrf"])
    try:
        with urllib.request.urlopen(req, data=data, timeout=15) as resp:
            raw = resp.read()
            return resp.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw) if raw else None
        except json.JSONDecodeError:
            return e.code, None


STARTUP = {
    "url": "https://example.com",
    "pitch": "A pitch that is long enough to pass validation.",
    "screenshot_url": None,
    "roast_level": "medium",
}
ATTACK = {
    "burn": "Your landing page says nothing at all, honestly.",
    "real_problem": "No clear user, no clear pain, no price anywhere.",
    "power_up": "Pick one user and rewrite the hero just for them.",
}


def main():
    if not DATABASE_URL or not SESSION_SECRET:
        raise SystemExit("Set DATABASE_URL and SESSION_SECRET (same secret as the backend).")

    print("== RoastArena E2E: founder + roaster flow (API level, session fixtures) ==")
    psql(
        "TRUNCATE admin_audit_log, reports, votes, updates, attacks, startups, sessions, users "
        "RESTART IDENTITY CASCADE;"
    )

    host = make_actor("e2e_host", waived=True)
    founder = make_actor("e2e_founder")
    sensei = make_actor("e2e_sensei")
    admin = make_actor("e2e_admin", role="admin")
    voters = [make_actor(f"e2e_voter_{i}") for i in range(3)]

    status, health = call("GET", "/health")
    check("backend health ok", status == 200 and health.get("status") == "ok", f"got {status}")

    # Host seeds two startups for people to attack.
    host_startups = []
    for name in ["Host Alpha", "Host Beta"]:
        status, body = call("POST", "/startups", host, {**STARTUP, "name": name})
        check(f"host submits {name}", status == 201, f"got {status} {body}")
        host_startups.append(body["id"])

    # Founder is locked by give-to-get before attacking.
    status, body = call("POST", "/startups", founder, {**STARTUP, "name": "Founder Co"})
    check(
        "founder locked by give-to-get at 0 attacks",
        status == 403 and body["error"]["code"] == "give_to_get_required",
        f"got {status} {body}",
    )

    # Founder attacks two startups -> unlock.
    for sid in host_startups:
        status, _ = call("POST", f"/startups/{sid}/attacks", founder, ATTACK)
        check("founder posts an attack", status == 201, f"got {status}")

    status, founder_startup = call("POST", "/startups", founder, {**STARTUP, "name": "Founder Co"})
    check(
        "founder submits after 2 attacks (HP 100)",
        status == 201 and founder_startup["hp"] == 100,
        f"got {status} {founder_startup}",
    )
    fsid = founder_startup["id"]

    # Sensei attacks the founder's startup.
    status, attack = call("POST", f"/startups/{fsid}/attacks", sensei, ATTACK)
    check("sensei attacks founder startup", status == 201, f"got {status}")
    aid = attack["id"]

    # Feed + detail show it.
    status, feed = call("GET", "/startups?tab=new")
    check(
        "founder startup appears in arena feed",
        status == 200 and any(s["id"] == fsid for s in feed["data"]),
    )
    status, detail = call("GET", f"/startups/{fsid}")
    check(
        "startup detail shows 1 attack at 100 HP",
        status == 200 and detail["startup"]["hp"] == 100 and len(detail["attacks"]) == 1,
    )

    # Three Useful votes drain 5 HP.
    hp = None
    for voter in voters:
        status, vote = call("POST", f"/attacks/{aid}/vote", voter, {"kind": "useful", "active": True})
        hp = vote["startup_hp"] if status == 200 else None
    check("3rd Useful vote drops HP to 95", hp == 95, f"hp={hp}")

    # Founder posts a comeback arc.
    status, update = call(
        "POST",
        f"/startups/{fsid}/updates",
        founder,
        {"title": "Rewrote the hero", "body": "One user, one pain, one price — above the fold now."},
    )
    check("founder posts comeback update", status == 201, f"got {status} {update}")
    status, detail = call("GET", f"/startups/{fsid}")
    check(
        "comeback update visible on detail",
        status == 200 and len(detail["updates"]) == 1,
    )

    # Report -> admin hides the attack -> HP restored, attack gone.
    status, report = call(
        "POST",
        "/reports",
        voters[0],
        {"target_type": "attack", "target_id": aid, "reason": "Too personal, not product-focused"},
    )
    check("voter reports the attack", status == 201, f"got {status} {report}")
    status, queue = call("GET", "/admin/reports?status=open", admin)
    check(
        "report lands in admin queue",
        status == 200 and any(r["id"] == report["id"] for r in queue["data"]),
    )
    status, _ = call("POST", f"/admin/attacks/{aid}/hide", admin, {})
    check("admin hides reported attack", status == 200, f"got {status}")
    status, detail = call("GET", f"/startups/{fsid}")
    check(
        "hidden attack excluded and HP recomputed to 100",
        status == 200 and len(detail["attacks"]) == 0 and detail["startup"]["hp"] == 100,
        f"got {detail}",
    )
    status, audit = call("GET", "/admin/audit-log", admin)
    check(
        "hide action is audit-logged",
        status == 200 and any(a["action"] == "hide_attack" for a in audit["data"]),
    )

    # Sensei profile reflects visible activity.
    status, profile = call("GET", f"/users/{sensei['handle']}")
    check(
        "sensei profile stats consistent after hide (0 visible attacks)",
        status == 200 and profile["stats"]["attacks_given"] == 0,
        f"got {profile}",
    )

    print(f"\n{checks - len(failures)}/{checks} E2E checks passed")
    if failures:
        print("FAILED:", "; ".join(failures))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
