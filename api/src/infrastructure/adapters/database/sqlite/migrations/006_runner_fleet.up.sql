-- 006_runner_fleet.up.sql
ALTER TABLE runner_registrations ADD COLUMN name TEXT;
ALTER TABLE runner_registrations ADD COLUMN architecture TEXT;
ALTER TABLE runner_registrations ADD COLUMN labels_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE runner_registrations ADD COLUMN capabilities_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE runner_registrations ADD COLUMN drained_at TEXT;
ALTER TABLE runner_registrations ADD COLUMN started_at TEXT;
ALTER TABLE runner_registrations ADD COLUMN metadata_json TEXT NOT NULL DEFAULT '{}';

ALTER TABLE runs ADD COLUMN assigned_at TEXT;
ALTER TABLE runs ADD COLUMN claim_token TEXT;
