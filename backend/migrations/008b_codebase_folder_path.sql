-- Migration 008b: Tambah folder_path ke codebase_index
-- Jalankan di Supabase SQL Editor

ALTER TABLE codebase_index
ADD COLUMN IF NOT EXISTS folder_path TEXT DEFAULT '';
