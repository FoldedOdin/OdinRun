-- Add priority to existing remediation_rules
ALTER TABLE remediation_rules ADD COLUMN priority INTEGER NOT NULL DEFAULT 100;

-- Create Remediation History table
CREATE TABLE IF NOT EXISTS remediation_attempts (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    stage_name TEXT NOT NULL,
    rule_id TEXT NOT NULL,
    action_taken TEXT NOT NULL,
    action_details TEXT NOT NULL,
    attempt_number INTEGER NOT NULL,
    outcome TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_remediation_attempts_run_stage ON remediation_attempts(run_id, stage_name);
