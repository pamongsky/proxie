import re
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from db.supabase import supabase
from services.memory_service import save_memory
from utils.logger import logger

router = APIRouter(prefix="/import", tags=["import"])


class ImportFullRequest(BaseModel):
    raw_conversation: str
    source: Optional[str] = None


def chunk_conversation(text: str) -> List[str]:
    """
    Split conversation into chunks by speaker turns.
    Groups ~3 exchanges per chunk to keep context together.
    """
    # Normalize line endings
    text = text.replace("\r\n", "\n").strip()

    # Detect turn markers — common formats from ChatGPT, Claude, Upwork, etc.
    turn_pattern = re.compile(
        r"(?m)^(?:"
        r"(?:User|Human|Me|Saya|You|Aku|Kamu)[\s]*[:\-]|"
        r"(?:Assistant|AI|Claude|ChatGPT|GPT|Gemini|Proxie|Bot)[\s]*[:\-]|"
        r"(?:Client|Klien|Buyer|Employer)[\s]*[:\-]|"
        r"(?:Freelancer|Developer|Dev|Seller)[\s]*[:\-]"
        r")"
    )

    turns = turn_pattern.split(text)
    markers = turn_pattern.findall(text)

    # Reassemble: pair marker with its content
    segments = []
    for i, marker in enumerate(markers):
        content = turns[i + 1].strip() if i + 1 < len(turns) else ""
        if content:
            segments.append(f"{marker.strip()} {content}")

    # If no markers found, split by double newline (paragraph chunks)
    if not segments:
        segments = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]

    # Group every 3 segments into one chunk (keeps Q&A context together)
    chunks = []
    group_size = 3
    for i in range(0, len(segments), group_size):
        chunk = "\n\n".join(segments[i:i + group_size])
        if len(chunk) > 30:  # skip empty/trivial chunks
            chunks.append(chunk)

    # Fallback: if still no chunks, store entire text as one chunk
    if not chunks and text:
        chunks = [text[:3000]]  # max 3000 chars per chunk

    return chunks


@router.post("/full/{project_id}", response_model=dict)
async def import_full_conversation(project_id: str, body: ImportFullRequest):
    try:
        project_result = supabase.table("projects").select("id, title, client_name").eq("id", project_id).single().execute()
        if not project_result.data:
            raise HTTPException(status_code=404, detail="Project not found")

        chunks = chunk_conversation(body.raw_conversation)
        if not chunks:
            raise HTTPException(status_code=400, detail="Conversation is empty or could not be parsed")

        saved_count = 0
        for chunk in chunks:
            memory_id = await save_memory(
                content=chunk,
                context_type="import",
                importance_score=0.85,
                project_id=project_id,
            )
            if memory_id:
                saved_count += 1

        # Log ke history
        supabase.table("conversation_imports").insert({
            "project_id": project_id,
            "total_extracted": saved_count,
            "source": body.source,
        }).execute()

        logger.info(f"Imported {saved_count} chunks for project {project_id}")
        return {"saved": saved_count, "chunks": len(chunks)}

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to import conversation: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history/{project_id}", response_model=List[dict])
async def get_import_history(project_id: str):
    try:
        result = supabase.table("conversation_imports")\
            .select("*")\
            .eq("project_id", project_id)\
            .order("created_at", desc=True)\
            .execute()
        return result.data or []
    except Exception as e:
        logger.error(f"Failed to get import history: {e}")
        raise HTTPException(status_code=500, detail=str(e))
