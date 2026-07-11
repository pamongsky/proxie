from fastapi import APIRouter, HTTPException, UploadFile, File
from typing import List
import uuid
from db.supabase import supabase
from utils.logger import logger

router = APIRouter(prefix="/files", tags=["files"])

BUCKET = "project-files"
MAX_FILE_SIZE = 20 * 1024 * 1024  # 20 MB
ALLOWED_TYPES = {
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
    "text/csv",
    "image/png",
    "image/jpeg",
    "image/webp",
    "application/zip",
}


@router.get("/{project_id}", response_model=List[dict])
async def list_files(project_id: str):
    try:
        result = supabase.table("project_files").select("*").eq("project_id", project_id).order("created_at", desc=True).execute()
        return result.data or []
    except Exception as e:
        logger.error(f"Failed to list files: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{project_id}", response_model=dict)
async def upload_file(project_id: str, file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail=f"Tipe file tidak didukung: {file.content_type}")

    file_bytes = await file.read()
    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File terlalu besar (maks 20 MB)")

    ext = file.filename.rsplit(".", 1)[-1].lower() if file.filename and "." in file.filename else "bin"
    storage_path = f"{project_id}/{uuid.uuid4()}.{ext}"

    try:
        supabase.storage.from_(BUCKET).upload(
            storage_path,
            file_bytes,
            {"content-type": file.content_type or "application/octet-stream"},
        )
    except Exception as e:
        logger.error(f"Storage upload failed: {e}")
        raise HTTPException(status_code=500, detail="Gagal upload ke storage")

    public_url = supabase.storage.from_(BUCKET).get_public_url(storage_path)

    result = supabase.table("project_files").insert({
        "project_id": project_id,
        "name": file.filename or storage_path,
        "file_path": storage_path,
        "file_url": public_url,
        "file_type": file.content_type or "application/octet-stream",
        "file_size": len(file_bytes),
    }).execute()

    if not result.data:
        supabase.storage.from_(BUCKET).remove([storage_path])
        raise HTTPException(status_code=500, detail="Gagal menyimpan metadata file")

    return result.data[0]


@router.delete("/{project_id}/{file_id}")
async def delete_file(project_id: str, file_id: str):
    try:
        row = supabase.table("project_files").select("file_path").eq("id", file_id).eq("project_id", project_id).single().execute()
        if not row.data:
            raise HTTPException(status_code=404, detail="File tidak ditemukan")

        storage_path = row.data["file_path"]
        try:
            supabase.storage.from_(BUCKET).remove([storage_path])
        except Exception as e:
            logger.warning(f"Could not delete from storage: {e}")

        supabase.table("project_files").delete().eq("id", file_id).execute()
        return {"message": "File dihapus"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to delete file: {e}")
        raise HTTPException(status_code=500, detail=str(e))
