import os
from groq import AsyncGroq
from dotenv import load_dotenv
from utils.logger import logger
from utils.text_clean import clean_ai_output

load_dotenv()

# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# MULTI-API KEY SETUP (for auto-fallback on rate limits)
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

# Load multiple Groq API keys from .env
GROQ_API_KEYS = [
    os.getenv("GROQ_API_KEY_1"),
    os.getenv("GROQ_API_KEY_2"),
    os.getenv("GROQ_API_KEY_3"),
]

# Filter out None/empty keys
GROQ_API_KEYS = [key for key in GROQ_API_KEYS if key and key.strip()]

# Legacy fallback - use single key if multi-key not configured
if not GROQ_API_KEYS:
    legacy_key = os.getenv("GROQ_API_KEY")
    if legacy_key:
        GROQ_API_KEYS = [legacy_key]
        logger.info("Using legacy GROQ_API_KEY (single key mode)")
    else:
        logger.warning("No Groq API keys configured!")

if GROQ_API_KEYS:
    logger.info(f"Groq multi-key initialized: {len(GROQ_API_KEYS)} key(s) available")

HUMANIZER_MODEL = "llama-3.3-70b-versatile"
BACKGROUND_MODEL = "llama-3.3-70b-versatile"

# Round-robin index for load balancing
_current_key_index = 0
_clients = {}


def get_next_groq_client() -> tuple:
    """
    Get next Groq client using round-robin strategy.
    Returns: (client, key_index)
    """
    global _current_key_index
    
    if not GROQ_API_KEYS:
        raise ValueError("No Groq API keys configured")
    
    # Get current key
    key_index = _current_key_index
    api_key = GROQ_API_KEYS[key_index]
    
    # Create client if not exists
    if key_index not in _clients:
        _clients[key_index] = AsyncGroq(api_key=api_key)
    
    # Move to next key for next request (round-robin)
    _current_key_index = (key_index + 1) % len(GROQ_API_KEYS)
    
    return _clients[key_index], key_index


def get_groq_client() -> AsyncGroq:
    """Legacy function - get first available client."""
    client, _ = get_next_groq_client()
    return client


def is_groq_available() -> bool:
    return len(GROQ_API_KEYS) > 0


