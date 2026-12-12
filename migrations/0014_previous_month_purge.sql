-- A short-lived grant inside one D1 transaction permits the explicit admin
-- previous-month cleanup while preserving protection for ordinary deletion.
CREATE TABLE IF NOT EXISTS import_purge_grants (
 store_id TEXT PRIMARY KEY,
 month TEXT NOT NULL,
 request_id TEXT NOT NULL
);
DROP TRIGGER IF EXISTS daily_import_protected;
CREATE TRIGGER daily_import_protected BEFORE DELETE ON imports
WHEN json_extract(OLD.data,'$.periodKind')='day'
AND NOT EXISTS (
 SELECT 1 FROM import_purge_grants g WHERE g.store_id=OLD.store_id
 AND g.month=substr(json_extract(OLD.data,'$.reference'),1,7)
)
AND NOT EXISTS (
 SELECT 1 FROM imports i WHERE i.store_id=OLD.store_id
 AND json_extract(i.data,'$.periodKind')='day'
 AND json_extract(i.data,'$.reference')=json_extract(OLD.data,'$.reference')
 AND (json_extract(i.data,'$.importedAt'),i.id) > (json_extract(OLD.data,'$.importedAt'),OLD.id)
)
BEGIN SELECT RAISE(ABORT,'daily_import_protected'); END;
