-- Migration: Typing Profiles for Auto-Type Feature
-- Created: 2026-07-10

-- Table: typing_profiles
-- Stores personal typing patterns from training exercises
CREATE TABLE IF NOT EXISTS typing_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,  -- Optional: link to user if auth is implemented later
    
    -- Basic metrics
    wpm DECIMAL(6,2) NOT NULL,  -- Words per minute
    avg_keystroke_duration INTEGER NOT NULL,  -- Average time per keystroke (ms)
    avg_pause_between_keys INTEGER NOT NULL,  -- Average pause between keys (ms)
    avg_pause_between_words INTEGER NOT NULL,  -- Average pause between words (ms)
    
    -- Error metrics
    typo_rate DECIMAL(5,4) NOT NULL DEFAULT 0.0,  -- Percentage of typos (0.0 to 1.0)
    backspace_frequency DECIMAL(5,4) NOT NULL DEFAULT 0.0,  -- How often user corrects
    correction_delay INTEGER NOT NULL DEFAULT 200,  -- Average delay before correction (ms)
    
    -- Pattern variance
    variance DECIMAL(5,4) NOT NULL DEFAULT 0.15,  -- Natural variance in timing (0.0 to 1.0)
    burst_typing BOOLEAN DEFAULT FALSE,  -- Tends to type in bursts vs steady
    
    -- Training metadata
    training_completed INTEGER NOT NULL DEFAULT 0,  -- Number of exercises completed (0-10)
    total_keystrokes INTEGER NOT NULL DEFAULT 0,  -- Total keystrokes recorded during training
    training_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Profile status
    is_active BOOLEAN DEFAULT TRUE,  -- Current active profile
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for quick lookups
CREATE INDEX IF NOT EXISTS idx_typing_profiles_user_id ON typing_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_typing_profiles_active ON typing_profiles(is_active) WHERE is_active = TRUE;

-- Table: training_exercises
-- Stores raw data from each training exercise
CREATE TABLE IF NOT EXISTS training_exercises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID REFERENCES typing_profiles(id) ON DELETE CASCADE,
    
    exercise_number INTEGER NOT NULL,  -- 1-10
    exercise_text TEXT NOT NULL,  -- The text user was asked to type
    
    -- Raw keystroke data (JSON array)
    keystrokes JSONB NOT NULL,  -- [{key, timestamp, duration}, ...]
    
    -- Computed metrics for this exercise
    wpm DECIMAL(6,2) NOT NULL,
    accuracy DECIMAL(5,4) NOT NULL,  -- 0.0 to 1.0
    duration INTEGER NOT NULL,  -- Total time taken (ms)
    
    completed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for exercise lookups
CREATE INDEX IF NOT EXISTS idx_training_exercises_profile ON training_exercises(profile_id);
CREATE INDEX IF NOT EXISTS idx_training_exercises_number ON training_exercises(exercise_number);

-- Function: Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_typing_profile_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger: Auto-update updated_at
DROP TRIGGER IF EXISTS typing_profiles_updated_at ON typing_profiles;
CREATE TRIGGER typing_profiles_updated_at
    BEFORE UPDATE ON typing_profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_typing_profile_updated_at();

-- Comments
COMMENT ON TABLE typing_profiles IS 'Personal typing patterns for realistic auto-type simulation';
COMMENT ON TABLE training_exercises IS 'Raw data from 10 training exercises';
COMMENT ON COLUMN typing_profiles.wpm IS 'Words per minute (average from training)';
COMMENT ON COLUMN typing_profiles.typo_rate IS 'Percentage of typos (0.0 = perfect, 0.05 = 5% typos)';
COMMENT ON COLUMN typing_profiles.variance IS 'Natural timing variance (0.15 = 15% variation)';
