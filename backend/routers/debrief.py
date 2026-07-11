from fastapi import APIRouter, HTTPException
from db.supabase import supabase
from services.groq_service import generate_debrief_groq
from utils.logger import logger

router = APIRouter(prefix="/debrief", tags=["debrief"])


@router.post("/generate/{project_id}", response_model=dict)
async def generate_project_debrief(project_id: str):
    try:
        project_result = supabase.table("projects").select("*").eq("id", project_id).single().execute()
        if not project_result.data:
            raise HTTPException(status_code=404, detail="Project not found")

        project = project_result.data

        sessions_result = supabase.table("call_sessions")\
            .select("summary")\
            .eq("project_id", project_id)\
            .eq("status", "completed")\
            .execute()
        summaries = [s["summary"] for s in sessions_result.data if s.get("summary")]

        content = await generate_debrief_groq(project, summaries)

        # Upsert debrief
        existing = supabase.table("post_project_debriefs")\
            .select("id")\
            .eq("project_id", project_id)\
            .execute()

        if existing.data:
            result = supabase.table("post_project_debriefs")\
                .update({"lessons_learned": content})\
                .eq("project_id", project_id)\
                .execute()
        else:
            result = supabase.table("post_project_debriefs").insert({
                "project_id": project_id,
                "lessons_learned": content,
            }).execute()

        return result.data[0] if result.data else {"content": content}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to generate debrief: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{project_id}", response_model=dict)
async def get_debrief(project_id: str):
    try:
        result = supabase.table("post_project_debriefs")\
            .select("*")\
            .eq("project_id", project_id)\
            .execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Debrief not found")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
