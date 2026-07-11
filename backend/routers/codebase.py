import os
import json
import asyncio
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel
from db.supabase import supabase
from utils.logger import logger
from utils.embeddings import generate_embedding

router = APIRouter(prefix="/codebase", tags=["codebase"])

# File extensions yang di-index
SUPPORTED_EXTENSIONS = {
    ".py", ".js", ".ts", ".tsx", ".jsx", ".html", ".css", ".json",
    ".md", ".txt", ".sql", ".yaml", ".yml", ".toml", ".env.example",
    ".sh", ".bash", ".go", ".rs", ".java", ".php", ".rb", ".swift",
    ".vue", ".svelte", ".dart", ".kt", ".cs", ".cpp", ".c", ".h",
}

# Folder yang di-skip
SKIP_DIRS = {
    "node_modules", ".git", "__pycache__", ".next", "venv", ".venv",
    "dist", "build", ".cache", "coverage", ".pytest_cache", "vendor",
    "target", ".idea", ".vscode", "out", "bin", "obj",
}

MAX_FILE_SIZE = 200 * 1024  # 200KB per file
MAX_CHUNK_SIZE = 2000        # karakter per chunk


def should_skip_dir(name: str) -> bool:
    return name in SKIP_DIRS or name.startswith(".")


def chunk_content(content: str, file_path: str) -> List[dict]:
    chunks = []
    lines = content.split("\n")
    current_chunk = []
    current_size = 0
    chunk_start_line = 1

    for i, line in enumerate(lines, 1):
        current_chunk.append(line)
        current_size += len(line) + 1

        if current_size >= MAX_CHUNK_SIZE or i == len(lines):
            chunk_text = "\n".join(current_chunk)
            if chunk_text.strip():
                chunks.append({
                    "file_path": file_path,
                    "content": chunk_text,
                    "start_line": chunk_start_line,
                    "end_line": i,
                })
            current_chunk = []
            current_size = 0
            chunk_start_line = i + 1

    return chunks


def scan_folder(folder_path: str) -> dict:
    """Scan folder lokal dan return semua file yang akan di-index."""
    files_data = {}
    folder_path = str(Path(folder_path).resolve())

    if not os.path.isdir(folder_path):
        raise ValueError(f"Folder tidak ditemukan: {folder_path}")

    for root, dirs, files in os.walk(folder_path):
        # Skip folder yang tidak perlu
        dirs[:] = [d for d in dirs if not should_skip_dir(d)]

        for filename in files:
            ext = Path(filename).suffix.lower()
            if ext not in SUPPORTED_EXTENSIONS:
                continue

            full_path = os.path.join(root, filename)
            try:
                file_size = os.path.getsize(full_path)
                if file_size > MAX_FILE_SIZE:
                    continue
                if file_size == 0:
                    continue

                with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                    content = f.read()

                # Path relatif dari root folder
                rel_path = os.path.relpath(full_path, folder_path).replace("\\", "/")
                files_data[rel_path] = content
            except Exception:
                continue

    return files_data


