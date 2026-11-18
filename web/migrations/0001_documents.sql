-- Drack Omni on Cloudflare D1: each data set (the ERP database, the user accounts) is one row
-- holding the whole JSON document, gzip-compressed. See lib/store/ and docs/deploy-cloudflare.md.
CREATE TABLE IF NOT EXISTS documents (
  key TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  data BLOB NOT NULL,
  updated_at TEXT NOT NULL
);

-- Optimistic concurrency: a writer must bump the version it loaded by exactly one. A stale writer
-- (someone else saved in between) aborts its whole batch, so a request never half-applies.
CREATE TRIGGER IF NOT EXISTS documents_version_check
BEFORE UPDATE ON documents
WHEN NEW.version <> OLD.version + 1
BEGIN
  SELECT RAISE(ABORT, 'version_conflict');
END;
