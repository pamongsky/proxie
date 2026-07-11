"""
Pydantic models for typing profiles and training exercises.
"""

from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime


class Keystroke(BaseModel):
    """Single keystroke event."""
    key: str
    timestamp: int  # Unix timestamp in milliseconds
    duration: int  # How long the key was pressed (ms)


class TrainingExerciseSubmit(BaseModel):
    """Data submitted after completing a training exercise."""
    exercise_number: int = Field(ge=1, le=10)
    exercise_text: str
    keystrokes: List[Keystroke]
    duration: int  # Total time taken (ms)
    accuracy: float = Field(ge=0.0, le=1.0)
    wpm: float = Field(gt=0)


class TrainingExercise(BaseModel):
    """Training exercise record."""
    id: str
    profile_id: str
    exercise_number: int
    exercise_text: str
    keystrokes: List[dict]
    wpm: float
    accuracy: float
    duration: int
    completed_at: datetime
    created_at: datetime


class TypingProfile(BaseModel):
    """Computed typing profile from training exercises."""
    id: str
    user_id: Optional[str] = None
    
    # Basic metrics
    wpm: float
    avg_keystroke_duration: int
    avg_pause_between_keys: int
    avg_pause_between_words: int
    
    # Error metrics
    typo_rate: float
    backspace_frequency: float
    correction_delay: int
    
    # Pattern variance
    variance: float
    burst_typing: bool
    
    # Training metadata
    training_completed: int
    total_keystrokes: int
    training_date: datetime
    
    is_active: bool
    created_at: datetime
    updated_at: datetime


class TypingProfileComputed(BaseModel):
    """Computed profile ready for auto-type engine."""
    wpm: float
    avg_keystroke_duration: int
    avg_pause_between_keys: int
    avg_pause_between_words: int
    typo_rate: float
    backspace_frequency: float
    correction_delay: int
    variance: float
    burst_typing: bool


class CreateProfileRequest(BaseModel):
    """Request to create a new typing profile from exercises."""
    exercises: List[TrainingExerciseSubmit]
    user_id: Optional[str] = None