async def index_codebase_background(project_id: str, files_data: dict, folder_path: str):
    """Background job: embed dan simpan semua chunks ke Supabase."""
    logger.info(f"Starting codebase indexing for project {project_id}: {len(files_data)} files")
    try:
        # Hapus index lama
        await asyncio.to_thread(
            lambda: supabase.table("code_chunks").delete().eq("project_id", project_id).execute()
        )

        total_chunks = 0
        for file_path, content in files_data.items():
            chunks = chunk_content(content, file_path)
            for chunk in chunks:
                try:
                    embedding = await generate_embedding(
                        f"File: {file_path}\n\n{chunk['content']}"
                    )
                    if isinstance(embedding, str):
                        import json as _json
                        embedding = _json.loads(embedding)
                    embedding_floats = [float(x) for x in embedding]

                    # Pakai raw SQL untuk insert vector — Supabase client stringify list
                    vector_literal = "[" + ",".join(f"{x}" for x in embedding_floats) + "]"
                    pid = project_id  # capture eksplisit
                    await asyncio.to_thread(
                        lambda c=chunk, v=vector_literal, p=pid: supabase.rpc("insert_code_chunk", {
                            "p_project_id": p,
                            "p_file_path": c["file_path"],
                            "p_content": c["content"],
                            "p_start_line": c["start_line"],
                            "p_end_line": c["end_line"],
                            "p_embedding": v,
                        }).execute()
                    )
                    total_chunks += 1
                except Exception as e:
                    logger.error(f"Failed to embed/insert chunk {file_path}: {type(e).__name__}: {e}")

        # Update status
        existing = await asyncio.to_thread(
            lambda: supabase.table("codebase_index")
            .select("id").eq("project_id", project_id).execute()
        )
        update_data = {
            "status": "ready",
            "file_count": len(files_data),
            "chunk_count": total_chunks,
            "file_tree": json.dumps(sorted(files_data.keys())),
            "folder_path": folder_path,
        }
        if existing.data:
            await asyncio.to_thread(
                lambda: supabase.table("codebase_index")
                .update(update_data).eq("project_id", project_id).execute()
            )
        else:
            update_data["project_id"] = project_id
            await asyncio.to_thread(
                lambda: supabase.table("codebase_index").insert(update_data).execute()
            )

        logger.info(f"Codebase indexed: {len(files_data)} files, {total_chunks} chunks for project {project_id}")
    except Exception as e:
        logger.error(f"Codebase indexing failed for project {project_id}: {e}")
        existing_err = await asyncio.to_thread(
            lambda: supabase.table("codebase_index")
            .select("id").eq("project_id", project_id).execute()
        )
        if existing_err.data:
            await asyncio.to_thread(
                lambda: supabase.table("codebase_index")
                .update({"status": "error", "folder_path": folder_path})
                .eq("project_id", project_id).execute()
            )
        else:
            await asyncio.to_thread(
                lambda: supabase.table("codebase_index").insert({
                    "project_id": project_id, "status": "error", "folder_path": folder_path,
                }).execute()
            )


# ─── Endpoints ────────────────────────────────────────────────────────────────

class IndexFolderRequest(BaseModel):
    folder_path: str


