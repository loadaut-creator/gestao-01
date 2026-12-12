-- Keep the latest daily snapshot per store/date, using the same ordering as the API.
-- Allow only a pointer repair at unchanged capture time; normal stale uploads still fail.
DROP TRIGGER IF EXISTS powerbi_stale_sync;
CREATE TRIGGER powerbi_stale_sync BEFORE UPDATE ON powerbi_sync
WHEN NEW.captured_at <= OLD.captured_at AND NOT (
 NEW.captured_at = OLD.captured_at AND NEW.received_at = OLD.received_at
 AND NEW.request_id = OLD.request_id AND NEW.store_id = OLD.store_id
 AND NEW.source = OLD.source AND NEW.import_id != OLD.import_id
)
BEGIN SELECT RAISE(ABORT, 'powerbi_stale_sync'); END;

-- Repoint receipts before cascading away obsolete imports. Keep capture metadata intact.
UPDATE powerbi_sync AS s SET import_id = (
 SELECT i.id FROM imports i JOIN imports old ON old.store_id=s.store_id AND old.id=s.import_id
 WHERE i.store_id=s.store_id AND json_extract(i.data,'$.periodKind')='day'
 AND json_extract(old.data,'$.periodKind')='day'
 AND json_extract(i.data,'$.reference')=json_extract(old.data,'$.reference')
 ORDER BY json_extract(i.data,'$.importedAt') DESC,i.id DESC LIMIT 1
)
WHERE EXISTS (
 SELECT 1 FROM imports old JOIN imports newer ON newer.store_id=old.store_id
 WHERE old.store_id=s.store_id AND old.id=s.import_id
 AND json_extract(old.data,'$.periodKind')='day' AND json_extract(newer.data,'$.periodKind')='day'
 AND json_extract(newer.data,'$.reference')=json_extract(old.data,'$.reference')
 AND (json_extract(newer.data,'$.importedAt'),newer.id) > (json_extract(old.data,'$.importedAt'),old.id)
);

DELETE FROM imports AS old WHERE json_extract(old.data,'$.periodKind')='day'
AND EXISTS (SELECT 1 FROM imports newer WHERE newer.store_id=old.store_id
 AND json_extract(newer.data,'$.periodKind')='day'
 AND json_extract(newer.data,'$.reference')=json_extract(old.data,'$.reference')
 AND (json_extract(newer.data,'$.importedAt'),newer.id) > (json_extract(old.data,'$.importedAt'),old.id));

CREATE TRIGGER IF NOT EXISTS daily_import_stale BEFORE INSERT ON imports
WHEN json_extract(NEW.data,'$.periodKind')='day' AND EXISTS (
 SELECT 1 FROM imports i WHERE i.store_id=NEW.store_id AND json_extract(i.data,'$.periodKind')='day'
 AND json_extract(i.data,'$.reference')=json_extract(NEW.data,'$.reference')
 AND (json_extract(i.data,'$.importedAt'),i.id) > (json_extract(NEW.data,'$.importedAt'),NEW.id)
)
BEGIN SELECT RAISE(ABORT,'daily_import_stale'); END;

CREATE TRIGGER IF NOT EXISTS daily_import_replace AFTER INSERT ON imports
WHEN json_extract(NEW.data,'$.periodKind')='day'
BEGIN
 UPDATE powerbi_sync SET import_id=NEW.id WHERE store_id=NEW.store_id AND import_id IN (
  SELECT id FROM imports WHERE store_id=NEW.store_id AND id!=NEW.id
  AND json_extract(data,'$.periodKind')='day' AND json_extract(data,'$.reference')=json_extract(NEW.data,'$.reference')
 );
 DELETE FROM imports WHERE store_id=NEW.store_id AND id!=NEW.id
 AND json_extract(data,'$.periodKind')='day' AND json_extract(data,'$.reference')=json_extract(NEW.data,'$.reference');
END;

CREATE TRIGGER IF NOT EXISTS daily_import_protected BEFORE DELETE ON imports
WHEN json_extract(OLD.data,'$.periodKind')='day' AND NOT EXISTS (
 SELECT 1 FROM imports i WHERE i.store_id=OLD.store_id AND json_extract(i.data,'$.periodKind')='day'
 AND json_extract(i.data,'$.reference')=json_extract(OLD.data,'$.reference')
 AND (json_extract(i.data,'$.importedAt'),i.id) > (json_extract(OLD.data,'$.importedAt'),OLD.id)
)
BEGIN SELECT RAISE(ABORT,'daily_import_protected'); END;