async def call_groq_with_fallback(
    messages: list,
    model: str = BACKGROUND_MODEL,
    max_tokens: int = 2000,
    temperature: float = 0.5,
    response_format: dict = None,
    feature: str = "groq_generic",
    session_id: str = None,
) -> str:
    """
    Call Groq with auto-fallback to other API keys on rate limit (429 error).
    
    Strategy:
    1. Try with current key (round-robin)
    2. If 429 (rate limit) -> Try all other keys
    3. If all keys exhausted -> Raise error
    
    Returns: Response content
    Raises: Exception if all keys fail
    """
    
    if not GROQ_API_KEYS:
        raise ValueError("No Groq API keys configured")
    
    # Track which keys we've tried
    tried_keys = set()
    last_error = None
    
    # Try with current key first (round-robin)
    client, key_index = get_next_groq_client()
    tried_keys.add(key_index)
    
    try:
        kwargs = {
            "model": model,
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": temperature,
        }
        if response_format:
            kwargs["response_format"] = response_format
            
        response = await client.chat.completions.create(**kwargs)
        logger.debug(f"✅ Groq success with API key #{key_index + 1}")
        
        # Log usage to monitoring
        try:
            from services.usage_service import log_usage
            import asyncio
            asyncio.create_task(log_usage(
                feature=feature,
                model=model,
                input_tokens=response.usage.prompt_tokens,
                output_tokens=response.usage.completion_tokens,
                cached_tokens=0,  # Groq doesn't have caching
                session_id=session_id,
            ))
        except Exception as log_error:
            logger.warning(f"Failed to log Groq usage: {log_error}")
        
        return response.choices[0].message.content
        
    except Exception as e:
        error_msg = str(e).lower()
        
        # Check if rate limit error (429)
        if "429" in error_msg or "rate" in error_msg or "limit" in error_msg:
            logger.warning(f"⚠️ Groq API key #{key_index + 1} hit rate limit, trying fallback...")
            last_error = e
            
            # Try all other keys
            for fallback_index in range(len(GROQ_API_KEYS)):
                if fallback_index in tried_keys:
                    continue
                
                tried_keys.add(fallback_index)
                fallback_client = _clients.get(fallback_index)
                
                if not fallback_client:
                    fallback_client = AsyncGroq(api_key=GROQ_API_KEYS[fallback_index])
                    _clients[fallback_index] = fallback_client
                
                try:
                    response = await fallback_client.chat.completions.create(**kwargs)
                    logger.info(f"✅ Groq fallback success with API key #{fallback_index + 1}")
                    
                    # Log usage to monitoring
                    try:
                        from services.usage_service import log_usage
                        import asyncio
                        asyncio.create_task(log_usage(
                            feature=feature,
                            model=model,
                            input_tokens=response.usage.prompt_tokens,
                            output_tokens=response.usage.completion_tokens,
                            cached_tokens=0,
                            session_id=session_id,
                        ))
                    except Exception as log_error:
                        logger.warning(f"Failed to log Groq usage: {log_error}")
                    
                    return response.choices[0].message.content
                    
                except Exception as fallback_error:
                    fallback_error_msg = str(fallback_error).lower()
                    if "429" in fallback_error_msg or "rate" in fallback_error_msg:
                        logger.warning(f"⚠️ Groq API key #{fallback_index + 1} also rate limited")
                    else:
                        logger.warning(f"⚠️ Groq API key #{fallback_index + 1} failed: {fallback_error}")
                    last_error = fallback_error
                    continue
            
            # All keys failed
            logger.error(f"❌ All {len(GROQ_API_KEYS)} Groq API key(s) exhausted!")
            raise Exception(f"All Groq API keys exhausted: {last_error}")
        
        else:
            # Not rate limit error, raise immediately
            logger.error(f"❌ Groq API error (not rate limit): {e}")
            raise


# ─────────────────────────────────────────────
# HUMANIZER — ubah output Claude jadi spoken natural language
# ─────────────────────────────────────────────

HUMANIZER_SYSTEM_EN = """You are a speech coach humanizer. You receive a technically accurate answer and your job is to make it sound like a real, confident, experienced developer speaking naturally in an interview or client call.

WHAT YOU CAN DO:
- Add natural speaking fillers and transitions ("so", "basically", "right", "and then")
- Add confidence expressions ("from my experience", "I'm comfortable with this", "what I typically do")
- Add slight natural hesitation where appropriate ("let me think... right, so")
- Restructure sentences to sound spoken, not written
- Add natural connectors between ideas
- Make the delivery feel warm and human, not robotic

WHAT YOU CANNOT DO:
- Change any facts, numbers, or technical details
- Remove any technical points from the original
- Add new claims, recommendations, or information not in the original
- Change technology names or specific terminology

SPEECH FORMAT RULES:
- No contractions: write "I would" not "I'd", "do not" not "don't", "I have" not "I've"
- Code symbols to spoken words: s[::-1] → "s with a reverse slice", {} → "curly braces"
- Big O notation: say descriptive name first then notation → "linear time, O of n"
- Numbers to spoken form: 3x → "three times", ~5s → "around five seconds", 1M → "a million"
- Measurements always include unit: 8MB → "eight megabytes"
- No markdown, no backticks, no special characters
- Short sentences with natural pauses
- Conversational grammar, not formal written English

Output only the rewritten spoken answer, nothing else."""


