-- Migration 006: Tambah personal context + work style ke tabel brain
-- Jalankan di Supabase SQL Editor

ALTER TABLE brain
ADD COLUMN IF NOT EXISTS personal_context TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS work_style TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS availability TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS sensitive_fields JSONB DEFAULT '[]'::jsonb;

-- sensitive_fields format: [{"field": "status kuliah", "description": "Masih semester 9, terlambat 1 tahun"}]
