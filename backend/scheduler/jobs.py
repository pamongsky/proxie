from apscheduler.schedulers.asyncio import AsyncIOScheduler
from utils.logger import logger

scheduler = AsyncIOScheduler()


def setup_scheduler():
    from utils.background_tasks import run_health_score_update, check_follow_up_reminders

    scheduler.add_job(
        run_health_score_update,
        trigger="interval",
        hours=1,
        id="health_score_update",
        replace_existing=True,
        misfire_grace_time=300,
        coalesce=True,
        max_instances=1,
    )

    scheduler.add_job(
        check_follow_up_reminders,
        trigger="interval",
        hours=6,
        id="follow_up_reminders",
        replace_existing=True,
        misfire_grace_time=600,
        coalesce=True,
        max_instances=1,
    )

    scheduler.start()
    logger.info("Scheduler started — health score (1h), follow-up reminders (6h)")


def shutdown_scheduler():
    if scheduler.running:
        scheduler.shutdown()
        logger.info("Scheduler stopped")
