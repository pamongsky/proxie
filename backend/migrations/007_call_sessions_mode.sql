-- Migration 007: Tambah call_mode ke tabel call_sessions
-- Jalankan di Supabase SQL Editor

ALTER TABLE call_sessions
ADD COLUMN IF NOT EXISTS call_mode VARCHAR(20) DEFAULT 'technical';
