-- Migration 010: Add description_summary to interview_sessions
-- AI-generated summary of job_description for better context

ALTER TABLE interview_sessions
ADD COLUMN IF NOT EXISTS description_summary TEXT DEFAULT '';

-- Index for faster search
CREATE INDEX IF NOT EXISTS idx_interview_sessions_description_summary 
ON interview_sessions USING gin(to_tsvector('english', description_summary));

COMMENT ON COLUMN interview_sessions.description_summary IS 
'AI-generated summary of job_description: key requirements, tech stack, platform rules, focus areas';
