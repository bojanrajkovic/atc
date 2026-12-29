-- Records when ATC last accepted an event for a job. The staleness sweep
-- measures a job's age from this column. ADR-0013 explains why GitHub's
-- timestamps don't work for this.
--
-- During a rolling deploy, replicas on the previous version insert jobs
-- without this column, so it needs a default. Current code always sets the
-- value from `Clock::now()`.
ALTER TABLE jobs ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE jobs
   SET updated_at = GREATEST(created_at, started_at, completed_at);
