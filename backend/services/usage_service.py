"""
AI Usage Tracking Service
Catat semua AI API calls untuk monitoring dan budget control.
"""
import asyncio
from typing import Optional
from db.supabase import supabase
from utils.logger import logger

# Pricing per 1M tokens (USD)
PRICING = {
    "claude-sonnet-4-6": {"input": 3.00, "output": 15.00, "cached": 0.30},
    "llama-3.3-70b-versatile": {"input": 0.00, "output": 0.00, "cached": 0.00},  # Groq free
    "whisper-large-v3-turbo": {"input": 0.00, "output": 0.00, "cached": 0.00},   # Groq free
}


def calculate_cost(model: str, input_tokens: int, output_tokens: int, cached_tokens: int = 0) -> float:
    pricing = PRICING.get(model, {"input": 0.0, "output": 0.0, "cached": 0.0})
    input_cost = (input_tokens / 1_000_000) * pricing["input"]
    output_cost = (output_tokens / 1_000_000) * pricing["output"]
    cached_cost = (cached_tokens / 1_000_000) * pricing["cached"]
    return round(input_cost + output_cost + cached_cost, 6)


async def log_usage(
    feature: str,
    model: str,
    input_tokens: int = 0,
    output_tokens: int = 0,
    cached_tokens: int = 0,
    is_failed: bool = False,
    session_id: Optional[str] = None,
):
    """Log satu AI API call ke database."""
    cost = calculate_cost(model, input_tokens, output_tokens, cached_tokens)
    try:
        await asyncio.to_thread(
            lambda: supabase.table("ai_usage_logs").insert({
                "feature": feature,
                "model": model,
                "input_tokens": input_tokens,
                "output_tokens": output_tokens,
                "cached_tokens": cached_tokens,
                "cost_usd": cost,
                "is_failed": is_failed,
                "session_id": session_id,
            }).execute()
        )
    except Exception as e:
        logger.warning(f"Failed to log AI usage: {e}")


async def get_usage_summary(days: int = 30) -> dict:
    """Ambil summary usage untuk N hari terakhir."""
    try:
        from datetime import datetime, timezone, timedelta
        since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()

        result = await asyncio.to_thread(
            lambda: supabase.table("ai_usage_logs")
            .select("feature, model, input_tokens, output_tokens, cached_tokens, cost_usd, is_failed, created_at")
            .gte("created_at", since)
            .order("created_at", desc=True)
            .execute()
        )

        logs = result.data or []
        total_cost = sum(float(r.get("cost_usd", 0)) for r in logs)
        total_input = sum(r.get("input_tokens", 0) for r in logs)
        total_output = sum(r.get("output_tokens", 0) for r in logs)
        total_cached = sum(r.get("cached_tokens", 0) for r in logs)
        total_requests = len(logs)
        failed_requests = sum(1 for r in logs if r.get("is_failed"))

        # Per feature breakdown
        by_feature: dict = {}
        for r in logs:
            f = r.get("feature", "unknown")
            if f not in by_feature:
                by_feature[f] = {"requests": 0, "cost_usd": 0.0, "input_tokens": 0, "output_tokens": 0}
            by_feature[f]["requests"] += 1
            by_feature[f]["cost_usd"] += float(r.get("cost_usd", 0))
            by_feature[f]["input_tokens"] += r.get("input_tokens", 0)
            by_feature[f]["output_tokens"] += r.get("output_tokens", 0)

        # Per model breakdown
        by_model: dict = {}
        for r in logs:
            m = r.get("model", "unknown")
            if m not in by_model:
                by_model[m] = {"requests": 0, "cost_usd": 0.0}
            by_model[m]["requests"] += 1
            by_model[m]["cost_usd"] += float(r.get("cost_usd", 0))

        # Daily usage (last 7 days)
        daily: dict = {}
        for r in logs:
            day = r.get("created_at", "")[:10]
            if day not in daily:
                daily[day] = {"requests": 0, "cost_usd": 0.0}
            daily[day]["requests"] += 1
            daily[day]["cost_usd"] += float(r.get("cost_usd", 0))

        return {
            "period_days": days,
            "total_cost_usd": round(total_cost, 4),
            "total_requests": total_requests,
            "failed_requests": failed_requests,
            "total_input_tokens": total_input,
            "total_output_tokens": total_output,
            "total_cached_tokens": total_cached,
            "by_feature": by_feature,
            "by_model": by_model,
            "daily": daily,
        }
    except Exception as e:
        logger.error(f"Failed to get usage summary: {e}")
        return {"error": str(e)}


async def check_budget_alert() -> dict:
    """Cek apakah usage sudah mendekati/melebihi budget."""
    try:
        from datetime import datetime, timezone, timedelta

        # Ambil budget settings
        budget_result = await asyncio.to_thread(
            lambda: supabase.table("ai_budget_settings").select("*").limit(1).execute()
        )
        if not budget_result.data:
            return {"alert": False}

        budget = budget_result.data[0]
        daily_limit = float(budget.get("daily_limit_usd", 5.0))
        monthly_limit = float(budget.get("monthly_limit_usd", 50.0))
        threshold = budget.get("alert_threshold_percent", 80) / 100

        # Today usage
        today = datetime.now(timezone.utc).date().isoformat()
        today_result = await asyncio.to_thread(
            lambda: supabase.table("ai_usage_logs")
            .select("cost_usd")
            .gte("created_at", today + "T00:00:00Z")
            .execute()
        )
        today_cost = sum(float(r.get("cost_usd", 0)) for r in (today_result.data or []))

        # This month usage
        month_start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0).isoformat()
        month_result = await asyncio.to_thread(
            lambda: supabase.table("ai_usage_logs")
            .select("cost_usd")
            .gte("created_at", month_start)
            .execute()
        )
        month_cost = sum(float(r.get("cost_usd", 0)) for r in (month_result.data or []))

        alerts = []
        if daily_limit > 0 and today_cost >= daily_limit * threshold:
            pct = round(today_cost / daily_limit * 100)
            alerts.append({
                "type": "daily",
                "message": f"Usage hari ini ${today_cost:.3f} dari limit ${daily_limit:.2f} ({pct}%)",
                "exceeded": today_cost >= daily_limit,
            })

        if monthly_limit > 0 and month_cost >= monthly_limit * threshold:
            pct = round(month_cost / monthly_limit * 100)
            alerts.append({
                "type": "monthly",
                "message": f"Usage bulan ini ${month_cost:.3f} dari limit ${monthly_limit:.2f} ({pct}%)",
                "exceeded": month_cost >= monthly_limit,
            })

        return {
            "alert": len(alerts) > 0,
            "alerts": alerts,
            "today_cost": round(today_cost, 4),
            "month_cost": round(month_cost, 4),
            "daily_limit": daily_limit,
            "monthly_limit": monthly_limit,
        }
    except Exception as e:
        logger.error(f"Budget check failed: {e}")
        return {"alert": False}
