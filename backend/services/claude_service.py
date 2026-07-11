import os
import json
import re
import asyncio
from typing import Optional, AsyncGenerator
import anthropic
from dotenv import load_dotenv
from utils.logger import logger
from utils.text_clean import clean_ai_output

load_dotenv()

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")
MODEL = "claude-sonnet-4-6"

_client = None


def get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(api_key=ANTHROPIC_API_KEY)
    return _client


async def call_claude_with_caching(
    system_prompt: str,
    user_message: str,
    max_tokens: int = 1500,
    feature: str = "unknown",
    session_id: str = None,
) -> str:
    client = get_client()
    try:
        response = await client.messages.create(
            model=MODEL,
            max_tokens=max_tokens,
            system=[
                {
                    "type": "text",
                    "text": system_prompt,
                    "cache_control": {"type": "ephemeral"},
                }
            ],
            messages=[{"role": "user", "content": user_message}],
        )
        input_t = response.usage.input_tokens
        output_t = response.usage.output_tokens
        cached_t = getattr(response.usage, "cache_read_input_tokens", 0) or 0
        logger.debug(f"Claude usage — input: {input_t}, output: {output_t}, cached: {cached_t}")

        # Log usage async (tidak block response)
        try:
            from services.usage_service import log_usage
            import asyncio
            asyncio.create_task(log_usage(
                feature=feature, model=MODEL,
                input_tokens=input_t, output_tokens=output_t,
                cached_tokens=cached_t, session_id=session_id,
            ))
        except Exception:
            pass

        return clean_ai_output(response.content[0].text)
    except Exception as e:
        logger.error(f"Claude API error: {e}")
        try:
            from services.usage_service import log_usage
            import asyncio
            asyncio.create_task(log_usage(feature=feature, model=MODEL, is_failed=True))
        except Exception:
            pass
        raise


async def call_claude_vision(
    system_prompt: str,
    user_text: str,
    image_base64: str,
    image_media_type: str = "image/png",
    max_tokens: int = 2000,
    feature: str = "vision",
    session_id: str = None,
) -> str:
    """Claude vision — analyze image + text prompt. Untuk baca coding challenge dari screenshot."""
    client = get_client()
    try:
        response = await client.messages.create(
            model=MODEL,
            max_tokens=max_tokens,
            system=system_prompt,
            messages=[{
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": image_media_type,
                            "data": image_base64,
                        },
                    },
                    {"type": "text", "text": user_text},
                ],
            }],
        )
        input_t = response.usage.input_tokens
        output_t = response.usage.output_tokens
        logger.debug(f"Claude vision usage — input: {input_t}, output: {output_t}")
        try:
            from services.usage_service import log_usage
            asyncio.create_task(log_usage(
                feature=feature, model=MODEL,
                input_tokens=input_t, output_tokens=output_t,
                session_id=session_id,
            ))
        except Exception:
            pass
        return clean_ai_output(response.content[0].text)
    except Exception as e:
        logger.error(f"Claude vision error: {e}")
        raise


async def call_claude_streaming(
    system_prompt: str,
    messages: list,
    max_tokens: int = 2000,
) -> AsyncGenerator[str, None]:
    client = get_client()
    try:
        async with client.messages.stream(
            model=MODEL,
            max_tokens=max_tokens,
            system=[
                {
                    "type": "text",
                    "text": system_prompt,
                    "cache_control": {"type": "ephemeral"},
                }
            ],
            messages=messages,
        ) as stream:
            async for text in stream.text_stream:
                yield text
    except Exception as e:
        logger.error(f"Claude streaming error: {e}")
        raise


def parse_call_session_response(response_text: str) -> dict:
    try:
        return json.loads(response_text)
    except json.JSONDecodeError:
        json_match = re.search(r"\{.*\}", response_text, re.DOTALL)
        if json_match:
            try:
                return json.loads(json_match.group())
            except Exception:
                pass
        return {
            "indonesian": "Maaf, terjadi error dalam memproses respons. Silakan ulangi.",
            "english": "I'm processing that. Could you give me just a moment?",
            "tone_indicator": "neutral",
            "warning": None,
            "needs_input": None,
        }


def parse_json_response(response_text: str) -> list:
    try:
        return json.loads(response_text)
    except json.JSONDecodeError:
        json_match = re.search(r"\[.*\]", response_text, re.DOTALL)
        if json_match:
            try:
                return json.loads(json_match.group())
            except Exception:
                pass
        return []


