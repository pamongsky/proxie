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
        result = supabase.table("projects").select("id, title, client_name, status, health_score, deadline, rate, currency, tech_stack, last_contact_at, created_at").order("created_at", desc=True).execute()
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

        # Auto-summarize project description if provided
        description_summary = ""
        if body.description and body.description.strip():
            from services.summarization_service import summarize_project_description
            summary = await summarize_project_description(
                description=body.description,
                title=body.title,
                client_name=body.client_name,
                tech_stack=body.tech_stack,
                notes=body.notes
            )
            if summary:
                description_summary = summary
                insert_data["description_summary"] = description_summary
                logger.info(f"[Project] Auto-generated summary for: {body.title}")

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


@router.post("/{project_id}/summarize", response_model=dict)
async def regenerate_project_summary(project_id: str):
    """
    Regenerate description summary for a project.
    Useful when project description changes or user wants a fresh summary.
    """
    try:
        # Get project
        result = supabase.table("projects").select("*").eq("id", project_id).single().execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Project not found")
        
        project = result.data
        description = project.get("description", "")
        
        if not description.strip():
            raise HTTPException(status_code=400, detail="No project description to summarize")
        
        from services.summarization_service import summarize_project_description
        
        # Generate fresh summary
        logger.info(f"[Project] Regenerating summary for project={project_id}")
        new_summary = await summarize_project_description(
            description=description,
            title=project.get("title", ""),
            client_name=project.get("client_name", ""),
            tech_stack=project.get("tech_stack", []),
            notes=project.get("notes", "")
        )
        
        if not new_summary:
            raise HTTPException(status_code=500, detail="Failed to generate summary")
        
        # Update database
        supabase.table("projects")\
            .update({"description_summary": new_summary})\
            .eq("id", project_id).execute()
        
        return {
            "project_id": project_id,
            "description_summary": new_summary,
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to regenerate project summary: {e}")
        raise HTTPException(status_code=500, detail=str(e))
