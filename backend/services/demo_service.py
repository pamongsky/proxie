import json
import re
from datetime import datetime, timezone
from typing import AsyncGenerator, Optional
from db.supabase import supabase
from services.claude_service import get_client, call_claude_with_caching
from services.knowledge_service import get_or_create_kb_tab, get_images_for_tab
from utils.logger import logger

MODEL = "claude-sonnet-4-6"
DEMO_STAGES = ["Opening", "Technical Walkthrough", "Potential Questions", "Objection Handling", "Closing"]


def _build_kb_context(project_id: str) -> str:
    tabs = ["development", "testing", "deployment", "maintenance", "changelog"]
    parts = []
    for tab in tabs:
        result = supabase.table("knowledge_base").select("content, is_processed").eq(
            "project_id", project_id
        ).eq("tab", tab).execute()
        content = result.data[0]["content"] if result.data else ""

        images = get_images_for_tab(project_id, tab)
        image_descs = [
            img["ai_description"] for img in images
            if img.get("is_processed") and img.get("ai_description")
        ]

        if content or image_descs:
            section = f"### TAB: {tab.upper()}\n{content}"
            if image_descs:
                section += "\n\nGambar:\n" + "\n---\n".join(image_descs)
            parts.append(section)

    return "\n\n".join(parts) if parts else "Knowledge Base masih kosong."


def _calculate_readiness(project_id: str) -> tuple[int, str]:
    tabs = ["development", "testing", "deployment", "maintenance", "changelog"]
    filled_tabs = 0
    total_images = 0

    for tab in tabs:
        result = supabase.table("knowledge_base").select("content").eq(
            "project_id", project_id
        ).eq("tab", tab).execute()
        if result.data and result.data[0].get("content", "").strip():
            filled_tabs += 1

        img_result = supabase.table("knowledge_base_images").select(
            "id", count="exact"
        ).eq("project_id", project_id).eq("tab", tab).eq("is_processed", True).execute()
        total_images += img_result.count or 0

    score = int((filled_tabs / 5) * 70 + min(total_images, 10) * 3)
    score = min(score, 100)

    if score >= 70:
        recommendation = "ready"
    elif score >= 40:
        recommendation = "caution"
    else:
        recommendation = "not_ready"

    return score, recommendation


async def generate_demo_plan_streaming(
    project_id: str,
) -> AsyncGenerator[str, None]:
    project_row = supabase.table("projects").select(
        "title, client_name, description, tech_stack"
    ).eq("id", project_id).execute()
    project = project_row.data[0] if project_row.data else {}

    persona_row = supabase.table("client_persona").select("*").eq(
        "project_id", project_id
    ).execute()
    persona = persona_row.data[0] if persona_row.data else {}

    brain_row = supabase.table("brain").select(
        "identity_text, persona_rules, communication_style"
    ).limit(1).execute()
    brain = brain_row.data[0] if brain_row.data else {}

    kb_context = _build_kb_context(project_id)
    readiness_score, recommendation = _calculate_readiness(project_id)

    system_prompt = (
        f"Kamu adalah AI assistant untuk {brain.get('identity_text', 'seorang developer profesional')[:300]}.\n"
        "Tugasmu adalah membuat Demo Plan yang detail dan praktis untuk membantu pemilik mempresentasikan project kepada client."
    )

    user_message = (
        f"Buat Demo Plan lengkap untuk project berikut:\n\n"
        f"**Project:** {project.get('title', 'Unknown')}\n"
        f"**Client:** {project.get('client_name', 'Unknown')}\n"
        f"**Deskripsi:** {project.get('description', '')}\n"
        f"**Tech Stack:** {', '.join(project.get('tech_stack', []))}\n\n"
        f"**Profil Client:**\n"
        f"- Gaya komunikasi: {persona.get('communication_style', 'belum diketahui')}\n"
        f"- Level teknikal: {persona.get('technical_level', 3)}/5\n"
        f"- Preferensi: {persona.get('format_preference', 'belum diketahui')}\n\n"
        f"**Knowledge Base:**\n{kb_context}\n\n"
        f"**Readiness Score:** {readiness_score}/100 ({recommendation})\n\n"
        "Buat Demo Plan dengan 5 tahap berikut, masing-masing dengan detail yang actionable:\n"
        "1. **Opening** — cara membuka presentasi, poin utama yang harus disampaikan pertama\n"
        "2. **Technical Walkthrough** — urutan fitur yang paling impresif, cara menjelaskan arsitektur\n"
        "3. **Potential Questions** — pertanyaan yang kemungkinan ditanya client + jawaban terbaik\n"
        "4. **Objection Handling** — cara menangani keberatan umum selama demo\n"
        "5. **Closing** — cara menutup demo dan next steps yang harus diusulkan\n\n"
        "Tulis dalam Bahasa Indonesia. Setiap tahap harus spesifik untuk project dan client ini.\n"
        "PENTING: Jangan gunakan em dash (—) sama sekali. Gunakan titik dua (:) atau kalimat baru."
    )

    client = get_client()
    async with client.messages.stream(
        model=MODEL,
        max_tokens=3000,
        system=[{"type": "text", "text": system_prompt, "cache_control": {"type": "ephemeral"}}],
        messages=[{"role": "user", "content": user_message}],
    ) as stream:
        full_text = ""
        async for chunk in stream.text_stream:
            full_text += chunk
            yield chunk

    # Simpan hasil ke database setelah streaming selesai
    await _save_demo_plan(project_id, full_text, readiness_score, recommendation)


async def _save_demo_plan(
    project_id: str,
    full_text: str,
    readiness_score: int,
    recommendation: str,
) -> None:
    stage_pattern = re.compile(
        r"\*\*(\d+\.\s*)?(Opening|Technical Walkthrough|Potential Questions|Objection Handling|Closing)\*\*",
        re.IGNORECASE,
    )
    parts = stage_pattern.split(full_text)

    stages_content: dict[str, str] = {}
    current_stage = "Overview"
    buffer = []

    for part in parts:
        cleaned = part.strip()
        if cleaned in DEMO_STAGES or any(s.lower() in cleaned.lower() for s in DEMO_STAGES):
            for s in DEMO_STAGES:
                if s.lower() in cleaned.lower():
                    if buffer:
                        stages_content[current_stage] = " ".join(buffer).strip()
                    current_stage = s
                    buffer = []
                    break
        elif cleaned and not re.match(r"^\d+\.$", cleaned):
            buffer.append(cleaned)

    if buffer:
        stages_content[current_stage] = " ".join(buffer).strip()

    # Fallback: jika parsing gagal, simpan sebagai satu stage
    if not stages_content or len(stages_content) < 2:
        stages_content = {"Full Plan": full_text}

    rows = []
    for stage, content in stages_content.items():
        if content:
            rows.append({
                "project_id": project_id,
                "stage": stage,
                "content": content,
                "readiness_score": readiness_score,
                "recommendation": recommendation,
            })

    if rows:
        supabase.table("demo_plans").insert(rows).execute()
        logger.info(f"Saved {len(rows)} demo plan stages for project {project_id}")


async def get_latest_demo_plan(project_id: str) -> list[dict]:
    result = supabase.table("demo_plans").select("*").eq(
        "project_id", project_id
    ).order("created_at", desc=True).limit(10).execute()

    if not result.data:
        return []

    latest_time = result.data[0]["created_at"]
    return [r for r in result.data if r["created_at"] == latest_time]


async def get_demo_plan_history(project_id: str) -> list[dict]:
    result = supabase.table("demo_plans").select("*").eq(
        "project_id", project_id
    ).order("created_at", desc=True).execute()
    return result.data or []
