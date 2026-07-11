from typing import List, Optional
from db.supabase import supabase
from utils.embeddings import generate_embedding
from utils.logger import logger
from models.memory import Memory, MemoryCreate


async def save_memory(
    content: str,
    context_type: str,
    importance_score: float = 0.5,
    project_id: Optional[str] = None,
) -> Optional[str]:
    try:
        embedding = await generate_embedding(content)
        # Pastikan embedding adalah list of float
        if isinstance(embedding, str):
            import json
            embedding = json.loads(embedding)
        embedding = [float(x) for x in embedding]
        # Format sebagai string vector untuk Supabase pgvector
        embedding_str = "[" + ",".join(str(x) for x in embedding) + "]"

        result = supabase.table("memories").insert({
            "project_id": project_id,
            "context_type": context_type,
            "content": content,
            "embedding": embedding_str,
            "importance_score": importance_score,
        }).execute()
        return result.data[0]["id"] if result.data else None
    except Exception as e:
        logger.error(f"Failed to save memory: {e}")
        return None


async def search_relevant_memories(
    query_text: str,
    project_id: Optional[str] = None,
    limit: int = 5,
) -> List[Memory]:
    try:
        query_embedding = await generate_embedding(query_text)

        params = {
            "query_embedding": query_embedding,
            "search_project_id": project_id,
            "match_count": limit,
        }
        result = supabase.rpc("match_memories", params).execute()

        memories = []
        for row in result.data:
            created_at = row.get("created_at") or None
            memories.append(Memory(
                id=row["id"],
                project_id=row.get("project_id"),
                context_type=row["context_type"],
                content=row["content"],
                importance_score=row["importance_score"],
                created_at=created_at,
            ))
        return memories
    except Exception as e:
        logger.error(f"Failed to search memories: {e}")
        return []


async def consolidate_memories(
    conversation_text: str,
    context_type: str,
    project_id: Optional[str] = None,
) -> int:
    from services.claude_service import extract_memories_from_text
    insights = await extract_memories_from_text(conversation_text, context_type)

    saved_count = 0
    for insight in insights:
        memory_id = await save_memory(
            content=insight.get("content", ""),
            context_type=context_type,
            importance_score=insight.get("importance_score", 0.5),
            project_id=project_id,
        )
        if memory_id:
            saved_count += 1

    logger.info(f"Consolidated {saved_count} memories for project {project_id}")
    return saved_count
