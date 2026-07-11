import os
import uuid
from datetime import datetime, timezone
from typing import Optional
from db.supabase import supabase
from services.memory_service import save_memory
from services.claude_service import get_client
from utils.logger import logger

MODEL = "claude-sonnet-4-6"
BUCKET = "knowledge-images"
MAX_IMAGES_PER_TAB = 20


async def get_or_create_kb_tab(project_id: str, tab: str) -> dict:
    result = supabase.table("knowledge_base").select("*").eq(
        "project_id", project_id
    ).eq("tab", tab).execute()

    if result.data:
        return result.data[0]

    insert = supabase.table("knowledge_base").insert({
        "project_id": project_id,
        "tab": tab,
        "content": "",
        "is_processed": False,
    }).execute()
    return insert.data[0]


async def get_all_kb_tabs(project_id: str) -> list[dict]:
    tabs = ["development", "testing", "deployment", "maintenance", "changelog"]
    result = []
    for tab in tabs:
        kb = await get_or_create_kb_tab(project_id, tab)
        images = get_images_for_tab(project_id, tab)
        kb["images"] = images
        kb["image_count"] = len(images)
        result.append(kb)
    return result


def get_images_for_tab(project_id: str, tab: str) -> list[dict]:
    result = supabase.table("knowledge_base_images").select("*").eq(
        "project_id", project_id
    ).eq("tab", tab).order("display_order").execute()
    return result.data or []


async def update_kb_content(project_id: str, tab: str, content: str) -> dict:
    kb = await get_or_create_kb_tab(project_id, tab)
    result = supabase.table("knowledge_base").update({
        "content": content,
        "is_processed": False,
    }).eq("id", kb["id"]).execute()
    return result.data[0]


async def get_image_count(project_id: str, tab: str) -> int:
    result = supabase.table("knowledge_base_images").select(
        "id", count="exact"
    ).eq("project_id", project_id).eq("tab", tab).execute()
    return result.count or 0


async def upload_kb_image(
    project_id: str,
    tab: str,
    file_bytes: bytes,
    filename: str,
    content_type: str,
) -> dict:
    count = await get_image_count(project_id, tab)
    if count >= MAX_IMAGES_PER_TAB:
        raise ValueError(f"Slot penuh — tab {tab} sudah memiliki {MAX_IMAGES_PER_TAB} gambar. Hapus gambar lama dulu.")

    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    storage_path = f"{project_id}/{tab}/{uuid.uuid4()}.{ext}"

    supabase.storage.from_(BUCKET).upload(
        storage_path,
        file_bytes,
        {"content-type": content_type},
    )

    public_url = supabase.storage.from_(BUCKET).get_public_url(storage_path)

    existing = supabase.table("knowledge_base_images").select(
        "display_order"
    ).eq("project_id", project_id).eq("tab", tab).order(
        "display_order", desc=True
    ).limit(1).execute()

    next_order = (existing.data[0]["display_order"] + 1) if existing.data else 0

    result = supabase.table("knowledge_base_images").insert({
        "project_id": project_id,
        "tab": tab,
        "image_url": public_url,
        "filename": filename,
        "ai_description": "",
        "is_processed": False,
        "display_order": next_order,
    }).execute()

    return result.data[0]


async def delete_kb_image(image_id: str) -> bool:
    row = supabase.table("knowledge_base_images").select("*").eq(
        "id", image_id
    ).execute()
    if not row.data:
        return False

    image = row.data[0]

    # Jika sudah ada deskripsi, simpan ke konten KB tab sebelum dihapus
    if image.get("ai_description"):
        date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        kb = await get_or_create_kb_tab(image["project_id"], image["tab"])
        old_content = kb.get("content", "")
        deleted_note = f"[DELETED IMAGE - {date_str} - {image['filename']}]: {image['ai_description']}\n\n"
        supabase.table("knowledge_base").update({
            "content": deleted_note + old_content,
            "is_processed": False,
        }).eq("id", kb["id"]).execute()

    # Hapus dari storage
    url = image["image_url"]
    # Ekstrak path dari URL Supabase Storage
    if f"/object/public/{BUCKET}/" in url:
        storage_path = url.split(f"/object/public/{BUCKET}/")[-1]
        try:
            supabase.storage.from_(BUCKET).remove([storage_path])
        except Exception as e:
            logger.warning(f"Could not delete from storage: {e}")

    supabase.table("knowledge_base_images").delete().eq("id", image_id).execute()
    return True


