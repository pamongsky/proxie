from typing import Optional
from db.supabase import supabase
from utils.logger import logger


def parse_warning_from_claude_response(response: dict) -> Optional[dict]:
    warning = response.get("warning")
    if not warning:
        return None
    required = ["type", "message", "strategy"]
    if not all(k in warning for k in required):
        return None
    return warning


async def save_warning(
    session_id: str,
    project_id: str,
    warning_type: str,
    message: str,
    strategy: str,
    transcript_snippet: Optional[str] = None,
) -> Optional[str]:
    try:
        result = supabase.table("call_warnings").insert({
            "session_id": session_id,
            "project_id": project_id,
            "warning_type": warning_type,
            "message": message,
            "strategy": strategy,
            "transcript_snippet": transcript_snippet,
        }).execute()
        return result.data[0]["id"] if result.data else None
    except Exception as e:
        logger.error(f"Failed to save warning: {e}")
        return None


async def get_warnings_for_project(project_id: str) -> list:
    try:
        result = supabase.table("call_warnings")\
            .select("*")\
            .eq("project_id", project_id)\
            .order("created_at", desc=True)\
            .execute()
        return result.data or []
    except Exception as e:
        logger.error(f"Failed to get warnings: {e}")
        return []
