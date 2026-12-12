-- GitHub PAT is encrypted by the server before it reaches D1.
CREATE TABLE IF NOT EXISTS github_dispatch_token (
 store_id TEXT PRIMARY KEY,
 ciphertext TEXT NOT NULL,
 nonce TEXT NOT NULL,
 version INTEGER NOT NULL,
 updated_at TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 expires_at TEXT
);
CREATE TRIGGER IF NOT EXISTS github_dispatch_token_version
BEFORE UPDATE OF version ON github_dispatch_token WHEN NEW.version != OLD.version + 1
BEGIN SELECT RAISE(ABORT,'revision_conflict'); END;