@router.post("/index/{project_id}", response_model=dict)
async def index_local_folder(
    project_id: str,
    body: IndexFolderRequest,
    background_tasks: BackgroundTasks,
):
    """Index codebase dari folder lokal — baca langsung dari disk."""
    try:
        folder_path = body.folder_path.strip()

        # Validasi folder ada
        if not os.path.isdir(folder_path):
            raise HTTPException(
                status_code=400,
                detail=f"Folder tidak ditemukan: {folder_path}. Pastikan path benar dan backend bisa mengaksesnya."
            )

        # Scan dulu untuk count file
        try:
            files_data = scan_folder(folder_path)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))

        if not files_data:
            raise HTTPException(
                status_code=400,
                detail="Tidak ada file yang bisa di-index di folder ini. Pastikan ada file kode (.py, .ts, .js, dll)."
            )

        # Update status ke indexing
        existing = await asyncio.to_thread(
            lambda: supabase.table("codebase_index")
            .select("id").eq("project_id", project_id).execute()
        )
        if existing.data:
            await asyncio.to_thread(
                lambda: supabase.table("codebase_index")
                .update({"status": "indexing", "file_count": len(files_data), "folder_path": folder_path})
                .eq("project_id", project_id).execute()
            )
        else:
            await asyncio.to_thread(
                lambda: supabase.table("codebase_index").insert({
                    "project_id": project_id,
                    "status": "indexing",
                    "file_count": len(files_data),
                    "folder_path": folder_path,
                }).execute()
            )

        # Mulai indexing di background
        background_tasks.add_task(index_codebase_background, project_id, files_data, folder_path)

        return {
            "message": f"Indexing dimulai untuk {len(files_data)} file.",
            "file_count": len(files_data),
            "folder_path": folder_path,
            "status": "indexing",
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Index folder failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/status/{project_id}", response_model=dict)
async def get_codebase_status(project_id: str):
    try:
        result = await asyncio.to_thread(
            lambda: supabase.table("codebase_index")
            .select("*").eq("project_id", project_id).execute()
        )
        if not result.data:
            return {"status": "none", "file_count": 0, "chunk_count": 0, "file_tree": [], "folder_path": ""}

        data = result.data[0]
        file_tree = json.loads(data.get("file_tree") or "[]")
        return {
            "status": data.get("status", "none"),
            "file_count": data.get("file_count", 0),
            "chunk_count": data.get("chunk_count", 0),
            "file_tree": file_tree,
            "folder_path": data.get("folder_path", ""),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/file/{project_id}", response_model=dict)
async def get_file_content(project_id: str, path: str):
    """Ambil konten file — baca dari disk jika folder_path tersimpan."""
    try:
        # Ambil folder_path dari index
        status_result = await asyncio.to_thread(
            lambda: supabase.table("codebase_index")
            .select("folder_path").eq("project_id", project_id).execute()
        )

        folder_path = status_result.data[0].get("folder_path") if status_result.data else None

        if folder_path and os.path.isdir(folder_path):
            # Baca dari disk langsung
            full_path = os.path.join(folder_path, path.replace("/", os.sep))
            if os.path.isfile(full_path):
                with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                    return {"file_path": path, "content": f.read()}

        # Fallback: ambil dari Supabase chunks
        result = await asyncio.to_thread(
            lambda: supabase.table("code_chunks")
            .select("content, start_line, end_line")
            .eq("project_id", project_id)
            .eq("file_path", path)
            .order("start_line")
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="File tidak ditemukan")

        full_content = "\n".join([chunk["content"] for chunk in result.data])
        return {"file_path": path, "content": full_content}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class CodebaseQueryRequest(BaseModel):
    question: str
    project_id: str


@router.post("/query", response_model=dict)
async def query_codebase(body: CodebaseQueryRequest):
    """AI query codebase — semantic search + Groq answer."""
    try:
        query_embedding = await generate_embedding(body.question)
        if isinstance(query_embedding, str):
            import json as _json
            query_embedding = _json.loads(query_embedding)
        query_floats = [float(x) for x in query_embedding]
        # Format sebagai string vector agar Supabase RPC bisa cast ::vector
        query_vector_str = "[" + ",".join(str(x) for x in query_floats) + "]"

        result = await asyncio.to_thread(
            lambda: supabase.rpc("match_code_chunks", {
                "query_embedding": query_vector_str,
                "search_project_id": body.project_id,
                "match_count": 8,
            }).execute()
        )

        chunks = result.data or []
        if not chunks:
            return {
                "answer": "Tidak ditemukan kode yang relevan. Pastikan codebase sudah di-index.",
                "references": [],
            }

        context_parts = []
        references = []
        seen = set()

        for chunk in chunks:
            file_path = chunk["file_path"]
            ref_key = f"{file_path}:{chunk.get('start_line', '?')}"
            if ref_key not in seen:
                seen.add(ref_key)
                context_parts.append(
                    f"### {file_path} (lines {chunk.get('start_line','?')}-{chunk.get('end_line','?')})\n"
                    f"```\n{chunk['content']}\n```"
                )
                references.append({
                    "file_path": file_path,
                    "start_line": chunk.get("start_line", 1),
                    "end_line": chunk.get("end_line", 1),
                })

        context = "\n\n".join(context_parts)

        from services.groq_service import groq_complete
        system = """Kamu adalah AI navigator codebase. Jawab pertanyaan tentang kode dengan spesifik.
Selalu sebut file path dan nomor baris saat merujuk kode.
Berikan step-by-step navigation jika diminta.
Jawab dalam Bahasa Indonesia.
Jangan gunakan em dash (—)."""

        user = f"""Pertanyaan: {body.question}

Kode yang relevan:
{context}

Jawab dengan spesifik menyebut file path dan nomor baris."""

        answer = await groq_complete(system, user, max_tokens=1500, feature="codebase_qa")

        return {"answer": answer, "references": references}
    except Exception as e:
        logger.error(f"Codebase query failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{project_id}", response_model=dict)
async def delete_codebase(project_id: str):
    try:
        await asyncio.to_thread(
            lambda: supabase.table("code_chunks").delete().eq("project_id", project_id).execute()
        )
        await asyncio.to_thread(
            lambda: supabase.table("codebase_index").delete().eq("project_id", project_id).execute()
        )
        return {"message": "Codebase index dihapus"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
