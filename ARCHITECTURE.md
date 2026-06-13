# ARCHITECTURE.md — Proxie
## Technical Architecture Document
**Versi:** 1.0.0
**Tanggal:** Juni 2026
**Status:** Active Development

---

## 1. OVERVIEW ARSITEKTUR

Proxie dibangun dengan arsitektur yang memisahkan concern secara jelas antara frontend, backend, dan berbagai external services. Komunikasi realtime menggunakan WebSocket untuk semua fitur yang membutuhkan low-latency, sementara REST API digunakan untuk operasi CRUD standar.

```
┌─────────────────────────────────────────────────────────────┐
│                    BROWSER (Next.js)                         │
│                                                              │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │  Dashboard  │  │ Call Session │  │   AI Assistant   │   │
│  │   Pages     │  │    UI        │  │      Chat        │   │
│  └──────┬──────┘  └──────┬───────┘  └────────┬─────────┘   │
│         │                │                    │              │
│         └────────────────┼────────────────────┘              │
│                          │                                   │
│              REST API + WebSocket                            │
└──────────────────────────┼──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│                   FastAPI Backend (Railway)                   │
│                                                              │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │   Routers   │  │   Services   │  │  Background Jobs  │   │
│  │             │  │              │  │                   │   │
│  │ - projects  │  │ - claude     │  │ - memory consol.  │   │
│  │ - brain     │  │ - deepgram   │  │ - health score    │   │
│  │ - call      │  │ - memory     │  │ - follow-up check │   │
│  │ - assistant │  │ - warning    │  │                   │   │
│  │ - training  │  │ - prompt     │  │                   │   │
│  │ - proposals │  │   builder    │  │                   │   │
│  └──────┬──────┘  └──────┬───────┘  └────────┬──────────┘   │
│         └────────────────┼────────────────────┘              │
└──────────────────────────┼──────────────────────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
┌───────▼──────┐  ┌────────▼───────┐  ┌──────▼────────┐
│   Supabase   │  │  Claude API    │  │   Deepgram    │
│              │  │  (Sonnet 4.6)  │  │  (STT Realtime│
│ PostgreSQL   │  │                │  │   WebSocket)  │
│ + pgvector   │  │ Prompt Caching │  │               │
│ + Storage    │  │ Active         │  │               │
└──────┬───────┘  └────────────────┘  └───────────────┘
       │
┌──────▼───────┐
│    Redis     │
│              │
│ Hot session  │
│ cache during │
│ call         │
└──────────────┘
```

---

## 2. TECH STACK FINAL

### Frontend
- **Framework:** Next.js 14+ dengan App Router
- **Language:** TypeScript — semua file harus TypeScript, tidak ada JavaScript plain
- **Styling:** Tailwind CSS
- **UI Components:** shadcn/ui sebagai base component library
- **State Management:** Zustand untuk global state (session call, project aktif, dll)
- **WebSocket Client:** Native WebSocket API, di-wrap dalam custom hook
- **HTTP Client:** Axios atau fetch native dengan custom wrapper
- **Deployment:** Vercel

### Backend
- **Framework:** FastAPI (Python)
- **Language:** Python 3.11+
- **WebSocket:** FastAPI native WebSocket support
- **Background Jobs:** FastAPI BackgroundTasks untuk lightweight jobs, APScheduler untuk scheduled jobs (follow-up reminders, health score calculation)
- **HTTP Client:** httpx untuk async HTTP requests ke external APIs
- **Environment:** python-dotenv
- **Deployment:** Railway

### Database
- **Primary Database:** Supabase (PostgreSQL)
- **Vector Store:** pgvector extension di Supabase (tidak perlu database terpisah)
- **File Storage:** Supabase Storage
- **Hot Cache:** Redis (Redis Cloud free tier, atau Redis di Railway)

### AI & Processing
- **LLM:** Claude API — model `claude-sonnet-4-6` untuk semua AI tasks
- **Prompt Caching:** Diaktifkan untuk semua request yang memiliki bagian prompt statis
- **Speech-to-Text:** Deepgram — realtime streaming WebSocket
- **Embeddings:** Voyage AI — model `voyage-4-lite` (512 dimensi, free 200M token)
- **Image Understanding:** Claude Vision API (sama dengan LLM — model claude-sonnet-4-6) untuk analisis gambar di Knowledge Base
- **File Storage Bucket:** `knowledge-images` di Supabase Storage untuk gambar Knowledge Base

