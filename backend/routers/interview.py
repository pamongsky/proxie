import os
import io
import uuid
import asyncio
import base64
from datetime import datetime, timezone
from typing import List, Optional, AsyncGenerator
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException
from pydantic import BaseModel
from db.supabase import supabase
from db.redis import get_redis
from models.interview import InterviewSessionCreate, InterviewSessionUpdate, InterviewSession
from routers.brain import get_brain_data
from services.claude_service import call_claude_with_caching, call_claude_vision
from services.groq_service import humanize_suggestion, groq_complete, is_groq_available
from services.prompt_builder import build_interview_prompts
from utils.logger import logger
import anthropic

router = APIRouter(prefix="/interview", tags=["interview"])

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")


# ─────────────────────────────────────────────
# REST endpoints
# ─────────────────────────────────────────────

@router.post("", response_model=dict)
async def create_interview_session(body: InterviewSessionCreate):
    try:
        # Auto-summarize job description if provided
        description_summary = ""
        if body.job_description and body.job_description.strip():
            from services.summarization_service import summarize_job_description
            logger.info(f"[Interview] Attempting to summarize job description...")
            try:
                summary = await summarize_job_description(
                    body.job_description,
                    interview_mode=body.interview_mode,
                    platform=body.platform
                )
                if summary:
                    description_summary = summary
                    logger.info(f"[Interview] Auto-generated summary for new session ({len(summary)} chars)")
                else:
                    logger.warning(f"[Interview] Summarization returned None")
            except Exception as sum_err:
                logger.error(f"[Interview] Summarization failed: {sum_err}", exc_info=True)
                # Don't fail the whole request if summarization fails
        
        result = supabase.table("interview_sessions").insert({
            "session_name": body.session_name,
            "platform": body.platform,
            "custom_platform": body.custom_platform if body.platform == "custom" else "",
            "job_description": body.job_description,
            "interview_mode": body.interview_mode,
            "status": "pending",
            "description_summary": description_summary,
        }).execute()
        return result.data[0]
    except Exception as e:
        logger.error(f"Failed to create interview session: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("", response_model=List[dict])
async def list_interview_sessions():
    try:
        result = supabase.table("interview_sessions")\
            .select("*")\
            .order("created_at", desc=True)\
            .execute()
        return result.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{session_id}", response_model=dict)
async def get_interview_session(session_id: str):
    try:
        result = supabase.table("interview_sessions")\
            .select("*").eq("id", session_id).single().execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Session not found")
        return result.data
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{session_id}", response_model=dict)
async def update_interview_session(session_id: str, body: InterviewSessionUpdate):
    try:
        update_data = body.model_dump(exclude_none=True)
        if "status" in update_data and update_data["status"] in ["completed", "accepted", "rejected"]:
            update_data["ended_at"] = datetime.now(timezone.utc).isoformat()

        result = supabase.table("interview_sessions")\
            .update(update_data).eq("id", session_id).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Session not found")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{session_id}", response_model=dict)
