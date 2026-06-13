from fastapi import APIRouter, HTTPException, UploadFile, File
from typing import List
from models.knowledge import KnowledgeBaseUpdate, KBProcessRequest
from services.knowledge_service import (
    get_all_kb_tabs,
    get_or_create_kb_tab,
    get_images_for_tab,
    update_kb_content,
    upload_kb_image,
    delete_kb_image,
    analyze_image_with_vision,
    process_tab_to_memories,
)
from utils.logger import logger

router = APIRouter(prefix="/knowledge", tags=["knowledge"])

ALLOWED_CONTENT_TYPES = {"image/png", "image/jpeg", "image/webp"}


@router.get("/{project_id}", response_model=List[dict])
async def get_all_tabs(project_id: str):
    try:
        return await get_all_kb_tabs(project_id)
    except Exception as e:
        logger.error(f"get_all_tabs error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{project_id}/{tab}", response_model=dict)
async def get_tab(project_id: str, tab: str):
    try:
        kb = await get_or_create_kb_tab(project_id, tab)
        kb["images"] = get_images_for_tab(project_id, tab)
        kb["image_count"] = len(kb["images"])
        return kb
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{project_id}/{tab}", response_model=dict)
async def update_tab_content(project_id: str, tab: str, body: KnowledgeBaseUpdate):
    try:
        return await update_kb_content(project_id, tab, body.content)
    except Exception as e:
        logger.error(f"update_tab_content error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{project_id}/{tab}/images", response_model=dict)
async def upload_image(
    project_id: str,
    tab: str,
    file: UploadFile = File(...),
):
    try:
        if file.content_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=400,
                detail=f"Tipe file tidak didukung. Gunakan PNG, JPG, atau WebP."
            )

        file_bytes = await file.read()

        if len(file_bytes) > 5 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="Ukuran file melebihi 5MB.")

        image = await upload_kb_image(
            project_id=project_id,
            tab=tab,
            file_bytes=file_bytes,
            filename=file.filename or "image.jpg",
            content_type=file.content_type,
        )
        return image
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"upload_image error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/images/{image_id}", response_model=dict)
async def delete_image(image_id: str):
    try:
        success = await delete_kb_image(image_id)
        if not success:
            raise HTTPException(status_code=404, detail="Image not found")
        return {"success": True, "id": image_id}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"delete_image error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{project_id}/{tab}/analyze-image", response_model=dict)
async def analyze_image(project_id: str, tab: str, body: dict):
    try:
        image_id = body.get("image_id")
        if not image_id:
            raise HTTPException(status_code=400, detail="image_id diperlukan")
        result = await analyze_image_with_vision(image_id, project_id, tab)
        return result
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"analyze_image error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{project_id}/{tab}/process", response_model=dict)
async def process_tab(project_id: str, tab: str):
    try:
        saved = await process_tab_to_memories(project_id, tab)
        return {"success": True, "memories_saved": saved, "tab": tab}
    except Exception as e:
        logger.error(f"process_tab error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
