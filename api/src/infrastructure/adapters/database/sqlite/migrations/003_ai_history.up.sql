CREATE TABLE IF NOT EXISTS ai_history (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    stage_name TEXT NOT NULL,
    failure_context TEXT NOT NULL,
    diagnosis TEXT NOT NULL,
    recovery_decision TEXT NOT NULL,
    is_executed INTEGER NOT NULL DEFAULT 0,
    is_successful INTEGER,
    failure_fingerprint TEXT,
    provider TEXT,
    model TEXT,
    temperature REAL,
    prompt_version TEXT,
    latency_ms INTEGER,
    token_count INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX idx_ai_history_run_stage ON ai_history(run_id, stage_name);
CREATE INDEX idx_ai_history_fingerprint ON ai_history(failure_fingerprint);
