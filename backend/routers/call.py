import json
import uuid
import asyncio
from datetime import datetime, timezone
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException, BackgroundTasks
from typing import List, Optional
from pydantic import BaseModel
from db.supabase import supabase
from db.redis import get_redis
from services.memory_service import search_relevant_memories
from services.claude_service import call_claude_with_caching, parse_call_session_response, keep_cache_alive
from services.warning_service import save_warning, parse_warning_from_claude_response
from services.prompt_builder import build_call_session_system_prompt, build_call_session_user_message, build_pre_briefing_prompt
from services.client_persona_service import get_or_create_persona
from routers.brain import get_brain_data
from utils.logger import logger
from utils.background_tasks import run_post_call_processing


class StartCallRequest(BaseModel):
    is_demo_call: bool = False
    call_mode: str = "technical"  # "technical" | "casual"


class CopilotChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    project_id: Optional[str] = None

router = APIRouter(prefix="/call", tags=["call"])


def is_session_active_sync(session_id: str) -> bool:
    redis = get_redis()
    return redis.get(f"call_session:{session_id}:status") == "active"


async def is_session_active(session_id: str) -> bool:
    return is_session_active_sync(session_id)


@router.post("/start/{project_id}", response_model=dict)
async def start_call_session(project_id: str, body: StartCallRequest = StartCallRequest()):
    try:
        result = supabase.table("call_sessions").insert({
            "project_id": project_id,
            "status": "active",
            "is_demo_call": body.is_demo_call,
            "call_mode": body.call_mode,
        }).execute()
        session = result.data[0]
        session_id = session["id"]

        redis = get_redis()
        redis.set(f"call_session:{session_id}:status", "active")
        redis.set(f"call_session:{session_id}:last_activity", datetime.now(timezone.utc).isoformat())
        redis.set(f"call_session:{session_id}:call_mode", body.call_mode)

        return session
    except Exception as e:
        logger.error(f"Failed to start call session: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/end/{session_id}", response_model=dict)
