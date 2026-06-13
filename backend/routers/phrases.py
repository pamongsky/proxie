from fastapi import APIRouter, HTTPException
from typing import List
from db.supabase import supabase
from models.phrase import PhraseCreate, PhraseUpdate, Phrase
from utils.logger import logger

router = APIRouter(prefix="/phrases", tags=["phrases"])


@router.get("", response_model=List[dict])
async def get_phrases():
    try:
        result = supabase.table("phrase_bank").select("*").order("display_order").execute()
        return result.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("", response_model=dict)
async def create_phrase(body: PhraseCreate):
    try:
        result = supabase.table("phrase_bank").insert(body.model_dump()).execute()
        return result.data[0]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{phrase_id}", response_model=dict)
async def update_phrase(phrase_id: str, body: PhraseUpdate):
    try:
        update_data = body.model_dump(exclude_none=True)
        result = supabase.table("phrase_bank").update(update_data).eq("id", phrase_id).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Phrase not found")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{phrase_id}")
async def delete_phrase(phrase_id: str):
    try:
        supabase.table("phrase_bank").delete().eq("id", phrase_id).execute()
        return {"message": "Phrase deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
