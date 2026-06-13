from fastapi import APIRouter, HTTPException
from typing import List
from db.supabase import supabase
from utils.logger import logger

router = APIRouter(prefix="/warnings", tags=["warnings"])


@router.get("/{project_id}", response_model=List[dict])
async def get_warnings_for_project(project_id: str):
    try:
        result = supabase.table("call_warnings")\
            .select("*")\
            .eq("project_id", project_id)\
            .order("created_at", desc=True)\
            .execute()
        return result.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/session/{session_id}", response_model=List[dict])
async def get_warnings_for_session(session_id: str):
    try:
        result = supabase.table("call_warnings")\
            .select("*")\
            .eq("session_id", session_id)\
            .order("created_at")\
            .execute()
        return result.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
