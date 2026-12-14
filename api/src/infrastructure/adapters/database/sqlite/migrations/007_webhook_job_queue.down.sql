-- 007_webhook_job_queue.down.sql
DROP INDEX IF EXISTS idx_webhook_jobs_status_created;
DROP TABLE IF EXISTS webhook_jobs;
