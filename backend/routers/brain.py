from fastapi import APIRouter, BackgroundTasks, HTTPException
from db.supabase import supabase
from db.redis import get_redis
from models.brain import BrainData, BrainUpdateRequest
from utils.logger import logger

router = APIRouter(prefix="/brain", tags=["brain"])


def invalidate_brain_cache():
    redis = get_redis()
    redis.delete("brain:cache")


@router.get("", response_model=BrainData)
async def get_brain():
    try:
        result = supabase.table("brain").select("*").limit(1).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Brain data not found")
        data = result.data[0]
        data["persona_rules"] = data.get("persona_rules") or []
        data["donts"] = data.get("donts") or []
        return BrainData(**data)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to get brain: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("", response_model=BrainData)
async def update_brain(body: BrainUpdateRequest, background_tasks: BackgroundTasks):
    try:
        existing = supabase.table("brain").select("id").limit(1).execute()
        if not existing.data:
            raise HTTPException(status_code=404, detail="Brain data not found")

        brain_id = existing.data[0]["id"]
        update_data = body.model_dump(exclude_none=True)

        result = supabase.table("brain").update(update_data).eq("id", brain_id).execute()
        if not result.data:
            raise HTTPException(status_code=500, detail="Update failed")

        background_tasks.add_task(invalidate_brain_cache)

        data = result.data[0]
        data["persona_rules"] = data.get("persona_rules") or []
        data["donts"] = data.get("donts") or []
        return BrainData(**data)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to update brain: {e}")
        raise HTTPException(status_code=500, detail=str(e))


def get_brain_data() -> BrainData:
    redis = get_redis()
    import json

    cached = redis.get("brain:cache")
    if cached:
        try:
            data = json.loads(cached)
            return BrainData(**data)
        except Exception:
            pass

    result = supabase.table("brain").select("*").limit(1).execute()
    if not result.data:
        return BrainData()

    data = result.data[0]
    data["persona_rules"] = data.get("persona_rules") or []
    data["donts"] = data.get("donts") or []

    redis.setex("brain:cache", 3600, json.dumps(data, default=str))
    return BrainData(**data)
