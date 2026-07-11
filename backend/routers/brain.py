from fastapi import APIRouter, BackgroundTasks, HTTPException
from db.supabase import supabase
from db.redis import get_redis
from models.brain import BrainData, BrainUpdateRequest, DontRule
from utils.logger import logger

router = APIRouter(prefix="/brain", tags=["brain"])


def invalidate_brain_cache():
    redis = get_redis()
    redis.delete("brain:cache")


def _normalize_donts(raw_donts) -> list:
    """Normalize donts — handle both legacy string[] and new DontRule[] format."""
    if not raw_donts:
        return []
    result = []
    for item in raw_donts:
        if isinstance(item, str):
            result.append({"rule": item, "type": "never_answer"})
        elif isinstance(item, dict):
            result.append({"rule": item.get("rule", ""), "type": item.get("type", "never_answer")})
        else:
            result.append({"rule": str(item), "type": "never_answer"})
    return result


def _normalize_sensitive_fields(raw) -> list:
    """Normalize sensitive_fields."""
    if not raw:
        return []
    result = []
    for item in raw:
        if isinstance(item, dict):
            result.append({"field": item.get("field", ""), "description": item.get("description", "")})
    return result


def _prepare_brain_data(data: dict) -> dict:
    """Normalize all brain fields."""
    data["persona_rules"] = data.get("persona_rules") or []
    data["donts"] = _normalize_donts(data.get("donts"))
    data["sensitive_fields"] = _normalize_sensitive_fields(data.get("sensitive_fields"))
    data["personal_context"] = data.get("personal_context") or ""
    data["work_style"] = data.get("work_style") or ""
    data["availability"] = data.get("availability") or ""
    return data


@router.get("", response_model=BrainData)
async def get_brain():
    try:
        result = supabase.table("brain").select("*").limit(1).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Brain data not found")
        data = _prepare_brain_data(result.data[0])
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

        # Serialize donts as list of dicts
        if "donts" in update_data:
            update_data["donts"] = [
                d if isinstance(d, dict) else d.model_dump()
                for d in update_data["donts"]
            ]

        # Serialize sensitive_fields as list of dicts
        if "sensitive_fields" in update_data:
            update_data["sensitive_fields"] = [
                s if isinstance(s, dict) else s.model_dump()
                for s in update_data["sensitive_fields"]
            ]

        result = supabase.table("brain").update(update_data).eq("id", brain_id).execute()
        if not result.data:
            raise HTTPException(status_code=500, detail="Update failed")

        background_tasks.add_task(invalidate_brain_cache)
        data = _prepare_brain_data(result.data[0])
        return BrainData(**data)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to update brain: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/summarize", response_model=dict)
async def summarize_cv(body: dict):
    """
    Generate spoken introduction dari CV/identity sesuai konteks.
    context: "client_call" | "technical_interview" | "culture_interview"
    """
    from services.groq_service import groq_complete

    context = body.get("context", "client_call")
    brain = get_brain_data()

    if not brain.identity_text:
        raise HTTPException(status_code=400, detail="Identity text belum diisi di Brain")

    context_instructions = {
        "client_call": "You are the developer. Generate a first-person spoken introduction to say to a potential client. Use 'I' — speak as yourself. Highlight relevant experience and value you bring. 4-6 sentences max. Sound confident and professional.",
        "technical_interview": "You are the developer. Generate a first-person spoken self-introduction for a technical interview. Use 'I' — speak as yourself. Highlight technical skills, notable projects, and depth of expertise. 4-6 sentences max. Sound like a confident senior engineer.",
        "culture_interview": "You are the developer. Generate a first-person spoken self-introduction for a culture/HR interview. Use 'I' — speak as yourself. Focus on work style, passion, growth mindset, and collaboration. 4-6 sentences max. Sound genuine, warm, and relatable.",
    }

    instruction = context_instructions.get(context, context_instructions["client_call"])

    # Include personal context if available
    personal_section = ""
    if brain.personal_context:
        personal_section = f"\n\nADDITIONAL PERSONAL CONTEXT:\n{brain.personal_context}"

    system = f"""{instruction}

RULES:
- ALWAYS write in first person — use "I", "my", "I have", "I built" — NEVER "he", "she", "they", or the person's name
- Write as spoken English — conversational, not written/formal
- No contractions (write "I would" not "I'd", "do not" not "don't")
- No bullet points or markdown
- Sound natural like someone speaking in a real conversation, not reading a CV
- Keep it concise — 4-6 sentences max
- Start with "So..." or "I'm..." or similar natural opener, not with the person's full name"""

    user = f"""Generate a spoken introduction based on this background:

CV/IDENTITY:
{brain.identity_text}{personal_section}

Generate the spoken introduction now. Output only the introduction text, nothing else."""

    try:
        result = await groq_complete(system, user, max_tokens=400, feature="brain_summary")
        return {"context": context, "summary": result}
    except Exception as e:
        logger.error(f"Failed to summarize CV: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    redis = get_redis()
    import json

    cached = redis.get("brain:cache")
    if cached:
        try:
            data = _prepare_brain_data(json.loads(cached))
            return BrainData(**data)
        except Exception:
            pass

    result = supabase.table("brain").select("*").limit(1).execute()
    if not result.data:
        return BrainData()

    data = _prepare_brain_data(result.data[0])
    redis.setex("brain:cache", 3600, json.dumps(data, default=str))
    return BrainData(**data)


def get_brain_data() -> BrainData:
    redis = get_redis()
    import json

    cached = redis.get("brain:cache")
    if cached:
        try:
            data = _prepare_brain_data(json.loads(cached))
            return BrainData(**data)
        except Exception:
            pass

    result = supabase.table("brain").select("*").limit(1).execute()
    if not result.data:
        return BrainData()

    data = _prepare_brain_data(result.data[0])
    redis.setex("brain:cache", 3600, json.dumps(data, default=str))
    return BrainData(**data)
