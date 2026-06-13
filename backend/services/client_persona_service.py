from typing import Optional
from db.supabase import supabase
from utils.logger import logger


async def get_or_create_persona(project_id: str) -> dict:
    try:
        result = supabase.table("client_persona").select("*").eq("project_id", project_id).execute()
        if result.data:
            return result.data[0]

        # Buat persona baru jika belum ada
        new_persona = supabase.table("client_persona").insert({
            "project_id": project_id,
            "communication_style": "",
            "preferences": [],
            "pain_points": [],
            "red_flags_history": [],
            "technical_level": 3,
            "negotiation_pattern": "",
            "format_preference": "",
            "additional_notes": "",
        }).execute()
        return new_persona.data[0] if new_persona.data else {}
    except Exception as e:
        logger.error(f"Failed to get/create persona for project {project_id}: {e}")
        return {}


async def update_persona_from_session(project_id: str, session_summary: str, warnings: list):
    try:
        persona = await get_or_create_persona(project_id)
        if not persona:
            return

        red_flags = [w for w in warnings if w.get("warning_type") == "red_flag"]
        if red_flags:
            existing_flags = persona.get("red_flags_history", [])
            for flag in red_flags:
                existing_flags.append({
                    "type": flag.get("warning_type"),
                    "description": flag.get("message"),
                    "detected_at": flag.get("created_at"),
                })
            supabase.table("client_persona").update({
                "red_flags_history": existing_flags
            }).eq("project_id", project_id).execute()

        logger.info(f"Updated client persona for project {project_id}")
    except Exception as e:
        logger.error(f"Failed to update persona for project {project_id}: {e}")
