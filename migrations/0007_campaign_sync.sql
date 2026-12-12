-- Campaign requests are separate from daily sales and contain no credentials.
CREATE TABLE IF NOT EXISTS campaign_sync_jobs (
 store_id TEXT NOT NULL, id TEXT NOT NULL, campaign_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','running','success','failed')),
 source TEXT NOT NULL CHECK(json_valid(source)), requested_at TEXT NOT NULL,
 finished_at TEXT, code TEXT, fingerprint TEXT,
 PRIMARY KEY(store_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS campaign_sync_active
 ON campaign_sync_jobs(store_id,campaign_id) WHERE status IN ('pending','running');
CREATE UNIQUE INDEX IF NOT EXISTS campaign_sync_one_worker
 ON campaign_sync_jobs(store_id) WHERE status IN ('pending','running');
CREATE INDEX IF NOT EXISTS campaign_sync_latest ON campaign_sync_jobs(store_id,requested_at DESC);
CREATE TRIGGER IF NOT EXISTS campaign_sync_success_guard BEFORE UPDATE ON campaign_sync_jobs
WHEN NEW.status='success' AND (OLD.status!='running' OR
 EXISTS(SELECT 1 FROM powerbi_control WHERE store_id=NEW.store_id AND paused=1))
BEGIN SELECT RAISE(ABORT,'campaign_sync_not_running_or_paused'); END;
