"""
Typing profile API router.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from db.supabase import supabase
from models.typing_profile import (
    TrainingExerciseSubmit,
    CreateProfileRequest,
    TypingProfile,
    TypingProfileComputed,
)
from services.typing_analysis import (
    compute_typing_profile,
    validate_exercise_data,
)
from utils.logger import logger


router = APIRouter(prefix="/typing", tags=["typing"])


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# Training Exercises
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

TRAINING_TEXTS = [
    "I have extensive experience building scalable web applications using React and Node.js with TypeScript.",
    "In my previous role, I led a team of five engineers to deliver a microservices architecture that handled 10 million requests per day.",
    "I am proficient in Python, JavaScript, Go, and Rust. I have worked with Django, FastAPI, Express, and Gin frameworks.",
    "My approach to debugging is systematic. I start by reproducing the issue, then use logging and profiling tools to identify the root cause.",
    "I believe in writing clean, maintainable code with comprehensive test coverage. I follow SOLID principles and design patterns.",
    "During my time at my last company, I optimized database queries that reduced response time from 3 seconds to 200 milliseconds.",
    "I have experience with Docker, Kubernetes, AWS, and Terraform. I can set up CI/CD pipelines using GitHub Actions and Jenkins.",
    "When I encounter a new technology, I read the official documentation, build a small project, and then apply it to production use cases.",
    "I work well in remote teams. I communicate proactively through Slack, participate in daily standups, and document my decisions clearly.",
    "My most significant achievement was building a real-time analytics dashboard that processed 5 million events per second using Apache Kafka."
]


@router.get("/training-exercises", response_model=List[dict])
async def get_training_exercises():
    """
    Get all 10 training exercise texts.
    """
    return [
        {"number": i + 1, "text": text}
        for i, text in enumerate(TRAINING_TEXTS)
    ]


@router.post("/submit-exercise", response_model=dict)
async def submit_training_exercise(body: TrainingExerciseSubmit):
    """
    Submit a single training exercise.
    Validates and temporarily stores (or returns analysis for preview).
    """
    try:
        # Validate
        validate_exercise_data(body)
        
        return {
            "success": True,
            "exercise_number": body.exercise_number,
            "wpm": body.wpm,
            "accuracy": body.accuracy,
            "duration": body.duration,
            "keystrokes_count": len(body.keystrokes),
        }
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Submit exercise error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# Typing Profile
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

@router.post("/create-profile", response_model=dict)
async def create_typing_profile(body: CreateProfileRequest):
    """
    Create a typing profile from completed training exercises.
    
    Minimum 5 exercises required, 10 recommended.
    Computes all metrics and saves to database.
    """
    try:
        if len(body.exercises) < 5:
            raise HTTPException(
                status_code=400,
                detail="Need at least 5 training exercises to create a profile"
            )
        
        # Validate all exercises
        for exercise in body.exercises:
            validate_exercise_data(exercise)
        
        # Compute profile
        computed = compute_typing_profile(body.exercises)
        
        # Save profile to database
        profile_data = {
            "user_id": body.user_id,
            "wpm": float(computed.wpm),
            "avg_keystroke_duration": computed.avg_keystroke_duration,
            "avg_pause_between_keys": computed.avg_pause_between_keys,
            "avg_pause_between_words": computed.avg_pause_between_words,
            "typo_rate": float(computed.typo_rate),
            "backspace_frequency": float(computed.backspace_frequency),
            "correction_delay": computed.correction_delay,
            "variance": float(computed.variance),
            "burst_typing": computed.burst_typing,
            "training_completed": len(body.exercises),
            "total_keystrokes": sum(len(ex.keystrokes) for ex in body.exercises),
            "is_active": True,
        }
        
        # Deactivate old profiles for this user (if user_id provided)
        if body.user_id:
            supabase.table("typing_profiles")\
                .update({"is_active": False})\
                .eq("user_id", body.user_id)\
                .eq("is_active", True)\
                .execute()
        
        # Insert new profile
        result = supabase.table("typing_profiles")\
            .insert(profile_data)\
            .execute()
        
        if not result.data:
            raise Exception("Failed to create profile in database")
        
        profile_id = result.data[0]["id"]
        
        # Save individual exercises
        for exercise in body.exercises:
            exercise_data = {
                "profile_id": profile_id,
                "exercise_number": exercise.exercise_number,
                "exercise_text": exercise.exercise_text,
                "keystrokes": [ks.model_dump() for ks in exercise.keystrokes],
                "wpm": float(exercise.wpm),
                "accuracy": float(exercise.accuracy),
                "duration": exercise.duration,
            }
            
            supabase.table("training_exercises")\
                .insert(exercise_data)\
                .execute()
        
        logger.info(f"Created typing profile: {profile_id} with {len(body.exercises)} exercises")
        
        return {
            "success": True,
            "profile_id": profile_id,
            "profile": computed.model_dump(),
            "message": f"Profile created from {len(body.exercises)} exercises",
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Create profile error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/profile", response_model=dict)
async def get_active_typing_profile(user_id: Optional[str] = None):
    """
    Get the active typing profile for a user.
    If user_id not provided, returns the most recent active profile.
    """
    try:
        query = supabase.table("typing_profiles")\
            .select("*")\
            .eq("is_active", True)
        
        if user_id:
            query = query.eq("user_id", user_id)
        
        result = query.order("created_at", desc=True).limit(1).execute()
        
        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="No active typing profile found. Please complete training first."
            )
        
        profile = result.data[0]
        
        return {
            "success": True,
            "profile": profile,
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Get profile error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/profiles", response_model=List[dict])
async def list_typing_profiles(user_id: Optional[str] = None):
    """
    List all typing profiles (for a user if user_id provided).
    """
    try:
        query = supabase.table("typing_profiles").select("*")
        
        if user_id:
            query = query.eq("user_id", user_id)
        
        result = query.order("created_at", desc=True).execute()
        
        return result.data or []
        
    except Exception as e:
        logger.error(f"List profiles error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/profile/{profile_id}", response_model=dict)
async def delete_typing_profile(profile_id: str):
    """
    Delete a typing profile and its associated exercises.
    """
    try:
        # Delete exercises first (cascade should handle this, but explicit is safer)
        supabase.table("training_exercises")\
            .delete()\
            .eq("profile_id", profile_id)\
            .execute()
        
        # Delete profile
        supabase.table("typing_profiles")\
            .delete()\
            .eq("id", profile_id)\
            .execute()
        
        return {
            "success": True,
            "message": "Profile deleted",
        }
        
    except Exception as e:
        logger.error(f"Delete profile error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
