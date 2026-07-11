-- Migration 010: AI Usage Logs + Budget Settings
-- Jalankan di Supabase SQL Editor

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  feature VARCHAR(50) NOT NULL,
  model VARCHAR(50) NOT NULL,
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  cached_tokens INTEGER DEFAULT 0,
  cost_usd DECIMAL(10,6) DEFAULT 0,
  is_failed BOOLEAN DEFAULT false,
  session_id VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS ai_usage_logs_created_idx ON ai_usage_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS ai_usage_logs_feature_idx ON ai_usage_logs(feature);

CREATE TABLE IF NOT EXISTS ai_budget_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  daily_limit_usd DECIMAL(8,2) DEFAULT 5.00,
  monthly_limit_usd DECIMAL(8,2) DEFAULT 50.00,
  alert_threshold_percent INTEGER DEFAULT 80,
  hard_limit_action VARCHAR(20) DEFAULT 'alert',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default budget settings
INSERT INTO ai_budget_settings (daily_limit_usd, monthly_limit_usd, alert_threshold_percent, hard_limit_action)
VALUES (5.00, 50.00, 80, 'alert')
ON CONFLICT DO NOTHING;
