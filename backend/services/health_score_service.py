import asyncio
from datetime import datetime, timezone
from db.supabase import supabase
from utils.logger import logger


def calculate_health_score(project: dict, warnings: list, milestones: list) -> int:
    score = 100

    deadline = project.get("deadline")
    if deadline:
        try:
            if isinstance(deadline, str):
                deadline_dt = datetime.fromisoformat(deadline.replace("Z", "+00:00"))
            else:
                deadline_dt = deadline
            now = datetime.now(timezone.utc)
            days_left = (deadline_dt - now).days
            if days_left < 0:
                score -= 30
            elif days_left < 7:
                score -= 20
            elif days_left < 14:
                score -= 10
        except Exception:
            pass

    last_contact = project.get("last_contact_at")
    if last_contact:
        try:
            if isinstance(last_contact, str):
                last_contact_dt = datetime.fromisoformat(last_contact.replace("Z", "+00:00"))
            else:
                last_contact_dt = last_contact
            now = datetime.now(timezone.utc)
            days_since = (now - last_contact_dt).days
            if days_since > 14:
                score -= 15
            elif days_since > 7:
                score -= 7
        except Exception:
            pass

    red_flags = [w for w in warnings if w.get("warning_type") == "red_flag"]
    scope_creeps = [w for w in warnings if w.get("warning_type") == "scope_creep"]
    score -= len(red_flags) * 10
    score -= len(scope_creeps) * 5

    overdue = [m for m in milestones if m.get("status") == "overdue"]
    score -= len(overdue) * 8

    return max(0, min(100, score))


async def update_project_health_score(project_id: str):
    try:
        # Fetch semua data secara parallel
        project_result, warnings_result, milestones_result = await asyncio.gather(
            asyncio.to_thread(
                lambda: supabase.table("projects")
                .select("id, deadline, last_contact_at, health_score")
                .eq("id", project_id).single().execute()
            ),
            asyncio.to_thread(
                lambda: supabase.table("call_warnings")
                .select("warning_type").eq("project_id", project_id).execute()
            ),
            asyncio.to_thread(
                lambda: supabase.table("project_milestones")
                .select("status").eq("project_id", project_id).execute()
            ),
        )

        project = project_result.data
        warnings = warnings_result.data or []
        milestones = milestones_result.data or []

        score = calculate_health_score(project, warnings, milestones)

        # Skip update kalau score tidak berubah
        if project.get("health_score") == score:
            return

        await asyncio.to_thread(
            lambda: supabase.table("projects").update({"health_score": score}).eq("id", project_id).execute()
        )
        logger.debug(f"Updated health score for project {project_id}: {score}")
    except Exception as e:
        logger.error(f"Failed to update health score for {project_id}: {e}")


async def update_all_project_scores():
    try:
        result = await asyncio.to_thread(
            lambda: supabase.table("projects").select("id").in_("status", ["active", "on_hold"]).execute()
        )
        projects = result.data or []
        if not projects:
            return

        # Update semua project secara parallel (max 10 concurrent)
        semaphore = asyncio.Semaphore(10)

        async def update_with_limit(project_id: str):
            async with semaphore:
                await update_project_health_score(project_id)

        await asyncio.gather(*[update_with_limit(p["id"]) for p in projects])
        logger.info(f"Updated health scores for {len(projects)} projects")
    except Exception as e:
        logger.error(f"Failed to update all health scores: {e}")
