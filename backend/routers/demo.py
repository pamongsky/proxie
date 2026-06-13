from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from typing import List
from services.demo_service import (
    generate_demo_plan_streaming,
    get_latest_demo_plan,
    get_demo_plan_history,
)
from utils.logger import logger

router = APIRouter(prefix="/demo", tags=["demo"])


@router.post("/generate/{project_id}")
async def generate_demo_plan(project_id: str):
    try:
        async def stream():
            async for chunk in generate_demo_plan_streaming(project_id):
                yield chunk

        return StreamingResponse(stream(), media_type="text/plain; charset=utf-8")
    except Exception as e:
        logger.error(f"generate_demo_plan error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/latest/{project_id}", response_model=List[dict])
async def get_latest(project_id: str):
    try:
        return await get_latest_demo_plan(project_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history/{project_id}", response_model=List[dict])
async def get_history(project_id: str):
    try:
        return await get_demo_plan_history(project_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
