from fastapi import APIRouter, HTTPException, BackgroundTasks
from typing import List
from db.supabase import supabase
from models.project import ProjectCreate, ProjectUpdate, ProjectResponse, ProjectAnalyzeRequest, ProjectAnalyzeResponse
from services.client_persona_service import get_or_create_persona
from utils.logger import logger

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("", response_model=List[dict])
async def list_projects():
    try:
        result = supabase.table("projects").select("*").order("created_at", desc=True).execute()
        return result.data or []
    except Exception as e:
        logger.error(f"Failed to list projects: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/analyze", response_model=ProjectAnalyzeResponse)
async def analyze_project_input(body: ProjectAnalyzeRequest):
    try:
        from services.claude_service import analyze_project_input
        result = await analyze_project_input(body.raw_input)
        return ProjectAnalyzeResponse(**result)
    except Exception as e:
        logger.error(f"Failed to analyze project input: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("", response_model=dict)
async def create_project(body: ProjectCreate, background_tasks: BackgroundTasks):
    try:
        insert_data = body.model_dump(exclude_none=True)
        if "deadline" in insert_data and insert_data["deadline"]:
            insert_data["deadline"] = insert_data["deadline"].isoformat()

        result = supabase.table("projects").insert(insert_data).execute()
        if not result.data:
            raise HTTPException(status_code=500, detail="Failed to create project")

        project = result.data[0]
        background_tasks.add_task(get_or_create_persona, project["id"])
        return project
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to create project: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{project_id}", response_model=dict)
async def get_project(project_id: str):
    try:
        result = supabase.table("projects").select("*").eq("id", project_id).single().execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Project not found")
        return result.data
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to get project {project_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{project_id}", response_model=dict)
async def update_project(project_id: str, body: ProjectUpdate):
    try:
        update_data = body.model_dump(exclude_none=True)
        if "deadline" in update_data and update_data["deadline"]:
            update_data["deadline"] = update_data["deadline"].isoformat()

        result = supabase.table("projects").update(update_data).eq("id", project_id).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Project not found")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to update project {project_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{project_id}")
async def delete_project(project_id: str):
    try:
        supabase.table("projects").delete().eq("id", project_id).execute()
        return {"message": "Project deleted"}
    except Exception as e:
        logger.error(f"Failed to delete project {project_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))
