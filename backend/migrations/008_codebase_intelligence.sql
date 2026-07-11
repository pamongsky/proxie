-- Migration 008: Codebase Intelligence tables
-- Jalankan di Supabase SQL Editor

-- Index status per project
CREATE TABLE IF NOT EXISTS codebase_index (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  status VARCHAR(20) DEFAULT 'none', -- none | indexing | ready | error
  file_count INTEGER DEFAULT 0,
  chunk_count INTEGER DEFAULT 0,
  file_tree TEXT DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(project_id)
);

-- Code chunks dengan vector embedding
CREATE TABLE IF NOT EXISTS code_chunks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  content TEXT NOT NULL,
  start_line INTEGER DEFAULT 1,
  end_line INTEGER DEFAULT 1,
  embedding vector(512),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS code_chunks_project_idx ON code_chunks(project_id);
CREATE INDEX IF NOT EXISTS code_chunks_file_idx ON code_chunks(project_id, file_path);
CREATE INDEX IF NOT EXISTS code_chunks_embedding_idx ON code_chunks USING ivfflat (embedding vector_cosine_ops);

-- RPC function untuk semantic search code chunks
CREATE OR REPLACE FUNCTION match_code_chunks(
  query_embedding vector(512),
  search_project_id UUID,
  match_count INT DEFAULT 8
)
RETURNS TABLE (
  id UUID,
  file_path TEXT,
  content TEXT,
  start_line INTEGER,
  end_line INTEGER,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    cc.id,
    cc.file_path,
    cc.content,
    cc.start_line,
    cc.end_line,
    1 - (cc.embedding <=> query_embedding) AS similarity
  FROM code_chunks cc
  WHERE cc.project_id = search_project_id
  ORDER BY cc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