async def keep_cache_alive(session_id: str, system_prompt: str, is_active_fn):
    while await is_active_fn(session_id):
        await asyncio.sleep(240)  # 4 menit
        try:
            await call_claude_with_caching(
                system_prompt=system_prompt,
                user_message="[system: keepalive]",
                max_tokens=1,
            )
            logger.debug(f"Cache keepalive sent for session {session_id}")
        except Exception as e:
            logger.warning(f"Cache keepalive failed: {e}")


async def generate_summary(transcript: list) -> str:
    transcript_text = "\n".join([f"Client: {line}" for line in transcript])
    system = "You are summarizing a client call transcript. Be concise and structured."
    user = f"""Summarize this call transcript in Indonesian. Include:
1. Topik yang dibahas
2. Keputusan yang dibuat
3. Action items untuk developer
4. Pertanyaan yang belum terjawab
5. Hal penting yang disebutkan client

TRANSCRIPT:
{transcript_text}"""
    try:
        return await call_claude_with_caching(system, user, max_tokens=1000)
    except Exception as e:
        logger.error(f"Failed to generate summary: {e}")
        return ""


async def generate_follow_up_email(summary: str, project: dict) -> str:
    system = "You are writing a professional follow-up email after a client call."
    user = f"""Write a professional follow-up email in English based on this call summary.

Project: {project.get("title")}
Client: {project.get("client_name")}

CALL SUMMARY:
{summary}

The email should include:
- Thank you for the call
- Summary of what was discussed and agreed
- Action items with timelines
- Next steps expected from client (if any)

Keep it professional and concise."""
    try:
        return await call_claude_with_caching(system, user, max_tokens=800)
    except Exception as e:
        logger.error(f"Failed to generate follow-up email: {e}")
        return ""


async def extract_memories_from_text(conversation_text: str, context_type: str) -> list:
    from services.prompt_builder import build_memory_extraction_prompt
    prompt = build_memory_extraction_prompt(conversation_text, context_type)
    try:
        response = await call_claude_with_caching(
            "You are extracting insights from conversations.",
            prompt,
            max_tokens=1500,
        )
        return parse_json_response(response)
    except Exception as e:
        logger.error(f"Failed to extract memories: {e}")
        return []


async def generate_pre_call_briefing(system: str, user: str) -> str:
    try:
        return await call_claude_with_caching(system, user, max_tokens=1500)
    except Exception as e:
        logger.error(f"Failed to generate pre-call briefing: {e}")
        return "Gagal generate briefing. Silakan coba lagi."


async def generate_proposal(system: str, user: str) -> str:
    try:
        return await call_claude_with_caching(system, user, max_tokens=3000)
    except Exception as e:
        logger.error(f"Failed to generate proposal: {e}")
        return ""


async def generate_debrief(project: dict, call_summaries: list) -> str:
    summaries_text = "\n\n".join(call_summaries) if call_summaries else "No call history."
    system = "You are generating a post-project analysis for a freelancer."
    user = f"""Generate a comprehensive post-project debrief in Indonesian for:

Project: {project.get("title")}
Client: {project.get("client_name")}

CALL HISTORY SUMMARIES:
{summaries_text}

Include:
1. Apa yang berjalan dengan baik
2. Apa yang bermasalah
3. Pelajaran untuk project serupa
4. Analisis karakter client
5. Akurasi estimasi awal
6. Rekomendasi untuk masa depan

PENTING: Jangan gunakan em dash (—) sama sekali. Gunakan titik dua (:) atau kalimat baru."""
    try:
        return await call_claude_with_caching(system, user, max_tokens=2000)
    except Exception as e:
        logger.error(f"Failed to generate debrief: {e}")
        return ""


async def analyze_project_input(raw_input: str) -> dict:
    system = "You extract structured project information from raw text."
    user = f"""Extract project information from the following text. Return ONLY valid JSON.

TEXT:
{raw_input}

Return JSON with these fields:
{{
  "title": "project name",
  "client_name": "client or company name",
  "description": "full project description — copy the original requirements text as completely as possible, do not summarize or truncate",
  "tech_stack": ["list", "of", "technologies"],
  "rate": null or number,
  "currency": "USD",
  "deadline": null or "date string",
  "notes": "any other important info not covered above"
}}

Return ONLY the JSON, no other text."""
    try:
        response = await call_claude_with_caching(system, user, max_tokens=8192)
        result = json.loads(response)
        return result
    except Exception as e:
        logger.error(f"Failed to analyze project input: {e}")
        return {
            "title": "Unknown Project",
            "client_name": "Unknown Client",
            "description": raw_input,
            "tech_stack": [],
            "rate": None,
            "currency": "USD",
            "deadline": None,
            "notes": "",
        }
