-- 006_runner_fleet.down.sql
ALTER TABLE runner_registrations DROP COLUMN name;
ALTER TABLE runner_registrations DROP COLUMN architecture;
ALTER TABLE runner_registrations DROP COLUMN labels_json;
ALTER TABLE runner_registrations DROP COLUMN capabilities_json;
ALTER TABLE runner_registrations DROP COLUMN drained_at;
ALTER TABLE runner_registrations DROP COLUMN started_at;
ALTER TABLE runner_registrations DROP COLUMN metadata_json;

ALTER TABLE runs DROP COLUMN assigned_at;
ALTER TABLE runs DROP COLUMN claim_token;
