-- Migration 011: Add description_summary to projects
-- AI-generated summary of project description for better call context

ALTER TABLE projects
ADD COLUMN IF NOT EXISTS description_summary TEXT DEFAULT '';

-- Index for faster search
CREATE INDEX IF NOT EXISTS idx_projects_description_summary 
ON projects USING gin(to_tsvector('english', description_summary));

COMMENT ON COLUMN projects.description_summary IS 
'AI-generated summary of project description: key objectives, tech stack, deliverables, client expectations';