async def end_call_session(session_id: str, background_tasks: BackgroundTasks):
    try:
        redis = get_redis()
        redis.set(f"call_session:{session_id}:status", "ended")

        session_result = supabase.table("call_sessions")\
            .select("project_id")\
            .eq("id", session_id)\
            .single()\
            .execute()
        project_id = session_result.data["project_id"]

        supabase.table("call_sessions").update({
            "status": "completed",
            "ended_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", session_id).execute()

        background_tasks.add_task(run_post_call_processing, session_id, project_id)

        return {"message": "Session ended", "session_id": session_id}
    except Exception as e:
        logger.error(f"Failed to end call session: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/sessions/{project_id}", response_model=List[dict])
async def get_call_sessions(project_id: str):
    try:
        result = supabase.table("call_sessions")\
            .select("id, project_id, status, started_at, ended_at, summary, is_demo_call")\
            .eq("project_id", project_id)\
            .order("started_at", desc=True)\
            .execute()
        return result.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/session/{session_id}", response_model=dict)
async def get_call_session(session_id: str):
    try:
        result = supabase.table("call_sessions").select("*").eq("id", session_id).single().execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Session not found")
        return result.data
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/briefing/{project_id}", response_model=dict)
async def get_pre_call_briefing(project_id: str, refresh: bool = False):
    from db.redis import get_redis
    r = get_redis()
    cache_key = f"briefing:{project_id}"

    try:
        # 1. Cek Redis dulu (paling cepat) — skip jika refresh
        if not refresh:
            cached = await asyncio.to_thread(r.get, cache_key)
            if cached:
                return {"briefing": cached, "cached": True}

        # 2. Kalau Redis miss, cek Supabase — skip jika refresh
        if not refresh:
            project_check = await asyncio.to_thread(
                lambda: supabase.table("projects")
                .select("pre_call_briefing, briefing_updated_at")
                .eq("id", project_id)
                .single()
                .execute()
            )
            if project_check.data and project_check.data.get("pre_call_briefing"):
                saved_briefing = project_check.data["pre_call_briefing"]
                # Restore ke Redis agar request berikutnya cepat
                await asyncio.to_thread(r.setex, cache_key, 86400, saved_briefing)
                return {"briefing": saved_briefing, "cached": True}

        # 3. Generate briefing baru (hanya jika Redis + Supabase kosong, atau refresh=True)
        project_result, last_session_result, client_persona = await asyncio.gather(
            asyncio.to_thread(
                lambda: supabase.table("projects").select("*").eq("id", project_id).single().execute()
            ),
            asyncio.to_thread(
                lambda: supabase.table("call_sessions")
                .select("summary")
                .eq("project_id", project_id)
                .eq("status", "completed")
                .order("started_at", desc=True)
                .limit(1)
                .execute()
            ),
            get_or_create_persona(project_id),
        )

        if not project_result.data:
            raise HTTPException(status_code=404, detail="Project not found")

        project = project_result.data
        project["tech_stack"] = project.get("tech_stack") or []
        last_summary = last_session_result.data[0]["summary"] if last_session_result.data else ""

        brain = get_brain_data()
        memories = await search_relevant_memories(
            f"recent interaction client {project.get('client_name')}",
            project_id,
            limit=5,
        )

        system, user = build_pre_briefing_prompt(brain, project, client_persona, memories, last_summary)

        from services.claude_service import generate_pre_call_briefing
        from datetime import datetime, timezone
        briefing = await generate_pre_call_briefing(system, user)

        # 4. Simpan ke Redis (TTL 24 jam) DAN ke Supabase (permanen)
        await asyncio.to_thread(r.setex, cache_key, 86400, briefing)
        await asyncio.to_thread(
            lambda: supabase.table("projects").update({
                "pre_call_briefing": briefing,
                "briefing_updated_at": datetime.now(timezone.utc).isoformat(),
            }).eq("id", project_id).execute()
        )

        return {"briefing": briefing, "cached": False}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to generate pre-call briefing: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/copilot", response_model=dict)
async def copilot_chat(body: CopilotChatRequest):
    """
    Co-pilot chat endpoint — AI menjawab pertanyaan owner saat call berlangsung.
    Context-aware: tau project, transcript aktif, dan instruksi owner.
    """
    try:
        brain = get_brain_data()

        # Ambil context project
        project = {}
        if body.project_id:
            proj_result = supabase.table("projects").select("*").eq("id", body.project_id).single().execute()
            if proj_result.data:
                project = proj_result.data
                project["tech_stack"] = project.get("tech_stack") or []

        # Ambil transcript aktif dari Redis jika ada session
        transcript_context = ""
        if body.session_id:
            redis = get_redis()
            transcript = redis.lrange(f"call_session:{body.session_id}:transcript", 0, -1) or []
            if transcript:
                transcript_context = f"\n\nCURRENT CALL TRANSCRIPT (last 10 lines):\n" + "\n".join([f"Client: {t}" for t in transcript[-10:]])

        system = f"""You are the AI co-pilot assistant helping the owner during a live call or session.

The owner can send you:
1. Instructions: "bilang aku bisa selesaikan dalam 2 hari" → Formulate a professional response
2. Questions: "kira-kira client mau kemana arah pembicaraannya?" → Give strategic advice
3. Corrections: "jangan bilang kayak gitu, lebih soft" → Acknowledge and adjust
4. Context: "client ini mulai ragu soal timeline" → Note it for better suggestions

ABOUT THE OWNER:
{brain.identity_text or "Senior software developer"}

PROJECT CONTEXT:
{f"Project: {project.get('title', 'Unknown')} | Client: {project.get('client_name', 'Unknown')} | Status: {project.get('status', 'active')}" if project else "No active project"}
{transcript_context}

RESPONSE RULES:
- Respond in Indonesian (Bahasa Indonesia)
- If owner asks you to formulate something to SAY to client: provide the English version they can speak
- If owner gives strategic input: acknowledge briefly and confirm how it affects your next suggestions
- Keep responses concise — this is a live situation
- Do NOT use em dashes (—). Use colons (:) or new sentences instead."""

        user = body.message

        response = await call_claude_with_caching(system, user, max_tokens=600)
        return {"reply": response, "type": "copilot_reply"}
    except Exception as e:
        logger.error(f"Copilot chat failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.websocket("/ws/{session_id}")
async def call_websocket(websocket: WebSocket, session_id: str):
    await websocket.accept()
    logger.info(f"Call WebSocket connected for session {session_id}")

    deepgram_connection = None
    redis = get_redis()

    try:
        # Get session info
        session_result = supabase.table("call_sessions")\
            .select("project_id, is_demo_call")\
            .eq("id", session_id)\
            .single()\
            .execute()
        if not session_result.data:
            await websocket.send_json({"type": "error", "message": "Session not found"})
            await websocket.close()
            return

        project_id = session_result.data["project_id"]
        is_demo_call = session_result.data.get("is_demo_call", False)
        call_mode = session_result.data.get("call_mode", "technical")

        # Load context
        project_result = supabase.table("projects").select("*").eq("id", project_id).single().execute()
        project = project_result.data
        project["tech_stack"] = project.get("tech_stack") or []

        brain = get_brain_data()
        client_persona = await get_or_create_persona(project_id)

        # Fetch demo plan jika is_demo_call aktif
        demo_plan_text: Optional[str] = None
        if is_demo_call:
            from services.demo_service import get_latest_demo_plan
            demo_stages = await get_latest_demo_plan(project_id)
            if demo_stages:
                demo_plan_text = "\n\n".join(
                    f"**{s['stage']}**\n{s['content']}" for s in demo_stages
                )
                logger.info(f"Demo mode active for session {session_id} — injecting demo plan")

        system_prompt = build_call_session_system_prompt(brain, project, client_persona, demo_plan_text, call_mode)

        # Start cache keepalive
        asyncio.create_task(keep_cache_alive(session_id, system_prompt, is_session_active))

        # Setup Deepgram
        from services.deepgram_service import start_deepgram_connection, close_deepgram_connection, send_audio_to_deepgram

        async def on_transcript(transcript: str, is_final: bool):
            # Send transcript ke frontend
            await websocket.send_json({
                "type": "transcript",
                "text": transcript,
                "is_final": is_final,
            })

            if not is_final:
                return

            # Append ke Redis
            redis.rpush(f"call_session:{session_id}:transcript", transcript)
            redis.set(f"call_session:{session_id}:last_activity", datetime.now(timezone.utc).isoformat())

            # --- SILENCE DETECTION BUFFER ---
            # Tandai ada transcript baru masuk, reset timer
            redis.set(f"call_session:{session_id}:pending_utterance", transcript, ex=30)
            redis.set(f"call_session:{session_id}:silence_timer", "active", ex=30)

            # Tunggu 2 detik — jika tidak ada transcript baru, baru proses ke Claude
            await asyncio.sleep(2.0)

            # Cek apakah masih transcript yang sama (belum ada yang baru)
            pending = redis.get(f"call_session:{session_id}:pending_utterance")
            if pending != transcript:
                # Ada transcript baru yang masuk selama kita tunggu — skip, biarkan yang baru yang proses
                return

            # Hapus pending setelah kita ambil
            redis.delete(f"call_session:{session_id}:pending_utterance")
            # --- END SILENCE DETECTION ---

            # Get transcript so far
            full_transcript = redis.lrange(f"call_session:{session_id}:transcript", 0, -2) or []

            # Transcript summarization jika terlalu panjang
            if len(full_transcript) >= 50:
                old_part = full_transcript[:-20]
                recent_part = full_transcript[-20:]
                from services.claude_service import generate_summary
                summary = await generate_summary(old_part)
                full_transcript = [f"[EARLIER IN CALL - SUMMARY]: {summary}"] + recent_part

            # Kirim status "processing" ke frontend
            await websocket.send_json({"type": "processing", "message": "AI sedang menyiapkan jawaban..."})

            # Get relevant memories
            memories = await search_relevant_memories(transcript, project_id, limit=3)

            # Build user message
            user_message = build_call_session_user_message(memories, full_transcript, transcript)

            # Call Claude
            response_text = await call_claude_with_caching(system_prompt, user_message, max_tokens=1000)
            response = parse_call_session_response(response_text)

            suggestion_id = str(uuid.uuid4())

            # Humanize output Claude pakai Groq (spoken natural language)
            indonesian_raw = response.get("indonesian", "")
            english_raw = response.get("english", "")
            try:
                from services.groq_service import humanize_suggestion
                indonesian_final, english_final = await humanize_suggestion(indonesian_raw, english_raw, feature="call_humanize", session_id=session_id)
            except Exception:
                # Fallback ke raw Claude output
                indonesian_final, english_final = indonesian_raw, english_raw

            # Handle warning
            warning = parse_warning_from_claude_response(response)
            if warning:
                await save_warning(
                    session_id=session_id,
                    project_id=project_id,
                    warning_type=warning["type"],
                    message=warning["message"],
                    strategy=warning["strategy"],
                    transcript_snippet=transcript,
                )

            # Parse needs_input — kirim ke co-pilot sebagai notif
            needs_input = response.get("needs_input")

            # Send suggestion ke frontend
            await websocket.send_json({
                "type": "suggestion",
                "suggestion_id": suggestion_id,
                "indonesian": indonesian_final,
                "english": english_final,
                "tone_indicator": response.get("tone_indicator", "neutral"),
                "warning": warning,
                "needs_input": needs_input,
            })

        async def on_error(error: str):
            await websocket.send_json({"type": "error", "message": f"Deepgram error: {error}"})

        deepgram_connection = await start_deepgram_connection(on_transcript, on_error)

        # Receive audio dari frontend
        while True:
            data = await websocket.receive_bytes()
            if deepgram_connection:
                await send_audio_to_deepgram(deepgram_connection, data)

    except WebSocketDisconnect:
        logger.info(f"Call WebSocket disconnected for session {session_id}")
    except Exception as e:
        logger.error(f"Call WebSocket error: {e}")
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
    finally:
        if deepgram_connection:
            from services.deepgram_service import close_deepgram_connection
            await close_deepgram_connection(deepgram_connection)
        redis.set(f"call_session:{session_id}:status", "ended")
