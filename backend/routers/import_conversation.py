import json
import uuid
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from db.supabase import supabase
from db.redis import get_redis
from services.claude_service import call_claude_with_caching, parse_json_response
from services.prompt_builder import build_import_conversation_prompt
from services.memory_service import save_memory
from utils.logger import logger

router = APIRouter(prefix="/import", tags=["import"])


class ImportAnalyzeRequest(BaseModel):
    raw_conversation: str


class ImportConfirmRequest(BaseModel):
    temp_key: str
    approved_insights: List[dict]
    source: Optional[str] = None


@router.post("/analyze/{project_id}", response_model=dict)
async def analyze_conversation(project_id: str, body: ImportAnalyzeRequest):
    try:
        project_result = supabase.table("projects").select("*").eq("id", project_id).single().execute()
        if not project_result.data:
            raise HTTPException(status_code=404, detail="Project not found")

        project = project_result.data
        project["tech_stack"] = project.get("tech_stack") or []

        system, user_message = build_import_conversation_prompt(body.raw_conversation, project)
        response = await call_claude_with_caching(system, user_message, max_tokens=2000)
        insights = parse_json_response(response)

        # Simpan sementara di Redis
        temp_key = f"import_temp:{project_id}:{uuid.uuid4()}"
        redis = get_redis()
        redis.setex(temp_key, 1800, json.dumps(insights))

        return {"temp_key": temp_key, "insights": insights}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to analyze conversation: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/confirm/{project_id}", response_model=dict)
async def confirm_import(project_id: str, body: ImportConfirmRequest):
    try:
        saved_count = 0
        for insight in body.approved_insights:
            memory_id = await save_memory(
                content=insight.get("content", ""),
                context_type="import",
                importance_score=insight.get("importance_score", 0.5),
                project_id=project_id,
            )
            if memory_id:
                saved_count += 1

        # Catat import ke history
        supabase.table("conversation_imports").insert({
            "project_id": project_id,
            "total_extracted": saved_count,
            "source": body.source,
        }).execute()

        # Clear Redis temp
        redis = get_redis()
        redis.delete(body.temp_key)

        return {"saved": saved_count}
    except Exception as e:
        logger.error(f"Failed to confirm import: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history/{project_id}", response_model=List[dict])
async def get_import_history(project_id: str):
    try:
        result = supabase.table("conversation_imports")\
            .select("*")\
            .eq("project_id", project_id)\
            .order("imported_at", desc=True)\
            .execute()
        return result.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
