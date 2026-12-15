CREATE TABLE invoicehub_demo.invitations (
  hash text PRIMARY KEY,
  plan text NOT NULL CHECK (plan IN ('Starter','Growth','Scale')),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '90 days',
  redeemed_at timestamptz
);
CREATE TABLE invoicehub_demo.access_keys (
  user_id text PRIMARY KEY REFERENCES invoicehub_demo.users(_id),
  hash text NOT NULL UNIQUE,
  attempts integer NOT NULL DEFAULT 0,
  window_end timestamptz NOT NULL DEFAULT now(),
  revoked_before bigint NOT NULL DEFAULT 0
);
ALTER TABLE invoicehub_demo.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoicehub_demo.access_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON SCHEMA invoicehub_demo FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA invoicehub_demo FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA invoicehub_demo FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE (redeemed_at) ON invoicehub_demo.invitations TO invoicehub_demo_api;
GRANT SELECT, INSERT, UPDATE ON invoicehub_demo.access_keys TO invoicehub_demo_api;
CREATE POLICY invite_api ON invoicehub_demo.invitations FOR ALL TO invoicehub_demo_api USING (true) WITH CHECK (true);
CREATE POLICY recovery_api ON invoicehub_demo.access_keys FOR ALL TO invoicehub_demo_api USING (true) WITH CHECK (true);
REVOKE ALL ON invoicehub_demo.otpverifications FROM invoicehub_demo_api;
REVOKE UPDATE ON invoicehub_demo.planpayments FROM invoicehub_demo_api;
