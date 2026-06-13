import json
from typing import Optional
from db.supabase import supabase
from db.redis import get_redis
from utils.logger import logger


async def run_post_call_processing(session_id: str, project_id: str):
    logger.info(f"Starting post-call processing for session {session_id}")
    try:
        redis = get_redis()
        transcript_key = f"call_session:{session_id}:transcript"
        transcript = redis.lrange(transcript_key, 0, -1)

        # Update session di Supabase
        supabase.table("call_sessions").update({
            "full_transcript": transcript,
        }).eq("id", session_id).execute()

        # Generate summary
        from services.claude_service import generate_summary, generate_follow_up_email
        summary = await generate_summary(transcript)

        # Get project info
        project_result = supabase.table("projects").select("*").eq("id", project_id).single().execute()
        project = project_result.data

        # Generate follow-up email
        follow_up = await generate_follow_up_email(summary, project)

        # Update session dengan summary dan email
        supabase.table("call_sessions").update({
            "summary": summary,
            "follow_up_email": follow_up,
        }).eq("id", session_id).execute()

        # Memory consolidation
        await run_memory_consolidation(session_id, project_id, transcript, summary)

        # Update client persona
        from services.client_persona_service import update_persona_from_session
        warnings_result = supabase.table("call_warnings").select("*").eq("session_id", session_id).execute()
        await update_persona_from_session(project_id, summary, warnings_result.data or [])

        # Update last_contact_at
        from datetime import datetime, timezone
        supabase.table("projects").update({
            "last_contact_at": datetime.now(timezone.utc).isoformat()
        }).eq("id", project_id).execute()

        # Clear Redis session data
        redis.delete(transcript_key)
        redis.delete(f"call_session:{session_id}:status")
        redis.delete(f"call_session:{session_id}:last_activity")

        logger.info(f"Post-call processing complete for session {session_id}")
    except Exception as e:
        logger.error(f"Post-call processing failed for session {session_id}: {e}")


async def run_memory_consolidation(
    session_id: str,
    project_id: str,
    transcript: list,
    summary: str,
):
    try:
        from services.memory_service import consolidate_memories
        conversation_text = f"CALL SUMMARY:\n{summary}\n\nTRANSCRIPT:\n" + "\n".join(transcript)
        count = await consolidate_memories(conversation_text, "call", project_id)
        logger.info(f"Consolidated {count} memories for session {session_id}")
    except Exception as e:
        logger.error(f"Memory consolidation failed for session {session_id}: {e}")


async def run_health_score_update():
    from services.health_score_service import update_all_project_scores
    await update_all_project_scores()


async def check_follow_up_reminders():
    from datetime import datetime, timezone, timedelta
    try:
        threshold = datetime.now(timezone.utc) - timedelta(days=5)
        result = supabase.table("projects")\
            .select("id, title, client_name, last_contact_at")\
            .eq("status", "active")\
            .lt("last_contact_at", threshold.isoformat())\
            .execute()

        for project in result.data or []:
            logger.info(f"Follow-up needed for project: {project['title']} (client: {project['client_name']})")
    except Exception as e:
        logger.error(f"Follow-up reminder check failed: {e}")
