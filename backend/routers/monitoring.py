from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from services.usage_service import get_usage_summary, check_budget_alert
from db.supabase import supabase
from utils.logger import logger
import asyncio

router = APIRouter(prefix="/monitoring", tags=["monitoring"])


@router.get("/usage", response_model=dict)
async def get_usage(days: int = 30):
    """Ambil AI usage summary untuk N hari terakhir."""
    try:
        return await get_usage_summary(days)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/budget", response_model=dict)
async def get_budget_status():
    """Cek status budget dan alert."""
    try:
        return await check_budget_alert()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class BudgetUpdateRequest(BaseModel):
    daily_limit_usd: Optional[float] = None
    monthly_limit_usd: Optional[float] = None
    alert_threshold_percent: Optional[int] = None
    hard_limit_action: Optional[str] = None


@router.put("/budget", response_model=dict)
async def update_budget(body: BudgetUpdateRequest):
    """Update budget settings."""
    try:
        update_data = body.model_dump(exclude_none=True)
        if not update_data:
            raise HTTPException(status_code=400, detail="No data to update")

        result = await asyncio.to_thread(
            lambda: supabase.table("ai_budget_settings")
            .update(update_data)
            .neq("id", "00000000-0000-0000-0000-000000000000")
            .execute()
        )
        return result.data[0] if result.data else {}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/waste", response_model=dict)
async def detect_waste(days: int = 7):
    """Deteksi pattern pemborosan dari usage logs."""
    try:
        summary = await get_usage_summary(days)
        if "error" in summary:
            return {"waste_patterns": [], "recommendations": []}

        waste_patterns = []
        recommendations = []

        by_feature = summary.get("by_feature", {})
        total_cost = summary.get("total_cost_usd", 0)
        total_requests = summary.get("total_requests", 0)
        failed = summary.get("failed_requests", 0)

        # Pattern 1: Failed requests tinggi
        if total_requests > 0 and failed / total_requests > 0.1:
            pct = round(failed / total_requests * 100)
            waste_patterns.append({
                "type": "high_failure_rate",
                "severity": "high",
                "message": f"{pct}% dari {total_requests} request gagal — token terbuang sia-sia",
                "impact_usd": round(total_cost * (failed / total_requests), 4),
            })
            recommendations.append("Cek error logs dan fix root cause kegagalan API calls")

        # Pattern 2: call_suggestion dominan (> 70% dari total cost)
        call_cost = by_feature.get("call_suggestion", {}).get("cost_usd", 0)
        if total_cost > 0 and call_cost / total_cost > 0.7:
            waste_patterns.append({
                "type": "call_suggestion_dominant",
                "severity": "medium",
                "message": f"Call suggestion memakai {round(call_cost/total_cost*100)}% dari total cost",
                "impact_usd": round(call_cost * 0.4, 4),
            })
            recommendations.append("Naikkan silence detection threshold dari 2s ke 3s untuk kurangi request")

        # Pattern 3: Terlalu banyak request per hari
        daily = summary.get("daily", {})
        if daily:
            max_daily_req = max(v["requests"] for v in daily.values())
            if max_daily_req > 200:
                waste_patterns.append({
                    "type": "high_request_volume",
                    "severity": "medium",
                    "message": f"Hari terbanyak ada {max_daily_req} requests — kemungkinan ada loop atau testing berlebihan",
                    "impact_usd": 0,
                })
                recommendations.append("Cek apakah ada request yang loop atau testing intensif yang tidak perlu")

        # Pattern 4: Groq tidak dipakai (semua Claude)
        by_model = summary.get("by_model", {})
        groq_req = sum(v["requests"] for k, v in by_model.items() if "llama" in k or "groq" in k.lower())
        claude_req = sum(v["requests"] for k, v in by_model.items() if "claude" in k)
        if claude_req > 0 and groq_req == 0 and total_requests > 10:
            waste_patterns.append({
                "type": "groq_not_used",
                "severity": "medium",
                "message": "Groq tidak dipakai sama sekali — background jobs mungkin masih pakai Claude",
                "impact_usd": round(total_cost * 0.4, 4),
            })
            recommendations.append("Pastikan GROQ_API_KEY sudah diset di .env dan background jobs sudah dimigrate ke Groq")

        return {
            "period_days": days,
            "total_cost_usd": total_cost,
            "total_requests": total_requests,
            "waste_patterns": waste_patterns,
            "recommendations": recommendations,
            "potential_savings_usd": round(sum(p.get("impact_usd", 0) for p in waste_patterns), 4),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
