-- SAMPLE DATA FOR LOCAL DEV ONLY. Fictional users/startups, example.com links.
-- Never run against production. Manual only:
--   docker compose --profile seed run --rm seed
-- or: psql "$DATABASE_URL" -f backend/seed/dev_seed.sql
-- Idempotent-ish: fixed UUIDs + ON CONFLICT DO NOTHING.

INSERT INTO users (id, provider, provider_user_id, handle, display_name, role, give_to_get_waived) VALUES
  ('11111111-1111-1111-1111-111111111111', 'github', 'sample-meera', 'meera_builds', 'Meera (SAMPLE)', 'user', true),
  ('22222222-2222-2222-2222-222222222222', 'github', 'sample-rohan', 'sensei_rohan', 'Rohan (SAMPLE)', 'user', false),
  ('33333333-3333-3333-3333-333333333333', 'google', 'sample-priya', 'priya_pm', 'Priya (SAMPLE)', 'user', false),
  ('44444444-4444-4444-4444-444444444444', 'google', 'sample-kenji', 'kenji_codes', 'Kenji (SAMPLE)', 'user', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO startups (id, challenger_id, name, url, pitch, roast_level, is_boss_of_day) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111',
   'PromptPantry (SAMPLE)', 'https://example.com/promptpantry',
   'AI meal plans from whatever is left in your fridge.', 'extra_spicy', true),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333',
   'QueueSkip (SAMPLE)', 'https://example.com/queueskip',
   'Skip the coffee queue with pre-orders that actually sync.', 'medium', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO attacks (id, startup_id, sensei_id, burn, real_problem, power_up) VALUES
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '22222222-2222-2222-2222-222222222222',
   'Your AI invented truffle oil in a hostel fridge. Bold.',
   'Hallucinated ingredients kill trust on the first plan.',
   'Constrain generation to the scanned inventory and show a confidence flag.'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '33333333-3333-3333-3333-333333333333',
   'Onboarding asks 14 questions before one meal plan.',
   'Time-to-value is minutes; hungry users bounce.',
   'Ship a plan from 3 taps, ask the rest later.')
ON CONFLICT (id) DO NOTHING;

-- 3 useful votes on the first attack => HP 100 - 5 = 95 (derived).
INSERT INTO votes (user_id, attack_id, kind) VALUES
  ('11111111-1111-1111-1111-111111111111', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'useful'),
  ('33333333-3333-3333-3333-333333333333', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'useful'),
  ('44444444-4444-4444-4444-444444444444', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'useful'),
  ('44444444-4444-4444-4444-444444444444', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'funny')
ON CONFLICT DO NOTHING;
