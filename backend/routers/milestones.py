from fastapi import APIRouter, HTTPException
from typing import List
from db.supabase import supabase
from models.milestone import MilestoneCreate, MilestoneUpdate, MilestoneResponse
from utils.logger import logger

router = APIRouter(prefix="/milestones", tags=["milestones"])


@router.get("/{project_id}", response_model=List[dict])
async def get_milestones(project_id: str):
    try:
        result = supabase.table("project_milestones")\
            .select("*")\
            .eq("project_id", project_id)\
            .order("due_date")\
            .execute()
        return result.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{project_id}", response_model=dict)
async def create_milestone(project_id: str, body: MilestoneCreate):
    try:
        data = body.model_dump()
        data["project_id"] = project_id
        data["due_date"] = data["due_date"].isoformat()
        result = supabase.table("project_milestones").insert(data).execute()
        return result.data[0]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{milestone_id}", response_model=dict)
async def update_milestone(milestone_id: str, body: MilestoneUpdate):
    try:
        update_data = body.model_dump(exclude_none=True)
        if "due_date" in update_data:
            update_data["due_date"] = update_data["due_date"].isoformat()
        result = supabase.table("project_milestones").update(update_data).eq("id", milestone_id).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Milestone not found")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{milestone_id}")
async def delete_milestone(milestone_id: str):
    try:
        supabase.table("project_milestones").delete().eq("id", milestone_id).execute()
        return {"message": "Milestone deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
