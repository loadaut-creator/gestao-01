-- Only authenticated ciphertext is stored here. Encryption key is a server secret.
CREATE TABLE IF NOT EXISTS powerbi_credentials (
 store_id TEXT PRIMARY KEY, ciphertext TEXT NOT NULL, nonce TEXT NOT NULL,
 version INTEGER NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL,
 attempt_id TEXT, last_attempt_at TEXT, last_result TEXT
);
CREATE TRIGGER IF NOT EXISTS powerbi_credentials_version
BEFORE UPDATE OF version ON powerbi_credentials WHEN NEW.version != OLD.version + 1
BEGIN SELECT RAISE(ABORT,'revision_conflict'); END;