---

## 3. KOMUNIKASI ANTAR KOMPONEN

### 3.1 REST API (Operasi CRUD Standar)
Digunakan untuk:
- CRUD project (create, read, update, delete)
- CRUD Brain data (identity, persona rules, don'ts, communication style)
- CRUD phrase bank
- Get call session history
- Get warning history
- Generate proposal (trigger + get result)
- Post-project debrief
- Knowledge Base: CRUD teks per tab, upload/delete gambar, process tab → memories
- Demo Planner: generate (streaming), get latest, get history

### 3.2 WebSocket Connections
Proxie menggunakan dua WebSocket connection yang berbeda:

**WebSocket 1: Call Session WebSocket**
```
Browser ←──── WebSocket ────► FastAPI ←──── WebSocket ────► Deepgram
                                    │
                                    └──── HTTP ────► Claude API
```

Flow detail:
- Browser membuka WebSocket ke FastAPI endpoint `/ws/call/{session_id}`
- FastAPI membuka WebSocket connection ke Deepgram
- Browser mengirim raw audio chunks ke FastAPI via WebSocket
- FastAPI meneruskan audio ke Deepgram
- Deepgram mengirim transkrip back ke FastAPI
- FastAPI memproses transkrip, build prompt, kirim ke Claude API
- Claude API mengirim response
- FastAPI mem-format response dan kirim ke Browser via WebSocket
- Browser render di UI

**WebSocket 2: AI Assistant Chat WebSocket**
```
Browser ←──── WebSocket ────► FastAPI ──── HTTP (streaming) ────► Claude API
```

Flow detail:
- Browser membuka WebSocket ke FastAPI endpoint `/ws/assistant/{project_id}`
- Browser mengirim pesan user
- FastAPI build prompt (ambil memory dari pgvector + konteks project dari Supabase)
- FastAPI kirim ke Claude API dengan streaming enabled
- Claude stream response token by token
- FastAPI forward streaming response ke Browser via WebSocket
- Browser render secara progressive (tidak nunggu response selesai)

### 3.3 Background Jobs
Background jobs berjalan di FastAPI menggunakan kombinasi `BackgroundTasks` dan APScheduler:

**Triggered Jobs (jalan setelah event tertentu):**
- Memory consolidation — trigger setelah call session berakhir
- Client persona update — trigger setelah memory consolidation selesai
- Post-call email draft generation — trigger setelah call session berakhir

**Scheduled Jobs (jalan berdasarkan jadwal):**
- Health score recalculation — setiap 1 jam untuk semua project active
- Follow-up reminder check — setiap 6 jam, cek project yang sudah lama tidak ada komunikasi

---

## 4. DETAIL FLOW SETIAP FITUR

### 4.1 Call Session — Flow Lengkap dan Detail

```
1. User buka halaman Call Session untuk Project X
   │
   ▼
2. Backend trigger Pre-Call Briefing generation:
   - Pull brain data dari Supabase
   - Pull project data dari Supabase
   - Pull client_persona data dari Supabase
   - Pull 5 memory terbaru dari pgvector (semantic search: "recent interaction client X")
   - Send ke Claude API
   - Claude generate briefing
   - Return ke frontend untuk ditampilkan
   │
   ▼
3. User klik "Start Call Session"
   - Frontend request akses audio (getDisplayMedia + system audio)
   - Backend create record baru di tabel call_sessions (status: active)
   - Backend init Redis key untuk session ini: call_session:{session_id}:transcript = []
   - Frontend buka WebSocket ke /ws/call/{session_id}
   - Backend buka WebSocket ke Deepgram dengan config: language=en-US, model=nova-2, realtime=true
   │
   ▼
4. Audio stream berjalan:
   - Frontend capture audio chunks dari speaker (setiap ~100ms)
   - Kirim raw audio bytes ke FastAPI via WebSocket
   - FastAPI forward ke Deepgram WebSocket
   │
   ▼
5. Deepgram return transkrip:
   - Deepgram kirim transcript events ke FastAPI
   - FastAPI filter hanya "is_final: true" events (bukan interim)
   - FastAPI append transkrip ke Redis: call_session:{session_id}:transcript
   │
   ▼
6. FastAPI build prompt untuk Claude:
   a. Ambil brain data dari cache (atau Supabase jika cache miss)
   b. Ambil project data dari cache (atau Supabase jika cache miss)
   c. Ambil full transkrip session dari Redis
   d. Ambil 3 memory paling relevan dari pgvector
      (semantic search query = transkrip terbaru yang baru masuk)
   e. Build final prompt dengan struktur:
      [CACHED] System prompt (Brain + Persona + Rules)
      [CACHED] Project context
      [CACHED] Client persona
      [FRESH]  Recent relevant memories (3 items)
      [FRESH]  Full session transcript so far
      [FRESH]  Latest client utterance
      [FRESH]  Instruction: "Generate best response in ID then EN"
   │
   ▼
7. Kirim ke Claude API:
   - Model: claude-sonnet-4-6
   - Enable prompt caching untuk bagian [CACHED]
   - Stream: false (tunggu response lengkap untuk suggestion)
   │
   ▼
8. Claude return response:
   - Parse response
   - Ekstrak: suggestion (ID + EN), warning jika ada, tone indicator
   - Kirim ke frontend via WebSocket sebagai JSON:
     {
       "type": "suggestion",
       "suggestion_id": "...",
       "indonesian": "...",
       "english": "...",
       "tone_indicator": "neutral|positive|skeptical|frustrated",
       "warning": null | {
         "type": "scope_creep|red_flag|rate_negotiation|objection",
         "message": "...",
         "strategy": "..."
       }
     }
   │
   ▼
9. Frontend render:
   - Update panel transkrip (kiri) dengan transkrip terbaru
   - Update panel suggestion (kanan) dengan ID di atas, EN di bawah
   - Update tone meter
   - Jika ada warning: close warning sebelumnya (jika ada), tampilkan warning baru
   - Simpan warning ke state untuk ditampilkan di warning history
   │
   ▼
10. Cache keep-alive:
    - Background timer di backend: setiap 4 menit, jika tidak ada transkrip baru,
      kirim silent ping ke Claude API dengan prompt yang sama
      (ini menjaga cache tetap hidup)
    │
    ▼
11. User klik "End Session":
    - Frontend kirim end signal via WebSocket
    - Backend tutup Deepgram connection
    - Backend update call_sessions: status=completed, ended_at=now()
    - Backend simpan full transcript dari Redis ke call_sessions.full_transcript
    - Backend trigger background jobs:
      a. Generate summary (Claude baca full transcript → generate summary)
      b. Generate follow-up email draft
      c. Memory consolidation (extract insights → simpan ke memories + pgvector)
      d. Update client_persona
      e. Save all warnings dari state ke call_warnings table
    - Backend clear Redis key session ini
    - Frontend redirect ke halaman post-call summary
```

### 4.2 AI Assistant Chat — Flow Lengkap

```
1. User buka AI Assistant untuk Project X
   │
   ▼
2. Frontend load recent chat messages dari Supabase
   (tampilkan history chat sebelumnya sebagai konteks visual untuk user,
    bukan dikirim ke Claude)
   │
   ▼
3. User ketik pesan dan kirim
   │
   ▼
4. Frontend kirim via WebSocket ke /ws/assistant/{project_id}
   │
   ▼
5. Backend build prompt:
   a. Ambil brain data (dari cache/Supabase)
   b. Ambil project data (dari cache/Supabase)
   c. Semantic search pgvector: query = pesan user
      → ambil 5 memory paling relevan
   d. Sliding window: ambil 10 pesan terakhir dari chat_messages
      (ini untuk short-term memory dalam satu sesi chat)
   e. Build prompt:
      [CACHED] System prompt (Brain + Persona + Rules)
      [CACHED] Project context
      [FRESH]  5 relevant memories
      [FRESH]  10 last messages (sliding window)
      [FRESH]  User's new message
   │
   ▼
6. Kirim ke Claude API dengan streaming enabled
   │
   ▼
7. Claude stream response token by token
   │
   ▼
8. Backend forward stream ke frontend via WebSocket
   - Frontend render response secara progressive
   │
   ▼
9. Setelah response selesai:
   - Simpan user message + assistant response ke chat_messages
   - Trigger background job: extract insights dari percakapan terbaru
     → simpan ke memories + embed ke pgvector
```

### 4.3 Memory System — Flow Lengkap

```
WRITE PATH (menyimpan memory baru):
─────────────────────────────────
1. Event trigger (call selesai / chat selesai / training chat)
   │
   ▼
2. Background job jalan:
   - Kirim konten percakapan ke Claude
   - Prompt: "Extract key insights from this conversation.
     Return as JSON array of objects with fields:
     context_type, content, importance_score (0-1)"
   │
   ▼
3. Claude return JSON array of insights
   │
   ▼
4. Untuk setiap insight:
   a. Generate embedding vector (via embedding API)
   b. Simpan ke tabel memories:
      - project_id (atau null jika global)
      - context_type
      - content
      - embedding (vector)
      - importance_score
   │
   ▼
5. Selesai — memory tersimpan permanen

READ PATH (mengambil memory saat ada request):
─────────────────────────────────────────────
1. Request masuk (call session atau AI assistant)
   │
   ▼
2. Tentukan query untuk semantic search:
   - Untuk call: gunakan transkrip terbaru sebagai query
   - Untuk chat: gunakan pesan user sebagai query
   │
   ▼
3. Generate embedding untuk query
   │
   ▼
4. pgvector similarity search:
   SELECT content, importance_score
   FROM memories
   WHERE project_id = {project_id} OR project_id IS NULL
   ORDER BY embedding <=> {query_embedding}
   LIMIT 5
   │
   ▼
5. Return 5 memory paling relevan
   │
   ▼
6. Inject ke prompt sebagai context
```

### 4.4 Prompt Builder — Struktur Detail

Setiap kali ada request ke Claude, `prompt_builder.py` membangun prompt dengan struktur ini:

```python
def build_call_session_prompt(
    brain: BrainData,
    project: ProjectData,
    client_persona: ClientPersona,
    memories: List[Memory],
    session_transcript: List[str],
    latest_utterance: str
) -> List[dict]:
    
    # BAGIAN 1: SYSTEM PROMPT (DI-CACHE)
    # Ini jarang berubah → perfect for caching
    system_content = f"""
    You are acting as a professional proxy for a senior software developer and AI engineer.
    
    === IDENTITY ===
    {brain.identity_text}
    
    === PERSONA RULES (HOW YOU MUST SPEAK) ===
    {format_rules(brain.persona_rules)}
    
    === ABSOLUTE DON'TS ===
    {format_donts(brain.donts)}
    
    === COMMUNICATION STYLE ===
    {brain.communication_style}
    
    === CURRENT PROJECT CONTEXT ===
    Project: {project.title}
    Client: {project.client_name}
    Description: {project.description}
    Tech Stack: {project.tech_stack}
    Rate: {project.rate} {project.currency}
    Deadline: {project.deadline}
    Status: {project.status}
    
    === CLIENT PERSONA ===
    Communication Style: {client_persona.communication_style}
    Known Preferences: {client_persona.preferences}
    Known Pain Points: {client_persona.pain_points}
    Red Flag History: {client_persona.red_flags_history}
    
    === YOUR TASK DURING CALL SESSION ===
    You are assisting during a live client call. The client is speaking in English.
    You will receive the full transcript of the call so far, and the latest thing the client just said.
    
    You must:
    1. Generate the BEST POSSIBLE response to what the client just said
    2. The response must sound like a confident senior developer with decades of experience
    3. Always provide response in TWO languages:
       - First: Indonesian translation (so the owner can read and understand first)
       - Second: English version (what the owner will actually say to the client)
    4. Detect if there are any warnings (scope creep, red flags, rate negotiation attempts, objections)
    5. Assess the client's current tone/mood
    
    RESPONSE FORMAT (always JSON):
    {{
      "indonesian": "response dalam bahasa indonesia",
      "english": "response in english",
      "tone_indicator": "positive|neutral|skeptical|frustrated",
      "warning": null or {{
        "type": "scope_creep|red_flag|rate_negotiation|objection",
        "message": "brief warning description in indonesian",
        "strategy": "specific strategy to handle this in indonesian"
      }}
    }}
    """
    
    # BAGIAN 2: MEMORIES (FRESH — berubah per request)
    memories_text = "\n".join([f"- {m.content}" for m in memories])
    
    # BAGIAN 3: TRANSCRIPT (FRESH — terus bertambah)
    transcript_text = "\n".join(session_transcript)
    
    # BAGIAN 4: LATEST UTTERANCE (FRESH)
    user_message = f"""
    === RELEVANT PAST MEMORIES ===
    {memories_text}
    
    === FULL CALL TRANSCRIPT SO FAR ===
    {transcript_text}
    
    === CLIENT JUST SAID ===
    {latest_utterance}
    
    Generate your response now.
    """
    
    return {
        "system": system_content,  # akan di-cache
        "messages": [{"role": "user", "content": user_message}]
    }
```

### 4.5 Prompt Caching Strategy

Claude API mendukung prompt caching dengan cara menandai bagian prompt yang ingin di-cache menggunakan `cache_control` parameter.

```python
# Implementasi di claude_service.py
async def call_claude_with_caching(
    system_prompt: str,
    user_message: str,
    max_tokens: int = 1000
) -> dict:
    
    response = await anthropic_client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=max_tokens,
        system=[
            {
                "type": "text",
                "text": system_prompt,
                "cache_control": {"type": "ephemeral"}  # Cache ini selama 5 menit
            }
        ],
        messages=[
            {"role": "user", "content": user_message}
        ]
    )
    
    return response
```

**Cache Keep-Alive Mechanism:**
```python
# Di call session handler
async def keep_cache_alive(session_id: str, system_prompt: str):
    """Kirim silent ping setiap 4 menit untuk menjaga cache hidup"""
    while session_active(session_id):
        await asyncio.sleep(240)  # 4 menit
        
        last_activity = get_last_activity(session_id)
        if (datetime.now() - last_activity).seconds > 200:  # Tidak ada activity 3+ menit
            # Kirim minimal request untuk refresh cache
            await call_claude_with_caching(
                system_prompt=system_prompt,
                user_message="[cache keepalive]",
                max_tokens=1
            )
```

---

## 5. REDIS USAGE

Redis digunakan sebagai hot cache untuk data yang diakses sangat sering dan berubah cepat selama call session.

### Key Structure:

```
call_session:{session_id}:transcript     → List of transcript strings (append-only)
call_session:{session_id}:status         → "active" | "ended"
call_session:{session_id}:last_activity  → timestamp
call_session:{session_id}:warnings       → List of warning objects

brain:cache                              → Serialized brain data (TTL: 1 jam)
project:{project_id}:cache              → Serialized project data (TTL: 30 menit)
```

### Data Lifecycle:
- Data session Redis dibuat saat call dimulai
- Diupdate setiap ada transkrip baru masuk
- Dibaca setiap kali build prompt untuk Claude
- Di-clear setelah memory consolidation background job selesai (biasanya 2-3 menit setelah call berakhir)

---

## 6. DEEPGRAM INTEGRATION

Deepgram digunakan sebagai Speech-to-Text engine karena latency-nya jauh lebih rendah dari Whisper untuk use case realtime.

### Configuration:
```python
deepgram_config = {
    "model": "nova-2",           # Model terbaru Deepgram, paling akurat
    "language": "en-US",         # Client berbicara Inggris
    "smart_format": True,        # Auto punctuation dan capitalization
    "interim_results": True,     # Return hasil sementara untuk UI responsif
    "utterance_end_ms": 1000,    # Anggap utterance selesai setelah 1 detik silence
    "vad_events": True           # Voice Activity Detection
}
```

### Transcript Processing:
- Deepgram mengirim dua tipe events: `interim` (sementara, bisa berubah) dan `final` (sudah fixed)
- Untuk keperluan prompt Claude, hanya gunakan `is_final: true` events
- Untuk display di UI transkrip panel, gunakan keduanya supaya UI lebih responsif
- Setiap final transcript di-append ke Redis

---

## 7. AUDIO CAPTURE BROWSER

### System Audio Capture:
```javascript
// Di frontend — capture system audio (suara dari speaker)
async function startAudioCapture() {
    const stream = await navigator.mediaDevices.getDisplayMedia({
        video: false,
        audio: {
            echoCancellation: false,
            noiseSuppression: false,
            sampleRate: 16000,  // Deepgram optimal sample rate
        }
    });
    
    const audioTrack = stream.getAudioTracks()[0];
    
    // Setup MediaRecorder untuk stream audio ke backend
    const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
    });
    
    mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0 && wsConnection.readyState === WebSocket.OPEN) {
            wsConnection.send(event.data);
        }
    };
    
    mediaRecorder.start(100); // Kirim chunks setiap 100ms
    
    return { stream, mediaRecorder };
}
```

### Mac Compatibility Note:
Di macOS, browser tidak bisa langsung capture system audio tanpa virtual audio driver. User perlu install **BlackHole** (free, open source) sekali. Dokumentasikan ini di setup guide.

---

## 8. EMBEDDING & VECTOR SEARCH

### Embedding Generation:
Embedding menggunakan **Voyage AI `voyage-4-lite`** — 512 dimensi, gratis 200 juta token.

```python
# backend/utils/embeddings.py
import voyageai

EMBEDDING_MODEL = "voyage-4-lite"
EMBEDDING_DIMENSIONS = 512

async def generate_embedding(text: str) -> list[float]:
    client = voyageai.AsyncClient(api_key=VOYAGE_API_KEY)
    result = await client.embed([text], model=EMBEDDING_MODEL)
    return result.embeddings[0]
```

### pgvector Setup di Supabase:
```sql
-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Kolom embedding di tabel memories — 512 dimensi (Voyage AI voyage-4-lite)
ALTER TABLE memories ADD COLUMN embedding vector(512);

-- Create index HNSW (lebih cepat dari IVFFlat untuk read-heavy workload)
CREATE INDEX ON memories USING hnsw (embedding vector_cosine_ops);
```

### Similarity Search Query:
```python
async def search_relevant_memories(
    project_id: str,
    query_text: str,
    limit: int = 5
) -> List[Memory]:
    
    # Generate embedding untuk query
    query_embedding = await generate_embedding(query_text)
    
    # Semantic search
    result = await supabase.rpc('search_memories', {
        'query_embedding': query_embedding,
        'project_id': project_id,
        'match_count': limit
    }).execute()
    
    return result.data
```

---

## 9. KNOWLEDGE BASE — FLOW DAN ARSITEKTUR

### 9.1 Image Upload Flow

```
1. User upload gambar di frontend (drag & drop atau klik)
   │
   ▼
2. Frontend validasi: file size ≤ 5MB, tipe PNG/JPG/WebP
   Cek slot tersedia: GET /knowledge/{project_id}/{tab}
   → jika count >= 20: tampil error "slot penuh, hapus gambar dulu"
   │
   ▼
3. Frontend kirim ke POST /knowledge/{project_id}/{tab}/images
   Body: multipart/form-data {file}
   │
   ▼
4. Backend upload ke Supabase Storage bucket "knowledge-images"
   Path: {project_id}/{tab}/{uuid}_{filename}
   │
   ▼
5. Backend simpan metadata ke tabel knowledge_base_images
   {project_id, tab, image_url, filename, is_processed: false}
   │
   ▼
6. Backend trigger Claude Vision analysis (background task):
   POST /knowledge/{project_id}/{tab}/analyze-image?image_id={id}
   │
   ▼
7. Claude Vision analyze gambar:
   - Download gambar dari Supabase Storage URL
   - Build prompt dengan context (tab name, project info)
   - Kirim ke claude-sonnet-4-6 dengan image content
   │
   ▼
8. Simpan deskripsi ke knowledge_base_images.ai_description
   Update is_processed = TRUE
   │
   ▼
9. Frontend polling atau WebSocket event untuk update status
   Thumbnail menampilkan badge "analyzed" setelah selesai
```

### 9.2 Image History / Replace Flow

Ketika gambar dihapus dan gambar baru diupload untuk "mengganti" informasi yang sama:
```
Old image deleted:
  → File dihapus dari Supabase Storage
  → Row dihapus dari knowledge_base_images
  → Tapi: ai_description dari gambar lama TIDAK dihapus begitu saja
  → Sebelum delete, append ke knowledge_base.content tab yang sesuai:
    "[DELETED IMAGE - {date}]: {old_ai_description}\n\n"

New image uploaded + analyzed:
  → Deskripsi baru langsung tersimpan sebagai ai_description baru
  → Tidak ada koneksi langsung ke deskripsi lama (sudah di KB content)
```

Atau jika gambar yang sama di-analyze ulang (gambar ada, tapi re-analyze):
```
  → Prefix deskripsi lama: "[UPDATE - {date}]: "
  → Append deskripsi baru di bawahnya
  → Simpan kembali ke ai_description
```

### 9.3 Process Tab → Memories

```
1. User klik "Process" di sebuah tab
   │
   ▼
2. Backend kumpulkan semua data tab:
   - content TEXT dari knowledge_base
   - ai_description dari semua knowledge_base_images di tab ini (is_processed=true)
   │
   ▼
3. Build prompt:
   "Extract key insights from this technical knowledge base tab ({tab_name}) for project {project_name}.
   Tab Content: {content}
   Image Descriptions: {all_ai_descriptions}
   Extract 5-10 actionable insights in clear Indonesian language."
   │
   ▼
4. Claude generate list of insights
   │
   ▼
5. Setiap insight disimpan ke tabel memories:
   {project_id, context_type: 'knowledge', content: insight_text, importance_score: 0.7}
   + generate embedding (Voyage AI)
   + simpan embedding ke memories.embedding
   │
   ▼
6. Update knowledge_base.is_processed = TRUE, updated_at = NOW()
```

### 9.4 Demo Planner Flow

```
1. User klik "Generate Demo Plan" di halaman /knowledge atau /demo
   │
   ▼
2. Backend kumpulkan context:
   - Semua 5 tab KB (content text + deskripsi semua gambar yang is_processed=true)
   - client_persona untuk project ini
   - project description + tech stack
   │
   ▼
3. Build prompt Demo Planner:
   - System: Brain data + persona rules
   - User: Semua KB context + client persona + instruksi generate Demo Plan
   │
   ▼
4. Claude generate dengan streaming:
   - Frontend menerima token by token via SSE atau WebSocket
   - Tampil seperti "mengetik" di UI
   │
   ▼
5. Setelah selesai, backend parse hasil menjadi stages
   Simpan ke tabel demo_plans (satu row per stage, satu batch per generate)
   │
   ▼
6. Frontend tampil Demo Plan dalam format terstruktur (accordion per stage)
   + Readiness Score + Rekomendasi
```

---

## 10. ERROR HANDLING STRATEGY

Karena sistem ini digunakan saat call berlangsung dengan client nyata, error handling HARUS sangat solid. Tidak boleh ada unhandled exception yang bisa crash sistem saat call.

### Frontend Error Handling:
- WebSocket auto-reconnect dengan exponential backoff (1s → 2s → 4s → max 10s)
- Jika WebSocket terputus saat call: tampilkan notif "Reconnecting..." di UI, jangan terminate session
- Jika Claude API lambat: tampilkan loading indicator di suggestion panel, jangan freeze UI
- Semua async operations dalam try-catch dengan user-friendly error messages

### Backend Error Handling:
- Semua route handlers dalam try-except
- Jika Claude API error: log error, return fallback response ke frontend
- Jika Deepgram disconnect: attempt reconnect, simpan transkrip yang sudah ada
- Jika Redis tidak available: fallback ke in-memory dict (degraded mode, tidak crash)
- Jika Supabase query error: log + return cached data jika tersedia

### Logging:
- Semua error di-log dengan level ERROR
- Semua WebSocket events di-log dengan level DEBUG
- Performance metrics (latency per Claude request) di-log untuk monitoring
- Log disimpan di Railway log viewer

---

## 11. DEPLOYMENT CONFIGURATION

### Frontend — Vercel:
```
Framework: Next.js
Build Command: npm run build
Output Directory: .next
Environment Variables:
  NEXT_PUBLIC_API_URL=https://proxie-api.railway.app
  NEXT_PUBLIC_WS_URL=wss://proxie-api.railway.app
```

### Backend — Railway:
```
Runtime: Python 3.11
Start Command: uvicorn main:app --host 0.0.0.0 --port $PORT
Environment Variables:
  ANTHROPIC_API_KEY=...
  DEEPGRAM_API_KEY=...
  SUPABASE_URL=...
  SUPABASE_KEY=...
  REDIS_URL=...
  EMBEDDING_API_KEY=...  (jika pakai OpenAI/Gemini untuk embeddings)
```

### Redis:
- Development: Redis via Docker (`docker-compose.yml` tersedia di root)
- Production: Redis Cloud free tier (30MB — cukup untuk personal use) atau Railway Redis add-on

---

## 12. SECURITY

Karena ini personal tool:
- Simple bearer token auth — satu token di-set via environment variable
- Token di-check di setiap request (middleware FastAPI)
- Frontend simpan token di localStorage (acceptable untuk personal tool)
- HTTPS wajib — Vercel dan Railway keduanya enforce HTTPS secara default
- Semua API keys disimpan di environment variables, tidak pernah di-hardcode

---

*Dokumen ini mendefinisikan arsitektur teknikal Proxie. Jika ada perubahan atau improvement yang ditemukan selama development, WAJIB dicatat di DECISIONS_LOG.md.*
