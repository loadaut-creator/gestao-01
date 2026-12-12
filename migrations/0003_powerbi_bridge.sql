-- Integration metadata only. Existing sales/auth tables remain unchanged.
CREATE TABLE IF NOT EXISTS powerbi_sync (
  store_id TEXT NOT NULL,
  source TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  request_id TEXT NOT NULL,
  import_id TEXT NOT NULL,
  PRIMARY KEY(store_id, source),
  FOREIGN KEY(store_id, import_id) REFERENCES imports(store_id, id) ON DELETE CASCADE
);
-- Concurrent or delayed requests cannot roll the current snapshot backwards.
CREATE TRIGGER IF NOT EXISTS powerbi_stale_sync
BEFORE UPDATE ON powerbi_sync
WHEN NEW.captured_at <= OLD.captured_at
BEGIN SELECT RAISE(ABORT, 'powerbi_stale_sync'); END;