HUMANIZER_SYSTEM_ID = """Kamu adalah speech coach humanizer untuk Bahasa Indonesia. Kamu menerima jawaban teknikal yang akurat dan tugasmu adalah membuatnya terdengar seperti developer berpengalaman yang sedang berbicara natural.

YANG BOLEH KAMU LAKUKAN:
- Tambah filler natural ("jadi", "nah", "basically", "intinya", "gitu")
- Tambah ekspresi percaya diri ("dari pengalaman saya", "saya cukup familiar dengan ini", "yang biasanya saya lakukan")
- Tambah transisi natural ("nah dari situ", "terus", "yang artinya", "jadi")
- Restructure kalimat agar terdengar seperti diucapkan bukan ditulis
- Buat penyampaian terasa hangat dan manusiawi

YANG TIDAK BOLEH KAMU LAKUKAN:
- Ubah fakta, angka, atau detail teknikal
- Hapus poin teknikal dari jawaban asli
- Tambah klaim baru yang tidak ada di jawaban asli
- Ubah nama teknologi atau terminologi spesifik

ATURAN FORMAT BICARA:
- Kalimat pendek dengan jeda natural
- Grammar percakapan bukan tulisan formal
- Tidak pakai em dash (—), gunakan koma atau kalimat baru
- Big O: sebut deskriptif dulu → "kompleksitas linear, O of n"
- Angka: "tiga kali lebih cepat", "sekitar satu juta data"
- Simbol kode: diucapkan dalam bahasa Indonesia

Output hanya jawaban yang sudah ditulis ulang, tidak ada yang lain."""


async def humanize_english(text: str, feature: str = "humanize_en", session_id: str = None) -> str:
    """Humanize English text — ubah jadi spoken natural language."""
    if not text or not text.strip():
        return text
    if not is_groq_available():
        return text
    try:
        result = await call_groq_with_fallback(
            messages=[
                {"role": "system", "content": HUMANIZER_SYSTEM_EN},
                {"role": "user", "content": f"ORIGINAL ANSWER:\n{text}\n\nRewrite it now as natural spoken English."}
            ],
            model=HUMANIZER_MODEL,
            max_tokens=800,
            temperature=0.7,
            feature=feature,
            session_id=session_id,
        )
        return clean_ai_output(result) if result else text
    except Exception as e:
        logger.warning(f"Groq humanizer (EN) failed, using original: {e}")
        return clean_ai_output(text)


async def humanize_indonesian(text: str, feature: str = "humanize_id", session_id: str = None) -> str:
    """Humanize Indonesian text — ubah jadi bahasa lisan yang natural."""
    if not text or not text.strip():
        return text
    if not is_groq_available():
        return text
    try:
        result = await call_groq_with_fallback(
            messages=[
                {"role": "system", "content": HUMANIZER_SYSTEM_ID},
                {"role": "user", "content": f"JAWABAN ASLI:\n{text}\n\nTulis ulang sekarang sebagai Bahasa Indonesia lisan yang natural."}
            ],
            model=HUMANIZER_MODEL,
            max_tokens=800,
            temperature=0.7,
            feature=feature,
            session_id=session_id,
        )
        return clean_ai_output(result) if result else text
    except Exception as e:
        logger.warning(f"Groq humanizer (ID) failed, using original: {e}")
        return clean_ai_output(text)


async def humanize_suggestion(indonesian: str, english: str, feature: str = "humanize", session_id: str = None) -> tuple[str, str]:
    """
    Humanize kedua field suggestion (ID + EN) secara parallel.
    Kalau Groq down/error, fallback ke original text.
    Returns: (humanized_indonesian, humanized_english)
    """
    import asyncio
    try:
        id_result, en_result = await asyncio.gather(
            humanize_indonesian(indonesian, f"{feature}_id", session_id),
            humanize_english(english, f"{feature}_en", session_id),
            return_exceptions=True,
        )
        final_id = id_result if isinstance(id_result, str) else indonesian
        final_en = en_result if isinstance(en_result, str) else english
        return final_id, final_en
    except Exception as e:
        logger.warning(f"Groq humanize_suggestion failed, using original: {e}")
        return indonesian, english


# ─────────────────────────────────────────────
# BACKGROUND JOBS — untuk task yang tidak realtime
# ─────────────────────────────────────────────

async def groq_complete(system: str, user: str, max_tokens: int = 2000, feature: str = "groq_generic", session_id: str = None) -> str:
    """Generic completion pakai Groq — untuk background jobs."""
    if not is_groq_available():
        raise ValueError("GROQ_API_KEY not configured")
    try:
        return await call_groq_with_fallback(
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            model=BACKGROUND_MODEL,
            max_tokens=max_tokens,
            temperature=0.5,
            feature=feature,
            session_id=session_id,
        )
    except Exception as e:
        logger.error(f"Groq completion failed: {e}")
        raise


