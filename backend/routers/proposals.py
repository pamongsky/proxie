from fastapi import APIRouter, HTTPException
from typing import List
from db.supabase import supabase
from models.proposal import ProposalCreate
from utils.logger import logger

router = APIRouter(prefix="/proposals", tags=["proposals"])


@router.post("/generate/{project_id}", response_model=dict)
async def generate_proposal(project_id: str, body: ProposalCreate):
    try:
        project_result = supabase.table("projects").select("*").eq("id", project_id).single().execute()
        if not project_result.data:
            raise HTTPException(status_code=404, detail="Project not found")

        from routers.brain import get_brain_data
        from services.prompt_builder import build_proposal_prompt
        from services.groq_service import generate_proposal_groq

        brain = get_brain_data()
        project = project_result.data
        project["tech_stack"] = project.get("tech_stack") or []

        system, user = build_proposal_prompt(brain, project, body.additional_instructions)
        content = await generate_proposal_groq(system, user)

        # Get version number
        existing = supabase.table("proposals").select("version")\
            .eq("project_id", project_id)\
            .order("version", desc=True)\
            .limit(1)\
            .execute()
        version = (existing.data[0]["version"] + 1) if existing.data else 1

        result = supabase.table("proposals").insert({
            "project_id": project_id,
            "content": content,
            "version": version,
        }).execute()

        return result.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to generate proposal: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{project_id}", response_model=List[dict])
async def get_proposals(project_id: str):
    try:
        result = supabase.table("proposals")\
            .select("*")\
            .eq("project_id", project_id)\
            .order("created_at", desc=True)\
            .execute()
        return result.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
