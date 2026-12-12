-- Remove the old configurable source for period imports. Sales records are
-- handled by the separate, explicit November cleanup.
DROP TABLE IF EXISTS powerbi_period_source;