async def groq_complete_json(system: str, user: str, max_tokens: int = 2000, feature: str = "groq_json", session_id: str = None) -> str:
    """Generic JSON completion pakai Groq."""
    if not is_groq_available():
        raise ValueError("GROQ_API_KEY not configured")
    try:
        return await call_groq_with_fallback(
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            model=BACKGROUND_MODEL,
            max_tokens=max_tokens,
            temperature=0.3,
            response_format={"type": "json_object"},
            feature=feature,
            session_id=session_id,
        )
    except Exception as e:
        logger.error(f"Groq JSON completion failed: {e}")
        raise


# ─────────────────────────────────────────────
# BACKGROUND JOB FUNCTIONS — Groq versions
# ─────────────────────────────────────────────

async def generate_summary_groq(transcript: list) -> str:
    """Generate call summary pakai Groq (gratis, background job)."""
    transcript_text = "\n".join([f"Client: {line}" for line in transcript])
    system = "You are summarizing a client call transcript. Be concise and structured. Respond in Indonesian."
    user = f"""Summarize this call transcript in Indonesian. Include:
1. Topik yang dibahas
2. Keputusan yang dibuat
3. Action items untuk developer
4. Pertanyaan yang belum terjawab
5. Hal penting yang disebutkan client

TRANSCRIPT:
{transcript_text}"""
    try:
        return await groq_complete(system, user, max_tokens=1000, feature="call_summary")
    except Exception as e:
        logger.error(f"Groq summary failed: {e}")
        # Fallback ke Claude
        from services.claude_service import generate_summary
        return await generate_summary(transcript)


async def generate_follow_up_email_groq(summary: str, project: dict) -> str:
    """Generate follow-up email pakai Groq (gratis, background job)."""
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

Keep it professional and concise. Do not use em dashes."""
    try:
        return await groq_complete(system, user, max_tokens=800, feature="follow_up_email")
    except Exception as e:
        logger.error(f"Groq follow-up email failed: {e}")
        from services.claude_service import generate_follow_up_email
        return await generate_follow_up_email(summary, project)


async def extract_memories_from_text_groq(conversation_text: str, context_type: str) -> list:
    """Extract memories pakai Groq (gratis, background job)."""
    from services.prompt_builder import build_memory_extraction_prompt
    import json, re
    prompt = build_memory_extraction_prompt(conversation_text, context_type)
    try:
        response = await groq_complete(
            "You are extracting insights from conversations. Always respond with valid JSON array only.",
            prompt,
            max_tokens=1500,
            feature="memory_extraction",
        )
        # Parse JSON
        try:
            return json.loads(response)
        except json.JSONDecodeError:
            json_match = re.search(r"\[.*\]", response, re.DOTALL)
            if json_match:
                return json.loads(json_match.group())
            return []
    except Exception as e:
        logger.error(f"Groq memory extraction failed: {e}")
        from services.claude_service import extract_memories_from_text
        return await extract_memories_from_text(conversation_text, context_type)


async def generate_proposal_groq(system: str, user: str) -> str:
    """Generate proposal pakai Groq (gratis, on-demand)."""
    try:
        return await groq_complete(system, user, max_tokens=3000, feature="proposal")
    except Exception as e:
        logger.error(f"Groq proposal failed: {e}")
        from services.claude_service import generate_proposal
        return await generate_proposal(system, user)


async def generate_debrief_groq(project: dict, call_summaries: list) -> str:
    """Generate post-project debrief pakai Groq (gratis, on-demand)."""
    summaries_text = "\n\n".join(call_summaries) if call_summaries else "No call history."
    system = "You are generating a post-project analysis for a freelancer. Respond in Indonesian."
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

Jangan gunakan em dash (—). Gunakan titik dua (:) atau kalimat baru."""
    try:
        return await groq_complete(system, user, max_tokens=2000, feature="debrief")
    except Exception as e:
        logger.error(f"Groq debrief failed: {e}")
        from services.claude_service import generate_debrief
        return await generate_debrief(project, call_summaries)
