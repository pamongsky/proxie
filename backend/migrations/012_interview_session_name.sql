-- Add session_name and custom_platform columns to interview_sessions table

ALTER TABLE interview_sessions 
ADD COLUMN IF NOT EXISTS session_name TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS custom_platform TEXT DEFAULT '';

-- Add helpful comment
COMMENT ON COLUMN interview_sessions.session_name IS 'User-defined name for the interview session (e.g., "Full Stack Engineer Interview")';
COMMENT ON COLUMN interview_sessions.custom_platform IS 'Custom platform name when platform="custom" (e.g., "Toptal", "Upwork")';
