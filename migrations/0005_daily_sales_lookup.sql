-- One latest snapshot lookup per date, without scanning all report rows.
CREATE INDEX IF NOT EXISTS imports_daily_reference ON imports(
 store_id,json_extract(data,'$.periodKind'),json_extract(data,'$.reference'),json_extract(data,'$.importedAt') DESC
);