async def analyze_image_with_vision(image_id: str, project_id: str, tab: str) -> dict:
    row = supabase.table("knowledge_base_images").select("*").eq(
        "id", image_id
    ).execute()
    if not row.data:
        raise ValueError("Image not found")

    image = row.data[0]
    image_url = image["image_url"]

    client = get_client()

    project_row = supabase.table("projects").select(
        "title, description, tech_stack"
    ).eq("id", project_id).execute()
    project_info = project_row.data[0] if project_row.data else {}

    prompt = (
        f"Kamu sedang menganalisis gambar untuk Knowledge Base project '{project_info.get('title', 'Unknown')}' "
        f"(tech stack: {', '.join(project_info.get('tech_stack', []))}).\n"
        f"Tab: {tab}\n\n"
        "Berikan deskripsi teknikal yang detail dan actionable tentang apa yang ada di gambar ini. "
        "Fokus pada: komponen UI, alur data, arsitektur, struktur kode, atau informasi teknikal lainnya. "
        "Tulis dalam Bahasa Indonesia, padat dan jelas, minimal 3-5 kalimat."
    )

    response = await client.messages.create(
        model=MODEL,
        max_tokens=500,
        messages=[{
            "role": "user",
            "content": [
                {
                    "type": "image",
                    "source": {"type": "url", "url": image_url},
                },
                {"type": "text", "text": prompt},
            ],
        }],
    )

    new_description = response.content[0].text
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    existing_desc = image.get("ai_description", "")
    if existing_desc:
        final_description = f"[UPDATE - {date_str}]: {new_description}\n\n{existing_desc}"
    else:
        final_description = new_description

    updated = supabase.table("knowledge_base_images").update({
        "ai_description": final_description,
        "is_processed": True,
    }).eq("id", image_id).execute()

    return updated.data[0]


async def process_tab_to_memories(project_id: str, tab: str) -> int:
    kb = await get_or_create_kb_tab(project_id, tab)
    images = get_images_for_tab(project_id, tab)

    processed_descriptions = [
        img["ai_description"] for img in images
        if img.get("is_processed") and img.get("ai_description")
    ]

    content_parts = []
    if kb.get("content"):
        content_parts.append(f"=== Konten Tab {tab.upper()} ===\n{kb['content']}")
    if processed_descriptions:
        content_parts.append(
            "=== Deskripsi Gambar ===\n" + "\n\n".join(processed_descriptions)
        )

    if not content_parts:
        logger.info(f"Tab {tab} kosong, tidak ada yang diproses")
        return 0

    combined = "\n\n".join(content_parts)

    from services.groq_service import groq_complete
    import json, re
    system_prompt = "Kamu adalah AI yang mengekstrak insight teknikal dari dokumentasi project. Selalu respond dengan JSON array yang valid."
    user_message = (
        f"Ekstrak 5-8 insight teknikal yang paling penting dan actionable dari Knowledge Base tab '{tab}' berikut:\n\n"
        f"{combined}\n\n"
        "Format output sebagai list JSON:\n"
        '[{"content": "insight dalam bahasa Indonesia", "importance_score": 0.7}, ...]\n'
        "Tulis setiap insight dalam satu kalimat yang jelas dan spesifik. Output HANYA JSON array."
    )

    try:
        response_text = await groq_complete(system_prompt, user_message, max_tokens=1000, feature="knowledge_insights")
        try:
            insights = json.loads(response_text)
        except json.JSONDecodeError:
            json_match = re.search(r"\[.*\]", response_text, re.DOTALL)
            insights = json.loads(json_match.group()) if json_match else []
    except Exception:
        # Fallback ke Claude
        from services.claude_service import call_claude_with_caching, parse_json_response
        response_text = await call_claude_with_caching(system_prompt, user_message, max_tokens=1000)
        insights = parse_json_response(response_text)

    saved = 0
    for insight in insights:
        content = insight.get("content", "")
        if not content:
            continue
        memory_id = await save_memory(
            content=content,
            context_type="knowledge",
            importance_score=insight.get("importance_score", 0.7),
            project_id=project_id,
        )
        if memory_id:
            saved += 1

    supabase.table("knowledge_base").update({
        "is_processed": True,
    }).eq("id", kb["id"]).execute()

    logger.info(f"Processed tab {tab}: saved {saved} memories")
    return saved
