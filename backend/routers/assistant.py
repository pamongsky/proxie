import json
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException
from typing import List
from db.supabase import supabase
from db.redis import get_redis
from services.memory_service import search_relevant_memories, consolidate_memories
from services.claude_service import call_claude_streaming
from services.prompt_builder import build_assistant_system_prompt
from routers.brain import get_brain_data
from utils.logger import logger

router = APIRouter(prefix="/assistant", tags=["assistant"])


async def get_conversation_window(project_id: str, limit: int = 10) -> List[dict]:
    try:
        result = supabase.table("chat_messages")\
            .select("role, content")\
            .eq("project_id", project_id)\
            .eq("chat_type", "assistant")\
            .order("created_at", desc=True)\
            .limit(limit)\
            .execute()
        messages = list(reversed(result.data or []))
        return [{"role": msg["role"], "content": msg["content"]} for msg in messages]
    except Exception as e:
        logger.error(f"Failed to get conversation window: {e}")
        return []


@router.get("/messages/{project_id}", response_model=List[dict])
async def get_messages(project_id: str):
    try:
        result = supabase.table("chat_messages")\
            .select("*")\
            .eq("project_id", project_id)\
            .eq("chat_type", "assistant")\
            .order("created_at")\
            .execute()
        return result.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.websocket("/ws/{project_id}")
async def assistant_websocket(websocket: WebSocket, project_id: str):
    await websocket.accept()
    logger.info(f"Assistant WebSocket connected for project {project_id}")

    try:
        project_result = supabase.table("projects").select("id, title, client_name, description, tech_stack, rate, currency, notes, status").eq("id", project_id).single().execute()
        if not project_result.data:
            await websocket.send_json({"type": "error", "message": "Project not found"})
            await websocket.close()
            return

        project = project_result.data
        project["tech_stack"] = project.get("tech_stack") or []
        brain = get_brain_data()
        system_prompt = build_assistant_system_prompt(brain, project)

        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            user_message = message.get("content", "")

            if not user_message:
                continue

            # Save user message
            supabase.table("chat_messages").insert({
                "project_id": project_id,
                "chat_type": "assistant",
                "role": "user",
                "content": user_message,
            }).execute()

            # Get relevant memories
            memories = await search_relevant_memories(user_message, project_id, limit=5)
            memories_text = ""
            if memories:
                memories_list = "\n".join([f"• {m.content}" for m in memories])
                memories_text = f"\n\nRELEVANT MEMORIES:\n{memories_list}\n"

            # Get sliding window
            window = await get_conversation_window(project_id)

            # Build messages with memories injected
            messages = window + [{"role": "user", "content": f"{memories_text}\n{user_message}"}]

            # Stream response
            full_response = ""
            async for token in call_claude_streaming(system_prompt, messages):
                full_response += token
                await websocket.send_json({"type": "chat_stream", "delta": token})

            await websocket.send_json({"type": "chat_done", "full_response": full_response})

            # Save assistant response
            supabase.table("chat_messages").insert({
                "project_id": project_id,
                "chat_type": "assistant",
                "role": "assistant",
                "content": full_response,
            }).execute()

            # Background memory consolidation — hanya kalau cukup substantif (>200 char)
            if len(user_message) + len(full_response) > 200:
                conv_text = f"User: {user_message}\nAssistant: {full_response}"
                await consolidate_memories(conv_text, "chat", project_id)

    except WebSocketDisconnect:
        logger.info(f"Assistant WebSocket disconnected for project {project_id}")
    except Exception as e:
        logger.error(f"Assistant WebSocket error: {e}")
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