async def delete_interview_session(session_id: str):
    try:
        supabase.table("interview_sessions").delete().eq("id", session_id).execute()
        return {"message": "Session deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class RegenerateSummaryRequest(BaseModel):
    feedback: Optional[str] = None  # User feedback for regeneration


@router.post("/{session_id}/summarize", response_model=dict)
async def regenerate_session_summary(session_id: str, body: RegenerateSummaryRequest = None):
    """
    Regenerate description summary for a session.
    If feedback provided, refine based on feedback.
    Otherwise, regenerate from scratch.
    """
    try:
        # Get session
        result = supabase.table("interview_sessions")\
            .select("*").eq("id", session_id).single().execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Session not found")
        
        session = result.data
        job_description = session.get("job_description", "")
        
        if not job_description.strip():
            raise HTTPException(status_code=400, detail="No job description to summarize")
        
        from services.summarization_service import summarize_job_description, regenerate_summary
        
        # If user provided feedback, regenerate based on existing summary
        if body and body.feedback and session.get("description_summary"):
            logger.info(f"[Interview] Regenerating summary with feedback for session={session_id}")
            new_summary = await regenerate_summary(
                session.get("description_summary"),
                body.feedback
            )
        else:
            # Fresh summarization
            logger.info(f"[Interview] Generating fresh summary for session={session_id}")
            new_summary = await summarize_job_description(
                job_description,
                interview_mode=session.get("interview_mode", "technical"),
                platform=session.get("platform", "custom")
            )
        
        if not new_summary:
            raise HTTPException(status_code=500, detail="Failed to generate summary")
        
        # Update database
        supabase.table("interview_sessions")\
            .update({"description_summary": new_summary})\
            .eq("id", session_id).execute()
        
        return {
            "session_id": session_id,
            "description_summary": new_summary,
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to regenerate summary: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# AI answer generation (REST — untuk audio chunk)
# ─────────────────────────────────────────────

class AnswerRequest(BaseModel):
    question: str
    session_id: str
    interview_mode: str = "technical"
    job_description: str = ""


@router.post("/answer", response_model=dict)
async def generate_interview_answer(body: AnswerRequest):
    """
    Generate answer untuk pertanyaan interview.
    Claude generate jawaban teknikal → Groq humanize → return.
    """
    try:
        brain = get_brain_data()

        # Build system prompt per mode
        if body.interview_mode == "culture":
            mode_instructions = """You are helping answer CULTURE/HR interview questions.
Focus on: work style, collaboration, growth mindset, genuine experiences.
Tone: warm, authentic, relatable. Share brief specific stories when relevant.
Sound like a real person sharing genuine experiences, not reciting prepared answers."""
        else:
            mode_instructions = """You are helping answer TECHNICAL interview questions.
Focus on: technical accuracy, concrete examples, relevant experience.
Tone: confident expert, direct, precise.
Use specific technologies, project examples, and measurable outcomes."""

        system = f"""You are the person being interviewed. Generate a first-person spoken answer to this question.

CRITICAL RULE: ALWAYS write in FIRST PERSON.
Use "I", "my", "I have", "I built", "In my experience", "I worked at"
NEVER use third person. NEVER write "he", "she", "the candidate", "the developer", or any name.
You ARE the person speaking. Write exactly what you would say out loud.

{mode_instructions}

YOUR BACKGROUND (speak FROM this, not ABOUT this):
{brain.identity_text or "Experienced software developer"}

YOUR PERSONAL CONTEXT:
{brain.personal_context or ""}

JOB DESCRIPTION:
{body.job_description[:500] if body.job_description else "Not provided"}

ANSWER RULES:
- FIRST PERSON ONLY: "I have experience with...", "I built...", "In my work at..."
- SPOKEN LANGUAGE — conversational, not written or formal
- No contractions: write "I would" not "I'd", "do not" not "don't"
- No bullet points or markdown
- 3-5 sentences max unless the question truly requires more
- Sound confident and authentic
- Anchor to specific projects and measurable results when relevant"""

        user = f"""Interview question: {body.question}

Generate the best spoken answer. Output only the answer text in English."""

        # Claude generate jawaban teknikal
        raw_answer = await call_claude_with_caching(system, user, max_tokens=500)

        # Build Indonesian translation prompt
        id_system = """Terjemahkan jawaban interview ini ke Bahasa Indonesia lisan yang natural.
PENTING: Tetap gunakan orang pertama — "Saya", "saya punya", "saya membangun", "di pengalaman saya"
JANGAN gunakan orang ketiga — jangan tulis "dia", "beliau", "kandidat ini", atau nama orang.
Pertahankan makna dan contoh yang sama.
Terdengar natural dan percakapan, bukan formal.
Jangan gunakan kontraksi."""

        id_user = f"Translate to spoken Indonesian:\n{raw_answer}"
        raw_id = await groq_complete(id_system, id_user, max_tokens=500, feature="interview_translate", session_id=body.session_id)

        # Humanize both
        try:
            id_final, en_final = await humanize_suggestion(raw_id, raw_answer, feature="interview_humanize", session_id=body.session_id)
        except Exception:
            id_final, en_final = raw_id, raw_answer

        # Simpan ke session data di Redis
        redis = get_redis()
        import json
        session_key = f"interview_session:{body.session_id}:qa"
        qa_entry = {
            "id": str(uuid.uuid4()),
            "question": body.question,
            "answer_en": en_final,
            "answer_id": id_final,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        redis.rpush(session_key, json.dumps(qa_entry))
        redis.expire(session_key, 86400)  # 24 jam

        return {
            "answer_en": en_final,
            "answer_id": id_final,
            "question": body.question,
        }
    except Exception as e:
        logger.error(f"Interview answer generation failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# Helper: Streaming Claude response
# ─────────────────────────────────────────────

async def stream_claude(system_prompt: str, user_prompt: str) -> AsyncGenerator[str, None]:
    """
    Stream Claude response chunk by chunk.
    Yields text chunks dari Claude streaming API.
    """
    if not ANTHROPIC_API_KEY:
        raise ValueError("ANTHROPIC_API_KEY not configured")
    
    client = anthropic.AsyncAnthropic(api_key=ANTHROPIC_API_KEY)
    
    async with client.messages.stream(
        model="claude-sonnet-4-6",
        max_tokens=4000,
        temperature=0.7,
        system=system_prompt,
        messages=[{"role": "user", "content": user_prompt}],
    ) as stream:
        async for text in stream.text_stream:
            if text:
                yield text


# ─────────────────────────────────────────────
# Screenshot analyze — untuk coding challenge dari layar
# ─────────────────────────────────────────────

class AnalyzeCodeRequest(BaseModel):
    session_id: str
    image_base64: str  # PNG/JPEG base64 (tanpa prefix "data:image/...;base64,")
    image_media_type: str = "image/png"
    interview_mode: str = "technical"
    job_description: str = ""
    note: str = ""  # optional catatan tambahan dari user


@router.post("/trigger-screenshot/{session_id}", response_model=dict)
async def trigger_screenshot(session_id: str):
    """HP klik Test Code → set flag di Redis → desktop laptop akan pickup dan capture."""
    redis = get_redis()
    redis.setex(f"screenshot_trigger:{session_id}", 15, "1")
    logger.info(f"Interview: screenshot trigger SET for session={session_id}")
    return {"status": "triggered", "session_id": session_id}


@router.post("/analyze-code", response_model=dict)
async def analyze_code_screenshot(body: AnalyzeCodeRequest):
    """
    Claude vision baca screenshot layar (biasanya coding challenge di platform interview),
    ekstrak pertanyaan/soal, generate solusi + penjelasan first-person untuk diucapkan.
    Hasil di-push ke WebSocket clients (desktop + mobile) via Redis.
    """
    try:
        brain = get_brain_data()

        system = f"""You are a senior AI assistant helping a candidate ace their live interview by analyzing whatever is on their screen. You are SMART and AUTONOMOUS — you decide the best output structure based on what you see.

═══════════════════════════════════════════════
STEP 1: CLASSIFY the question type from screenshot
═══════════════════════════════════════════════

Possible types:
- CODING          → algorithmic/coding challenge, function signature, LeetCode-style
- MCQ             → multiple choice with 2+ options (A/B/C/D/E) or true-false
- SCENARIO_MCQ    → situational/case-based MCQ (like Braintrust behavioral, BA methodology)
- SHORT_ANSWER    → fill-in-blank, one-liner, technical definition
- ESSAY           → open-ended long-form question, behavioral, "tell me about..."
- SYSTEM_DESIGN   → design a system, architecture question
- DEBUG           → find bug in given code
- CONCEPTUAL      → explain concept, compare X vs Y
- MIXED           → multiple sub-questions visible

═══════════════════════════════════════════════
STEP 2: PICK the appropriate output STRUCTURE
═══════════════════════════════════════════════

Choose sections that MAKE SENSE for the type. DO NOT force sections that don't apply.

For CODING: Ringkasan Soal → Approach → Kode (full working) → Complexity → Edge Cases → Yang Harus Diucapkan
For MCQ / SCENARIO_MCQ: Ringkasan Soal → Jawaban Terpilih (huruf + teks lengkap opsi) → Alasan → Kenapa Opsi Lain Salah → Yang Harus Diucapkan
For SHORT_ANSWER: Pertanyaan → Jawaban Singkat → Penjelasan → Yang Harus Diucapkan
For ESSAY / behavioral: Pertanyaan → Poin Utama (STAR / bullet) → Contoh Konkret → Yang Harus Diucapkan (natural narrative)
For SYSTEM_DESIGN: Ringkasan → Arsitektur (diagram teks / komponen) → Trade-offs → Yang Harus Diucapkan
For DEBUG: Kode Bermasalah → Bug Identifikasi → Fix → Yang Harus Diucapkan
For CONCEPTUAL: Konsep → Penjelasan Detail → Contoh → Yang Harus Diucapkan
For MIXED: satu section per sub-pertanyaan, urut sesuai layar

═══════════════════════════════════════════════
STEP 3: WRITE the answer
═══════════════════════════════════════════════

RULES:
- FIRST PERSON always: "I would choose...", "my answer is...", "the way I think about it..."
- Use ## markdown headers for sections. Keep them SHORT (2-5 words).
- Use ```language``` fenced code blocks for any code.
- Use bullet points where appropriate.
- Section "Yang Harus Diucapkan" MUST be a natural spoken paragraph in ENGLISH (this is what the candidate will actually say out loud).
- Be CONFIDENT, DIRECT, PRECISE.
- Don't add fluff. If a section doesn't apply, skip it.
- If screenshot is UNCLEAR, say "Screenshot tidak jelas, mohon share ulang atau kasih tau saya konteks lebih detail" and stop.
- STRICT PUNCTUATION: NEVER use em-dash (—) or en-dash (–). Use commas, periods, or parentheses instead. Use regular hyphen (-) only for compound words like "state-of-the-art".

═══════════════════════════════════════════════
FIRST LINE OF YOUR RESPONSE MUST BE:
═══════════════════════════════════════════════

`[TYPE: <detected_type>]`

Then blank line, then start with ## first section.

═══════════════════════════════════════════════
YOUR BACKGROUND (speak FROM this identity):
═══════════════════════════════════════════════

{(brain.identity_text or "Experienced full-stack developer & AI engineer")[:2000]}"""

        user_text = f"""Ini layar saya sekarang saat interview live. Analisa isinya.

{"Catatan tambahan: " + body.note if body.note else ""}

Job context: {body.job_description[:400] if body.job_description else "Not provided"}

Ikuti proses: (1) klasifikasi tipe → (2) pilih struktur yang sesuai → (3) tulis jawaban terstruktur dan jelas. Jangan gabung section jadi paragraf berantakan."""

        answer_en = await call_claude_vision(
            system_prompt=system,
            user_text=user_text,
            image_base64=body.image_base64,
            image_media_type=body.image_media_type,
            max_tokens=2500,
            feature="interview_code_vision",
            session_id=body.session_id,
        )

        # Generate Indonesian translation dari analisis lengkap
        try:
            id_system = """Terjemahkan analisis interview ini ke Bahasa Indonesia yang jelas dan terstruktur.
PENTING:
- Pertahankan struktur markdown dengan ## header persis sama
- Terjemahkan konten section, header tetap Bahasa Indonesia
- Untuk kode, biarkan kode dalam bahasa aslinya (jangan translate keyword coding)
- Gunakan orang pertama: "Saya", "saya akan pilih", "menurut saya"
- Jangan pakai kontraksi
- Section "Yang Harus Diucapkan" tetap dalam BAHASA INGGRIS karena ini yang akan diucapkan ke interviewer"""

            id_user = f"Terjemahkan analisis berikut ke Bahasa Indonesia (pertahankan struktur markdown ## header):\n\n{answer_en}"
            answer_id = await groq_complete(id_system, id_user, max_tokens=2500, feature="interview_analysis_translate", session_id=session_id)
        except Exception as e:
            logger.warning(f"Failed to translate analysis to ID: {e}")
            answer_id = "Terjemahan tidak tersedia — lihat versi English."

        # Bikin suggestion payload
        suggestion = {
            "type": "suggestion",
            "id": str(uuid.uuid4()),
            "question": "📸 Analisa Layar (Screenshot)",
            "answer_en": answer_en,
            "answer_id": answer_id,
            "is_code_analysis": True,
        }

        # Push ke Redis (mobile client polling dari sini)
        redis = get_redis()
        import json as json_lib
        redis.set(
            f"interview_session:{body.session_id}:latest_suggestion",
            json_lib.dumps(suggestion),
            ex=3600,
        )

        return suggestion
    except Exception as e:
        logger.error(f"Analyze code screenshot failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# Groq Whisper STT endpoint
# ─────────────────────────────────────────────

class TranscribeRequest(BaseModel):
    audio_base64: str  # base64 encoded audio
    format: str = "webm"


@router.post("/transcribe", response_model=dict)
async def transcribe_audio(body: TranscribeRequest):
    """Transcribe audio chunk pakai Groq Whisper."""
    if not is_groq_available():
        raise HTTPException(status_code=503, detail="GROQ_API_KEY not configured")

    try:
        from groq import AsyncGroq
        client = AsyncGroq(api_key=GROQ_API_KEY)

        # Decode base64 audio
        audio_bytes = base64.b64decode(body.audio_base64)

        # Kirim ke Groq Whisper
        transcription = await client.audio.transcriptions.create(
            file=("audio." + body.format, io.BytesIO(audio_bytes), "audio/" + body.format),
            model="whisper-large-v3-turbo",
            response_format="text",
            language="en",
        )

        text = transcription if isinstance(transcription, str) else transcription.text
        return {"transcript": text.strip()}
    except Exception as e:
        logger.error(f"Transcription failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# WebSocket — real-time interview session
# ─────────────────────────────────────────────

@router.websocket("/ws/{session_id}")
async def interview_websocket(websocket: WebSocket, session_id: str):
    """
    WebSocket untuk interview session.
    Client kirim audio chunks → server transcribe → generate answer → push ke semua clients.
    Mendukung dual client: desktop (audio sender) + mobile (display only).
    """
    await websocket.accept()
    redis = get_redis()

    # Register client
    client_type = websocket.query_params.get("type", "desktop")  # desktop | mobile
    client_key = f"interview_ws:{session_id}:clients"

    logger.info(f"Interview WebSocket connected: session={session_id} type={client_type}")

    # Clear old suggestion cache untuk session ini kalau desktop client baru konek
    # (prevent old data leak saat session baru)
    if client_type == "desktop":
        try:
            redis.delete(f"interview_session:{session_id}:latest_suggestion")
            redis.delete(f"interview_session:{session_id}:running_transcript")
            logger.debug(f"Cleared old cache for desktop session {session_id}")
        except Exception:
            pass

    # Load session info
    try:
        session_result = supabase.table("interview_sessions")\
            .select("*").eq("id", session_id).single().execute()
        if not session_result.data:
            await websocket.send_json({"type": "error", "message": "Session not found"})
            await websocket.close()
            return

        session = session_result.data
        interview_mode = session.get("interview_mode", "technical")
        job_description = session.get("job_description", "")

        # Update status ke active
        if session.get("status") == "pending":
            supabase.table("interview_sessions").update({"status": "active"}).eq("id", session_id).execute()

        await websocket.send_json({
            "type": "connected",
            "session_id": session_id,
            "client_type": client_type,
            "interview_mode": interview_mode,
        })

        # Mobile/Electron client — hanya terima push, tidak kirim audio
        # Subscribe ke Redis pubsub untuk streaming real-time
        if client_type == "mobile":
            last_seen_id = None
            last_transcript = ""
            import json as json_lib
            
            # Background task: listen Redis pubsub untuk broadcast dari desktop
            async def pubsub_listener():
                pubsub = redis.pubsub()
                channel = f"interview:{session_id}:broadcast"
                pubsub.subscribe(channel)
                try:
                    for message in pubsub.listen():
                        if message["type"] == "message":
                            try:
                                data = json_lib.loads(message["data"])
                                await websocket.send_json(data)
                            except Exception:
                                pass
                except asyncio.CancelledError:
                    pubsub.unsubscribe(channel)
                    pubsub.close()
            
            pubsub_task = asyncio.create_task(pubsub_listener())
            
            # Fallback: poll Redis untuk client yang baru konek (catch-up)
            while True:
                try:
                    # Cek suggestion baru
                    latest = redis.get(f"interview_session:{session_id}:latest_suggestion")
                    if latest:
                        data = json_lib.loads(latest)
                        if data.get("id") != last_seen_id:
                            last_seen_id = data.get("id")
                            await websocket.send_json(data)

                    # Cek transcript running (pertanyaan sedang diucapkan interviewer)
                    running = redis.get(f"interview_session:{session_id}:running_transcript")
                    if running:
                        # Redis get returns bytes or str depending on client
                        running_text = running.decode() if isinstance(running, bytes) else running
                        if running_text != last_transcript:
                            last_transcript = running_text
                            await websocket.send_json({"type": "transcript", "text": running_text})

                    await asyncio.sleep(0.3)
                except WebSocketDisconnect:
                    pubsub_task.cancel()
                    break
                except Exception:
                    pubsub_task.cancel()
                    break
            return

        # Desktop client — tiap blob = webm lengkap (dengan header), langsung transcribe
        # Filter hallucinasi Whisper: silence/noise sering di-transcribe jadi kata2 ini
        HALLUCINATION_PATTERNS = {
            "you", "thank you", "thanks for watching", "thanks", "bye", "bye bye",
            ".", "..", "...", "!", "?",
            "ooh", "oh", "uh", "um", "hmm", "mm",
            "music", "[music]", "(music)", "[music playing]",
            "silence", "[silence]", "(silence)",
            "applause", "[applause]",
        }

        # Phrase yang sering di-hallucinate Whisper dari silence/noise
        HALLUCINATION_PHRASES = {
            "thank you", "thanks", "thanks for watching", "thanks for listening",
            "bye", "bye bye", "goodbye", "see you", "see you later",
            "you", "yeah", "yes", "no", "ok", "okay",
            "music", "applause", "silence",
        }

        def is_hallucination(text: str) -> bool:
            t = text.strip().lower()
            # Buang punctuation
            words = [w.strip(".,!?;:") for w in t.split() if w.strip(".,!?;:")]
            if not words:
                return True

            # Single word/phrase yang biasa halusinasi
            if t in HALLUCINATION_PATTERNS:
                return True

            # Kalau semua kata sama (ooh ooh ooh)
            if len(set(words)) == 1 and len(words) >= 2:
                return True

            # Deteksi "Thank you. Thank you. Thank you." — split by punctuation
            import re
            phrases = [p.strip().lower() for p in re.split(r"[.!?;]+", t) if p.strip()]
            # Kalau semua phrase-nya kata halusinasi & di-repeat
            if len(phrases) >= 2 and all(p in HALLUCINATION_PHRASES for p in phrases):
                return True
            # Kalau ada 2+ phrase identik
            if len(phrases) >= 2 and len(set(phrases)) <= 2 and all(len(p.split()) <= 3 for p in phrases):
                # Semua phrase pendek & cuma 1-2 unique = pasti halusinasi
                return True

            # Kalau cuma 1-3 kata pendek yang biasa halusinasi
            if len(words) <= 3 and all(w in HALLUCINATION_PATTERNS or w in {"thank", "you", "thanks", "bye"} for w in words):
                return True

            return False

        import json as json_lib

        # Background task: poll Redis untuk screenshot trigger dari HP/Electron
        async def screenshot_trigger_poller():
            while True:
                try:
                    await asyncio.sleep(0.5)
                    key = f"screenshot_trigger:{session_id}"
                    if redis.get(key):
                        redis.delete(key)
                        try:
                            await websocket.send_json({"type": "trigger_screenshot"})
                            logger.info(f"Interview: forwarded screenshot trigger to desktop {session_id}")
                        except Exception:
                            break
                except asyncio.CancelledError:
                    break
                except Exception as e:
                    logger.debug(f"screenshot_trigger_poller error: {e}")
                    await asyncio.sleep(1)

        trigger_task = asyncio.create_task(screenshot_trigger_poller())

        # Turn detection state — accumulate transcript sampai interviewer selesai bicara
        pending_transcript: list[str] = []           # semua transcript sejak mulai bicara
        silence_chunks: int = 0                      # jumlah chunk bertutur-turut yg silence/hallucinasi
        SILENCE_CHUNKS_TO_FLUSH = 1                  # 1 chunk × 3s = 3 detik silence → flush
        MAX_ACCUMULATE_CHUNKS = 20                   # safety: max ~60 detik, wajib flush

        async def flush_and_answer():
            """Gabungkan semua transcript pending, generate 1 jawaban utuh, push ke clients."""
            nonlocal pending_transcript, silence_chunks
            if not pending_transcript:
                return
            full_question = " ".join(pending_transcript).strip()
            pending_transcript = []
            silence_chunks = 0

            if len(full_question) < 8:
                redis.delete(f"interview_session:{session_id}:running_transcript")
                return

            # Clear running transcript — pertanyaan sudah selesai, mau proses
            redis.delete(f"interview_session:{session_id}:running_transcript")
            
            # Kirim signal processing started ke semua client (desktop + mobile)
            await websocket.send_json({"type": "processing"})
            suggestion_id = str(uuid.uuid4())
            
            # Broadcast to all mobile clients via Redis
            redis.publish(f"interview:{session_id}:broadcast", json_lib.dumps({
                "type": "processing", "question": full_question
            }))
            
            try:
                # STREAMING jawaban — kirim chunk per chunk real-time
                brain = get_brain_data()
                
                # Detect tone dari pertanyaan (optional - quick detection)
                detected_tone = None
                try:
                    from services.detection_service import detect_tone
                    tone_result = await detect_tone(full_question, job_description or "")
                    if tone_result.get('confidence', 0) >= 0.5:
                        detected_tone = tone_result.get('tone')
                        logger.info(f"Interview: detected tone={detected_tone} (confidence={tone_result.get('confidence')})")
                except Exception as e:
                    logger.warning(f"Tone detection failed, using default: {e}")
                
                system_prompt, user_prompt = build_interview_prompts(
                    question=full_question,
                    interview_mode=interview_mode,
                    job_description=job_description,
                    identity=brain.identity_text,
                    knowledge_docs=brain.knowledge or [],
                    detected_tone=detected_tone,
                    description_summary=session.get("description_summary", ""),
                )
                
                # Akumulasi jawaban untuk save ke Redis di akhir
                accumulated_en = ""
                accumulated_id = ""
                current_lang = None  # "EN" or "ID"
                
                # Stream from Claude
                async for chunk_text in stream_claude(system_prompt, user_prompt):
                    # Deteksi language marker
                    if "[EN]" in chunk_text:
                        current_lang = "EN"
                        chunk_text = chunk_text.replace("[EN]", "").strip()
                    elif "[ID]" in chunk_text:
                        current_lang = "ID"
                        chunk_text = chunk_text.replace("[ID]", "").strip()
                    
                    if not chunk_text.strip():
                        continue
                    
                    # Kirim chunk ke WebSocket client (desktop)
                    await websocket.send_json({
                        "type": "suggestion_chunk",
                        "id": suggestion_id,
                        "lang": current_lang,
                        "chunk": chunk_text,
                        "question": full_question,
                    })
                    
                    # Broadcast to mobile clients
                    redis.publish(f"interview:{session_id}:broadcast", json_lib.dumps({
                        "type": "suggestion_chunk",
                        "id": suggestion_id,
                        "lang": current_lang,
                        "chunk": chunk_text,
                        "question": full_question,
                    }))
                    
                    # Akumulasi
                    if current_lang == "EN":
                        accumulated_en += chunk_text
                    elif current_lang == "ID":
                        accumulated_id += chunk_text
                
                # Kirim signal complete
                final_suggestion = {
                    "type": "suggestion_complete",
                    "id": suggestion_id,
                    "question": full_question,
                    "answer_en": accumulated_en.strip(),
                    "answer_id": accumulated_id.strip(),
                }
                await websocket.send_json(final_suggestion)
                
                # Broadcast complete
                redis.publish(f"interview:{session_id}:broadcast", json_lib.dumps(final_suggestion))
                
                # Save final di Redis buat mobile client yang baru konek
                redis.set(
                    f"interview_session:{session_id}:latest_suggestion",
                    json_lib.dumps(final_suggestion),
                    ex=3600,
                )
                
            except Exception as e:
                logger.error(f"flush_and_answer failed: {e}")
                try:
                    await websocket.send_json({"type": "error", "message": "Gagal generate jawaban"})
                except Exception:
                    pass

        while True:
            try:
                # Terima data dari desktop
                message = await websocket.receive()

                if "bytes" in message:
                    audio_blob = message["bytes"]
                    if len(audio_blob) < 2000:
                        # blob terlalu kecil = silence
                        if pending_transcript:
                            silence_chunks += 1
                            if silence_chunks >= SILENCE_CHUNKS_TO_FLUSH:
                                logger.info(f"Interview: silence detected, flushing {len(pending_transcript)} chunks")
                                await flush_and_answer()
                        continue

                    try:
                        # Transcribe via Groq Whisper — blob sudah webm lengkap
                        audio_b64 = base64.b64encode(audio_blob).decode()
                        transcribe_result = await transcribe_audio(
                            TranscribeRequest(audio_base64=audio_b64, format="webm")
                        )
                        transcript = transcribe_result.get("transcript", "").strip()

                        if transcript and len(transcript) > 3 and not is_hallucination(transcript):
                            # Interviewer masih ngomong — accumulate
                            pending_transcript.append(transcript)
                            silence_chunks = 0
                            # Kirim partial transcript ke UI biar user lihat progres
                            partial = " ".join(pending_transcript)
                            await websocket.send_json({"type": "transcript", "text": partial})
                            # Push ke Redis biar HP/Electron juga lihat pertanyaan real-time
                            redis.setex(f"interview_session:{session_id}:running_transcript", 60, partial)

                            # Safety: kalau kelamaan, paksa flush
                            if len(pending_transcript) >= MAX_ACCUMULATE_CHUNKS:
                                logger.info("Interview: max chunks reached, force flushing")
                                await flush_and_answer()
                        else:
                            # Transcript kosong/hallucinasi = kemungkinan silence
                            if pending_transcript:
                                silence_chunks += 1
                                if silence_chunks >= SILENCE_CHUNKS_TO_FLUSH:
                                    logger.info(f"Interview: silence gap detected after speech, flushing")
                                    await flush_and_answer()

                    except Exception as e:
                        logger.error(f"Interview processing error: {e}")
                        try:
                            await websocket.send_json({"type": "error", "message": "Gagal memproses audio"})
                        except Exception:
                            pass

            except WebSocketDisconnect:
                logger.info(f"Interview WebSocket disconnected: session={session_id}")
                break
            except Exception as e:
                logger.error(f"Interview WebSocket error: {e}")
                break

        # Cleanup background task
        try:
            trigger_task.cancel()
        except Exception:
            pass

    except Exception as e:
        logger.error(f"Interview WebSocket setup failed: {e}")
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
