import asyncio
import json
from datetime import datetime, timezone, timedelta
from db.supabase import supabase
from db.redis import get_redis
from utils.logger import logger


async def run_post_call_processing(session_id: str, project_id: str):
    logger.info(f"Starting post-call processing for session {session_id}")
    try:
        redis = get_redis()
        transcript_key = f"call_session:{session_id}:transcript"
        transcript = redis.lrange(transcript_key, 0, -1)

        from services.groq_service import generate_summary_groq, generate_follow_up_email_groq

        # Fetch project dan generate summary secara parallel (pakai Groq - gratis)
        project_result, summary = await asyncio.gather(
            asyncio.to_thread(
                lambda: supabase.table("projects")
                .select("id, title, client_name, description, tech_stack, rate, currency, notes")
                .eq("id", project_id).single().execute()
            ),
            generate_summary_groq(transcript),
        )
        project = project_result.data

        # Simpan transcript + generate follow-up secara parallel (pakai Groq - gratis)
        follow_up, _ = await asyncio.gather(
            generate_follow_up_email_groq(summary, project),
            asyncio.to_thread(
                lambda: supabase.table("call_sessions").update({"full_transcript": transcript}).eq("id", session_id).execute()
            ),
        )

        # Update session summary + memory consolidation + persona secara parallel
        warnings_result = await asyncio.to_thread(
            lambda: supabase.table("call_warnings")
            .select("warning_type, message, strategy")
            .eq("session_id", session_id).execute()
        )

        from services.client_persona_service import update_persona_from_session
        await asyncio.gather(
            asyncio.to_thread(
                lambda: supabase.table("call_sessions").update({
                    "summary": summary,
                    "follow_up_email": follow_up,
                    "status": "completed",
                }).eq("id", session_id).execute()
            ),
            run_memory_consolidation(session_id, project_id, transcript, summary),
            update_persona_from_session(project_id, summary, warnings_result.data or []),
            asyncio.to_thread(
                lambda: supabase.table("projects").update({
                    "last_contact_at": datetime.now(timezone.utc).isoformat()
                }).eq("id", project_id).execute()
            ),
        )

        # Bersihkan Redis
        redis.delete(transcript_key)
        redis.delete(f"call_session:{session_id}:status")
        redis.delete(f"call_session:{session_id}:last_activity")

        logger.info(f"Post-call processing complete for session {session_id}")
    except Exception as e:
        logger.error(f"Post-call processing failed for session {session_id}: {e}", exc_info=True)


async def run_memory_consolidation(session_id: str, project_id: str, transcript: list, summary: str):
    try:
        from services.groq_service import extract_memories_from_text_groq
        from services.memory_service import save_memory
        from utils.logger import logger as _logger

        conversation_text = f"CALL SUMMARY:\n{summary}\n\nTRANSCRIPT:\n" + "\n".join(transcript)
        insights = await extract_memories_from_text_groq(conversation_text, "call")

        saved_count = 0
        for insight in insights:
            memory_id = await save_memory(
                content=insight.get("content", ""),
                context_type="call",
                importance_score=insight.get("importance_score", 0.5),
                project_id=project_id,
            )
            if memory_id:
                saved_count += 1

        logger.info(f"Consolidated {saved_count} memories for session {session_id}")
    except Exception as e:
        logger.error(f"Memory consolidation failed for session {session_id}: {e}")


async def run_health_score_update():
    try:
        from services.health_score_service import update_all_project_scores
        await update_all_project_scores()
    except Exception as e:
        logger.error(f"Health score update job failed: {e}", exc_info=True)


async def check_follow_up_reminders():
    try:
        threshold = datetime.now(timezone.utc) - timedelta(days=5)
        result = await asyncio.to_thread(
            lambda: supabase.table("projects")
            .select("id, title, client_name, last_contact_at")
            .eq("status", "active")
            .lt("last_contact_at", threshold.isoformat())
            .execute()
        )
        for project in result.data or []:
            logger.info(f"Follow-up needed: {project['title']} (client: {project['client_name']})")
    except Exception as e:
        logger.error(f"Follow-up reminder check failed: {e}")
