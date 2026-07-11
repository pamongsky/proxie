-- Migration 009: Interview Sessions
-- Jalankan di Supabase SQL Editor

CREATE TABLE IF NOT EXISTS interview_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  platform VARCHAR(50) DEFAULT 'custom',  -- micro1 | alignerr | custom
  job_description TEXT DEFAULT '',
  interview_mode VARCHAR(20) DEFAULT 'technical',  -- technical | culture
  status VARCHAR(20) DEFAULT 'pending',  -- pending | active | completed | accepted | rejected | withdrawn
  session_data JSONB DEFAULT '[]'::jsonb,  -- array of {question, answer_id, answer_en, answer_id_lang, timestamp}
  notes TEXT DEFAULT '',
  converted_to_project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);
