from fastapi import APIRouter, HTTPException
from typing import List
from db.supabase import supabase
from models.template import TemplateCreate, TemplateUpdate
from utils.logger import logger

router = APIRouter(prefix="/templates", tags=["templates"])


@router.get("", response_model=List[dict])
async def list_templates():
    try:
        result = supabase.table("templates").select("*").order("created_at", desc=True).execute()
        return result.data or []
    except Exception as e:
        logger.error(f"Failed to list templates: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("", response_model=dict)
async def create_template(body: TemplateCreate):
    try:
        result = supabase.table("templates").insert(body.model_dump()).execute()
        if not result.data:
            raise HTTPException(status_code=500, detail="Failed to create template")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to create template: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{template_id}", response_model=dict)
async def update_template(template_id: str, body: TemplateUpdate):
    try:
        update_data = body.model_dump(exclude_none=True)
        result = supabase.table("templates").update(update_data).eq("id", template_id).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Template not found")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to update template: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{template_id}")
async def delete_template(template_id: str):
    try:
        supabase.table("templates").delete().eq("id", template_id).execute()
        return {"message": "Template deleted"}
    except Exception as e:
        logger.error(f"Failed to delete template: {e}")
        raise HTTPException(status_code=500, detail=str(e))
