-- Self-registration and password reset by email code (lib/auth/otp.ts).
--
-- Tenancy itself needs no table: the registry is the `tenants` row of `documents`, each business's data
-- is the row `db:<tenantId>`, and the data from before tenancy (row `db`, all existing users) is tenant #1.
-- The app creates the `tenants` row from the `db` row on the first request after deploy (lib/tenant.ts).

-- One pending code per email and purpose. Only an HMAC of the code is stored (keyed with AUTH_SECRET),
-- and the email only as an HMAC too. Times are Unix milliseconds.
CREATE TABLE IF NOT EXISTS auth_codes (
  email_hash TEXT NOT NULL,
  purpose TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL,
  consumed_at INTEGER,
  PRIMARY KEY (email_hash, purpose)
);

-- Sliding-window rate limits: one row per event (code sent, code tried) per bucket (email or IP, hashed).
CREATE TABLE IF NOT EXISTS auth_rate_events (
  bucket TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_rate_events_bucket_at ON auth_rate_events (bucket, at);
CREATE INDEX IF NOT EXISTS auth_rate_events_at ON auth_rate_events (at);
