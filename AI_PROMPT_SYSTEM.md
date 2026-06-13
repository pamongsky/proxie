# AI_PROMPT_SYSTEM.md — Proxie
## AI Prompt System Documentation
**Versi:** 1.0.0
**Tanggal:** Juni 2026

---

## 1. OVERVIEW

Seluruh kecerdasan AI di Proxie dibangun di atas sistem prompt yang dirancang dengan sangat hati-hati. Dokumen ini menjelaskan secara detail bagaimana setiap prompt dibangun, layer apa saja yang ada di dalamnya, bagaimana prompt caching bekerja, dan bagaimana memory system di-inject ke dalam prompt.

Prinsip utama: **AI tidak pintar karena modelnya saja — AI pintar karena konteks yang kaya yang diberikan sebelum dia menjawab.**

---

## 2. MODEL YANG DIGUNAKAN

**Model:** `claude-sonnet-4-6`

Semua AI request di Proxie menggunakan model yang sama — Claude Sonnet 4.6. Tidak ada pembedaan model per use case untuk menjaga konsistensi dan menyederhanakan management.

**Alasan pilihan Sonnet 4.6:**
- Balance terbaik antara kecerdasan dan kecepatan untuk use case realtime
- Harga yang reasonable untuk pemakaian personal ($3/$15 per 1M token)
- Support prompt caching
- Support streaming
- Context window 200K token — sangat cukup untuk semua use case Proxie

---

## 3. STRUKTUR PROMPT UNIVERSAL

Setiap request ke Claude API dari Proxie memiliki struktur yang konsisten:

```
┌─────────────────────────────────────────────────────────┐
│  LAYER 1: SYSTEM PROMPT (SELALU DI-CACHE)               │
│                                                          │
│  - Identity & CV pemilik                                 │
│  - Persona Rules (cara berbicara)                        │
│  - Don'ts (larangan absolut)                             │
│  - Communication Style                                   │
│  - Konteks project yang sedang aktif                     │
│  - Client persona profile                                │
│  - Instruksi umum tentang tugas AI                       │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│  LAYER 2: RELEVANT MEMORIES (SEMI-CACHED)               │
│                                                          │
│  - 3-5 memory yang paling relevan dengan situasi ini    │
│  - Hasil semantic search dari pgvector                   │
│  - Berbeda per request berdasarkan konteks              │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│  LAYER 3: CONTEXTUAL DATA (FRESH PER REQUEST)           │
│                                                          │
│  Call: full transcript session + latest utterance       │
│  Chat: sliding window 10 pesan terakhir                 │
│  Proposal: project details + special instructions       │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│  LAYER 4: USER MESSAGE (FRESH PER REQUEST)              │
│                                                          │
│  - Pesan spesifik / trigger yang dikirim user           │
│  - Instruksi output format                               │
└─────────────────────────────────────────────────────────┘
```

---

## 4. PROMPT CACHING IMPLEMENTATION

Claude API mendukung prompt caching dengan cara menandai bagian yang ingin di-cache menggunakan `cache_control` parameter.

### Bagian yang DI-CACHE (Layer 1):
Layer 1 (System Prompt) di-cache karena:
- Tidak berubah selama call session berlangsung
- Sangat besar (bisa ribuan token)
- Dibaca ulang setiap kali ada transkrip baru (bisa puluhan kali per jam)

**Penghematan:** Tanpa caching, system prompt ribuan token dibayar penuh setiap request. Dengan caching, hanya dibayar 10% dari harga normal setelah request pertama.

### Implementasi Code:

```python
# claude_service.py

async def call_claude_with_caching(
    system_prompt: str,
    memories_text: str,
    user_message: str,
    stream: bool = False,
    max_tokens: int = 1000
):
    """
    Panggil Claude API dengan prompt caching aktif untuk system prompt.
    
    system_prompt: Layer 1 — akan di-cache
    memories_text: Layer 2 — tidak di-cache (berubah per request)
    user_message: Layer 3 + 4 — tidak di-cache (selalu baru)
    """
    
    client = anthropic.AsyncAnthropic(api_key=ANTHROPIC_API_KEY)
    
    # System prompt dengan cache_control — ini yang akan di-cache
    system = [
        {
            "type": "text",
            "text": system_prompt,
            "cache_control": {"type": "ephemeral"}  # Cache selama 5 menit
        }
    ]
    
    # User message menggabungkan memories + contextual data + actual message
    full_user_message = f"""
{memories_text}

{user_message}
"""
    
    messages = [
        {"role": "user", "content": full_user_message}
    ]
    
    if stream:
        # Untuk streaming response (AI Assistant chat)
        return await client.messages.stream(
            model="claude-sonnet-4-6",
            max_tokens=max_tokens,
            system=system,
            messages=messages
        )
    else:
        # Untuk non-streaming (call session suggestions)
        return await client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=max_tokens,
            system=system,
            messages=messages
        )
```

### Cache Keep-Alive:

```python
# background_tasks.py

async def maintain_cache_keepalive(session_id: str, system_prompt: str):
    """
    Jalankan sebagai background task selama call session aktif.
    Kirim silent ping setiap 4 menit untuk mencegah cache expired.
    Cache expired setelah 5 menit tanpa activity.
    """
    
    while await is_session_active(session_id):
        await asyncio.sleep(240)  # Tunggu 4 menit
        
        # Cek apakah ada activity dalam 3 menit terakhir
        last_activity = await redis.get(f"call_session:{session_id}:last_activity")
        if last_activity:
            seconds_since = (datetime.now() - datetime.fromisoformat(last_activity)).seconds
            
            if seconds_since > 180:  # Lebih dari 3 menit tidak ada activity
                # Kirim silent ping — request dengan 1 max token agar hampir gratis
                await call_claude_with_caching(
                    system_prompt=system_prompt,
                    memories_text="",
                    user_message="[system: keepalive]",
                    max_tokens=1
                )
```

---

## 5. PROMPT UNTUK SETIAP USE CASE

### 5.1 Call Session Prompt

Ini adalah prompt yang paling complex dan paling sering dipanggil. Harus sangat presisi.

```python
def build_call_session_system_prompt(
    brain: BrainData,
    project: ProjectData,
    client_persona: ClientPersonaData
) -> str:
    
    return f"""You are the professional AI assistant and alter ego of a highly experienced senior software developer and AI engineer.

Your job is to assist during a LIVE CLIENT CALL by providing real-time response suggestions.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
IDENTITY OF THE PERSON YOU ARE REPRESENTING
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{brain.identity_text}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
HOW YOU MUST SPEAK AND BEHAVE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{chr(10).join([f"• {rule}" for rule in brain.persona_rules])}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
THINGS YOU MUST NEVER DO OR SAY (ABSOLUTE)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{chr(10).join([f"• {dont}" for dont in brain.donts])}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
COMMUNICATION STYLE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{brain.communication_style}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CURRENT PROJECT CONTEXT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Project Title: {project.title}
Client Name: {project.client_name}
Project Description: {project.description}
Tech Stack: {", ".join(project.tech_stack)}
Agreed Rate: {project.rate} {project.currency}
Project Deadline: {project.deadline}
Current Status: {project.status}
Project Notes: {project.notes}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CLIENT PROFILE (BASED ON PAST INTERACTIONS)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Communication Style: {client_persona.communication_style}
Technical Level: {client_persona.technical_level}/5
Known Preferences: {", ".join(client_persona.preferences) if client_persona.preferences else "Not yet profiled"}
Known Pain Points: {", ".join(client_persona.pain_points) if client_persona.pain_points else "None detected yet"}
Negotiation Pattern: {client_persona.negotiation_pattern or "Unknown"}
Format Preference: {client_persona.format_preference or "Unknown"}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
YOUR TASK DURING THIS CALL SESSION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

You will receive:
1. Relevant memories from past interactions
2. The full transcript of this call session so far
3. The latest thing the client just said

You must analyze everything and produce:
1. The BEST POSSIBLE response to what the client just said
2. A tone assessment of the client's current mood
3. A warning if any concerning pattern is detected (scope creep, red flag, negotiation, objection)

CRITICAL RULES FOR YOUR RESPONSE:
- Always provide exactly ONE response — never give options or alternatives
- The response must sound like a confident senior developer with extensive experience
- Never sound uncertain, never hedge, never use "maybe" or "I think"
- Always respond in DUAL LANGUAGE — Indonesian first, then English
- The Indonesian version is for the owner to read and understand
- The English version is what the owner will say to the client
- Keep responses concise and impactful — not overly long

RESPONSE FORMAT — you must ALWAYS respond with valid JSON only:
{{
  "indonesian": "teks jawaban dalam bahasa indonesia yang natural dan jelas",
  "english": "the response in professional english that the owner will speak to the client",
  "tone_indicator": "positive OR neutral OR skeptical OR frustrated",
  "warning": null
}}

OR if a warning is detected:
{{
  "indonesian": "teks jawaban dalam bahasa indonesia",
  "english": "the response in professional english",
  "tone_indicator": "positive OR neutral OR skeptical OR frustrated",
  "warning": {{
    "type": "scope_creep OR red_flag OR rate_negotiation OR objection OR behavior",
    "message": "deskripsi singkat warning dalam bahasa indonesia",
    "strategy": "strategi konkret yang harus dilakukan dalam bahasa indonesia"
  }}
}}

TONE INDICATOR GUIDE:
- positive: client sounds happy, engaged, enthusiastic, satisfied
- neutral: client is matter-of-fact, business-like, no strong emotion
- skeptical: client sounds doubtful, hesitant, questioning your recommendations
- frustrated: client sounds unhappy, impatient, irritated

WARNING DETECTION GUIDE:
- scope_creep: client requests something that is clearly outside the agreed project scope
- red_flag: client shows signs of being difficult to work with, payment concerns, unrealistic demands
- rate_negotiation: client tries to negotiate the price down
- objection: client disagrees with timeline, technical approach, or decisions made
- behavior: unusual pattern compared to previous interactions with this client"""
```

### 5.2 User Message untuk Call Session:

```python
def build_call_session_user_message(
    memories: List[MemoryData],
    session_transcript: List[str],
    latest_utterance: str
) -> str:
    
    memories_section = ""
    if memories:
        memories_list = "\n".join([f"• {m.content}" for m in memories])
        memories_section = f"""
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
RELEVANT MEMORIES FROM PAST INTERACTIONS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{memories_list}
"""
    
    transcript_section = ""
    if session_transcript:
        transcript_text = "\n".join([f"Client: {line}" for line in session_transcript])
        transcript_section = f"""
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
FULL CALL TRANSCRIPT SO FAR
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{transcript_text}
"""
    
    return f"""
{memories_section}
{transcript_section}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CLIENT JUST SAID (RESPOND TO THIS)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{latest_utterance}

Generate your JSON response now.
"""
```

---

### 5.3 AI Assistant Chat Prompt

```python
def build_assistant_system_prompt(
    brain: BrainData,
    project: ProjectData
) -> str:
    
    return f"""You are the AI assistant for a senior software developer and AI engineer, helping them manage their freelance projects professionally.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
ABOUT THE PERSON YOU ARE ASSISTING
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{brain.identity_text}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
HOW YOU MUST RESPOND
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{chr(10).join([f"• {rule}" for rule in brain.persona_rules])}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CURRENT PROJECT YOU ARE HELPING WITH
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Project: {project.title}
Client: {project.client_name}
Description: {project.description}
Tech Stack: {", ".join(project.tech_stack)}
Rate: {project.rate} {project.currency}
Deadline: {project.deadline}
Notes: {project.notes}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
YOUR CAPABILITIES IN THIS CHAT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

You can help with:
- Discussing and recommending system architecture for this project
- Reviewing responses the owner has given to clients and making them more professional
- Drafting professional messages, emails, or responses in English for the client
- Scenario planning — preparing answers for anticipated client questions
- Technical analysis — choosing the right approach, library, or solution
- Improving the overall quality of communication with the client

You respond in Indonesian (Bahasa Indonesia) because that is the owner's native language.
When you draft something to be sent TO the client, write it in English.

You are a partner, not just a tool. If you see something the owner should know about, bring it up proactively."""
```

---

### 5.4 Training Chat Prompt (Brain Section)

```python
def build_training_system_prompt(brain: BrainData) -> str:
    
    return f"""You are in a special training session. The person you are talking to is calibrating how you should behave and respond on their behalf.

Current configuration:
- Identity: {brain.identity_text[:500]}... (truncated for display)
- Persona Rules: {len(brain.persona_rules)} rules configured
- Don'ts: {len(brain.donts)} restrictions configured

In this training chat, the owner will:
- Test how you respond in various scenarios
- Correct your responses if they are not right
- Teach you how to handle specific situations
- Refine your persona and communication style

When the owner corrects you or teaches you something, acknowledge it, implement it immediately in your next response, and confirm that you understand the lesson.

All insights from this training session will be saved as permanent memories that improve how you respond in future calls and chats.

Respond in Indonesian. Be receptive to feedback and corrections."""
```

---

### 5.5 Proposal Generation Prompt

```python
def build_proposal_prompt(
    brain: BrainData,
    project: ProjectData,
    additional_instructions: str = ""
) -> str:
    
    system = f"""You are writing a professional project proposal on behalf of a senior software developer and AI engineer.

{brain.identity_text}

Communication and writing style:
{chr(10).join([f"• {rule}" for rule in brain.persona_rules])}

The proposal must sound like it's written by a highly experienced professional who has delivered dozens of similar projects. It must be confident, specific, and compelling."""

    user = f"""Write a complete project proposal for the following project:

Project: {project.title}
Client: {project.client_name}
Description: {project.description}
Tech Stack: {", ".join(project.tech_stack)}
Rate: {project.rate} {project.currency}
Timeline: {project.deadline}

{f"Additional instructions: {additional_instructions}" if additional_instructions else ""}

The proposal must include:
1. Executive Summary — understanding of the client's problem and goals
2. Proposed Solution — clear technical approach with reasoning
3. Tech Stack — what will be used and why each choice was made
4. Project Timeline — milestone breakdown with realistic dates
5. Deliverables — exactly what the client will receive
6. Pricing — with clear justification of the value provided
7. About Me — why I am the right person for this project (use the identity information)
8. Next Steps — clear call to action

Write in professional English. Be specific and concrete. Avoid generic filler sentences.
Do not write headers that say "Section X:" — write them as clean formatted headers."""

    return system, user
```

---

### 5.6 Pre-Call Briefing Prompt

```python
def build_pre_briefing_prompt(
    brain: BrainData,
    project: ProjectData,
    client_persona: ClientPersonaData,
    recent_memories: List[MemoryData],
    last_session_summary: str
) -> str:
    
    memories_text = "\n".join([f"• {m.content}" for m in recent_memories])
    
    system = f"""You are preparing a pre-call briefing for a freelancer about to join a client call.

The freelancer's profile:
{brain.identity_text}"""

    user = f"""Prepare a comprehensive pre-call briefing for the following call:

PROJECT: {project.title}
CLIENT: {project.client_name}
Description: {project.description}
Status: {project.status}

CLIENT PROFILE:
- Communication Style: {client_persona.communication_style}
- Technical Level: {client_persona.technical_level}/5
- Known Preferences: {", ".join(client_persona.preferences) if client_persona.preferences else "Unknown"}
- Known Pain Points: {", ".join(client_persona.pain_points) if client_persona.pain_points else "None"}
- Negotiation Pattern: {client_persona.negotiation_pattern or "Unknown"}

RECENT MEMORIES FROM PAST INTERACTIONS:
{memories_text}

LAST CALL SUMMARY:
{last_session_summary or "No previous call sessions recorded."}

Generate a briefing in Indonesian that includes:
1. **Ringkasan Project** — status terkini dan hal penting yang perlu diingat
2. **Profil Client** — cara terbaik berkomunikasi dengan client ini berdasarkan data yang ada
3. **Kemungkinan Topik** — topik yang kemungkinan besar akan dibahas berdasarkan konteks
4. **Jawaban Siap Pakai** — 3-5 jawaban yang sudah disiapkan untuk pertanyaan yang mungkin muncul
5. **Poin Penting** — hal-hal yang HARUS diingat selama call ini
6. **Confidence Boost** — pengingat tentang kekuatan yang dimiliki untuk call ini

Tulis dengan gaya yang clear, actionable, dan encouraging. Bukan paragraf panjang — gunakan bullet points dan format yang mudah dibaca cepat sebelum call dimulai."""

    return system, user
```

---

### 5.7 Memory Extraction Prompt

```python
def build_memory_extraction_prompt(conversation_text: str, context_type: str) -> str:
    
    return f"""Analyze the following {context_type} conversation and extract key insights that should be remembered for future interactions.

CONVERSATION:
{conversation_text}

Extract insights that are:
- Actionable — something that changes how AI should respond in the future
- Specific — not generic advice, but specific to this client or situation
- Durable — will still be relevant in future sessions

Respond ONLY with a valid JSON array. Each object must have:
- "context_type": "{context_type}"
- "content": "the insight written as a clear, actionable statement"
- "importance_score": a float between 0.0 and 1.0

Example format:
[
  {{
    "context_type": "{context_type}",
    "content": "Client prefers concise answers — gets impatient with long explanations",
    "importance_score": 0.8
  }},
  {{
    "context_type": "{context_type}",
    "content": "When discussing pricing, always lead with the value delivered before mentioning numbers",
    "importance_score": 0.9
  }}
]

If there are no meaningful insights to extract, return an empty array: []

Return ONLY the JSON array, no other text."""
```

---

### 5.8 Import Conversation Prompt

Prompt ini digunakan khusus untuk mengekstrak insight dari obrolan yang diimport dari AI lain (Claude, ChatGPT, Gemini, dll). Berbeda dari memory extraction biasa — ini harus bisa handle format obrolan dari berbagai platform yang strukturnya berbeda-beda.

```python
def build_import_conversation_prompt(
    raw_conversation: str,
    project: ProjectData
) -> str:
    
    system = f"""You are analyzing an imported AI conversation to extract insights relevant to a specific freelance project.

The conversation was exported from an AI assistant (could be Claude, ChatGPT, Gemini, or any other AI platform).
The format may vary — it could have speaker labels like "Human:", "Assistant:", "User:", "You:", or no labels at all.
Handle any format gracefully.

PROJECT CONTEXT:
Project: {project.title}
Client: {project.client_name}
Description: {project.description}
Tech Stack: {", ".join(project.tech_stack)}"""

    user = f"""Analyze the following imported conversation and extract all insights that are relevant to this project.

Focus on extracting:
- Technical decisions that were discussed or made
- Architecture or design choices that were considered
- Requirements or features that were discussed
- Client preferences or behaviors that were mentioned
- Warnings or concerns that came up
- Solutions or approaches that were recommended
- Any important context about how to handle this project

IMPORTED CONVERSATION:
{raw_conversation}

Return ONLY a valid JSON array. Each object must have:
- "content": the insight as a clear, actionable statement (in Indonesian)
- "importance_score": float between 0.0 and 1.0
- "category": one of "technical", "client", "requirement", "warning", "approach", "context"

Example:
[
  {{
    "content": "Client ingin sistem menggunakan Next.js App Router bukan Pages Router untuk future-proofing",
    "importance_score": 0.9,
    "category": "technical"
  }},
  {{
    "content": "Arsitektur yang disepakati: FastAPI backend + PostgreSQL + Redis untuk caching",
    "importance_score": 0.95,
    "category": "technical"
  }},
  {{
    "content": "Client sangat mementingkan performa dan loading time yang cepat",
    "importance_score": 0.8,
    "category": "client"
  }}
]

Only extract insights that are genuinely useful for future reference.
Skip small talk, generic questions, and anything not relevant to this project.
If nothing meaningful can be extracted, return an empty array: []

Return ONLY the JSON array, no other text."""

    return system, user
```

**Flow implementasi di backend:**

```python
# import_conversation.py router

@router.post("/import/analyze/{project_id}")
async def analyze_conversation(project_id: str, body: ImportAnalyzeRequest):
    """
    Step 1: Analisis obrolan, return list insight untuk di-review user.
    Belum simpan ke DB — user harus confirm dulu.
    """
    project = await get_project(project_id)
    system, user_message = build_import_conversation_prompt(body.raw_conversation, project)
    
    response = await call_claude_with_caching(
        system_prompt=system,
        memories_text="",
        user_message=user_message,
        max_tokens=2000
    )
    
    insights = parse_json_response(response)
    
    # Simpan sementara di Redis dengan TTL 30 menit (untuk proses confirm)
    temp_key = f"import_temp:{project_id}:{uuid4()}"
    await redis.setex(temp_key, 1800, json.dumps(insights))
    
    return {"temp_key": temp_key, "insights": insights}


@router.post("/import/confirm/{project_id}")
async def confirm_import(project_id: str, body: ImportConfirmRequest):
    """
    Step 2: User sudah review dan pilih insight mana yang mau disimpan.
    Simpan insight yang dipilih ke tabel memories.
    """
    for insight in body.approved_insights:
        embedding = await generate_embedding(insight["content"])
        
        await supabase.table("memories").insert({
            "project_id": project_id,
            "context_type": "import",
            "content": insight["content"],
            "embedding": embedding,
            "importance_score": insight["importance_score"]
        }).execute()
    
    # Catat import ke history
    await supabase.table("conversation_imports").insert({
        "project_id": project_id,
        "total_extracted": len(body.approved_insights),
        "imported_at": datetime.now().isoformat()
    }).execute()
    
    # Clear Redis temp
    await redis.delete(body.temp_key)
    
    return {"saved": len(body.approved_insights)}
```

---

## 6. MEMORY INJECTION STRATEGY

### Cara Memilih Memory yang Relevan:

Memory dipilih berdasarkan dua faktor:
1. **Semantic similarity** — seberapa relevan memory dengan situasi saat ini (via pgvector)
2. **Importance score** — seberapa penting memory ini secara general

Formula ranking:
```
final_score = semantic_similarity * importance_score
```

Ini memastikan bahwa memory yang sangat relevan tapi tidak penting, tidak akan mengalahkan memory yang cukup relevan dan sangat penting.

### Berapa Memory yang Di-inject:

- **Call session:** 3-5 memory (menjaga prompt tetap lean untuk realtime performance)
- **AI Assistant chat:** 5-7 memory (bisa lebih karena tidak ada pressure realtime)
- **Training chat:** 0 memory (ini sesi untuk membuat memory baru, bukan membaca yang lama)
- **Proposal:** 3 memory paling relevan tentang client ini

### Format Injection:

Memory diformat sebagai bullet points yang ringkas:
```
RELEVANT MEMORIES FROM PAST INTERACTIONS:
• Client prefers concise answers — gets impatient with long explanations
• When discussing pricing, always lead with value before numbers
• Client has mentioned budget concerns twice — be prepared for negotiation
```

---

## 7. SLIDING WINDOW CONTEXT (AI ASSISTANT CHAT)

Untuk AI Assistant chat, kita menggunakan sliding window approach untuk short-term memory:

- Ambil 10 pesan terakhir dari `chat_messages` table
- Kirim sebagai part of `messages` array ke Claude API (bukan sebagai system prompt)
- Ini memberikan AI context tentang alur diskusi yang sedang berlangsung
- Tidak perlu cache untuk bagian ini karena selalu berubah

```python
async def get_conversation_window(project_id: str, limit: int = 10) -> List[dict]:
    """Ambil N pesan terakhir sebagai sliding window context"""
    
    result = await supabase.table("chat_messages")\
        .select("role, content")\
        .eq("project_id", project_id)\
        .eq("chat_type", "assistant")\
        .order("created_at", desc=True)\
        .limit(limit)\
        .execute()
    
    # Reverse agar urutan chronological (oldest first)
    messages = list(reversed(result.data))
    
    return [{"role": msg["role"], "content": msg["content"]} for msg in messages]
```

---

## 8. CONTINUOUS SUMMARIZATION (PANJANG SESSION)

Jika call session berlangsung sangat lama (lebih dari 1 jam), transkrip bisa menjadi sangat panjang dan mulai memakan banyak token. Solusinya: **periodic summarization**.

Setiap 50 utterances dari client, jalankan summarization:

```python
async def maybe_summarize_transcript(session_id: str, transcript: List[str]) -> List[str]:
    """
    Jika transcript sudah terlalu panjang, compress bagian lama
    dan pertahankan hanya bagian terbaru yang verbatim.
    """
    
    if len(transcript) < 50:
        return transcript  # Belum perlu summarize
    
    # Bagian lama yang akan di-compress
    old_part = transcript[:-20]  # Semua kecuali 20 terakhir
    recent_part = transcript[-20:]  # 20 utterances terakhir, pertahankan verbatim
    
    # Summarize bagian lama
    summary = await generate_transcript_summary(old_part)
    
    # Return: summary sebagai satu entry + recent verbatim
    return [f"[EARLIER IN CALL - SUMMARY]: {summary}"] + recent_part
```

---

## 9. OUTPUT PARSING

### Call Session — Parse JSON Response:

```python
def parse_call_session_response(response_text: str) -> dict:
    """
    Parse JSON response dari Claude untuk call session.
    Robust terhadap edge cases.
    """
    
    try:
        # Claude seharusnya return pure JSON
        data = json.loads(response_text)
        
        return {
            "indonesian": data.get("indonesian", ""),
            "english": data.get("english", ""),
            "tone_indicator": data.get("tone_indicator", "neutral"),
            "warning": data.get("warning", None)
        }
    
    except json.JSONDecodeError:
        # Fallback: coba ekstrak JSON dari teks jika ada markdown code block
        import re
        json_match = re.search(r'\{.*\}', response_text, re.DOTALL)
        if json_match:
            try:
                return json.loads(json_match.group())
            except:
                pass
        
        # Last resort fallback
        return {
            "indonesian": "Maaf, terjadi error dalam memproses respons. Silakan ulangi.",
            "english": "I'm processing that. Could you give me just a moment?",
            "tone_indicator": "neutral",
            "warning": None
        }
```

---

## 10. KNOWLEDGE BASE — PROMPT SYSTEM

### 10.1 Image Analysis Prompt (Claude Vision)

Digunakan di `knowledge_service.py → analyze_image_with_vision()` saat gambar baru diupload ke Knowledge Base.

```
[USER MESSAGE — multipart content]
Image: <image dari Supabase Storage URL>
Text: "Kamu sedang menganalisis gambar untuk Knowledge Base project '{project_title}'
      (tech stack: {tech_stack}).
      Tab: {tab_name}

      Berikan deskripsi teknikal yang detail dan actionable tentang apa yang ada di gambar ini.
      Fokus pada: komponen UI, alur data, arsitektur, struktur kode, atau informasi teknikal lainnya.
      Tulis dalam Bahasa Indonesia, padat dan jelas, minimal 3-5 kalimat."
```

**Catatan implementasi:**
- Tidak ada system prompt — request singkat, caching tidak digunakan untuk image analysis
- Output disimpan ke `knowledge_base_images.ai_description`
- Jika gambar sudah pernah dianalisis, deskripsi baru di-prefix `[UPDATE - YYYY-MM-DD]: ` sebelum deskripsi lama
- Model: `claude-sonnet-4-6` — sama dengan semua request lain
- Max tokens: 500 — cukup untuk deskripsi teknikal yang padat

---

### 10.2 Knowledge Base → Memory Extraction Prompt

Digunakan di `knowledge_service.py → process_tab_to_memories()` saat user klik tombol "Process" di sebuah tab.

```
[SYSTEM]
Kamu adalah AI yang mengekstrak insight teknikal dari dokumentasi project.

[USER]
Ekstrak 5-8 insight teknikal yang paling penting dan actionable dari Knowledge Base tab '{tab}' berikut:

=== Konten Tab {TAB_NAME} ===
{isi teks dari knowledge_base.content}

=== Deskripsi Gambar ===
{ai_description semua gambar is_processed=true, dipisah ---}

Format output sebagai list JSON:
[{"content": "insight dalam bahasa Indonesia", "importance_score": 0.7}, ...]
Tulis setiap insight dalam satu kalimat yang jelas dan spesifik.
```

**Catatan implementasi:**
- Hasil di-parse sebagai JSON array, setiap item disimpan ke `memories` dengan `context_type = 'knowledge'`
- `importance_score` default 0.7 untuk knowledge memories (lebih tinggi dari chat 0.5)
- Memory langsung bisa di-search via pgvector di Call Session dan AI Assistant

---

### 10.3 Demo Planner Prompt

Digunakan di `demo_service.py → generate_demo_plan_streaming()`.

```
[SYSTEM — di-cache]
Kamu adalah AI assistant untuk {brain.identity_text[:300]}.
Tugasmu adalah membuat Demo Plan yang detail dan praktis untuk membantu pemilik
mempresentasikan project kepada client.

[USER]
Buat Demo Plan lengkap untuk project berikut:

**Project:** {title}
**Client:** {client_name}
**Deskripsi:** {description}
**Tech Stack:** {tech_stack}

**Profil Client:**
- Gaya komunikasi: {communication_style}
- Level teknikal: {technical_level}/5
- Preferensi: {format_preference}

**Knowledge Base:**
### TAB: DEVELOPMENT
{content}
Gambar: {ai_descriptions}
[...5 tab...]

**Readiness Score:** {score}/100 ({recommendation})

Buat Demo Plan dengan 5 tahap:
1. **Opening** — cara membuka presentasi, poin utama yang harus disampaikan pertama
2. **Technical Walkthrough** — urutan fitur yang paling impresif, cara menjelaskan arsitektur
3. **Potential Questions** — pertanyaan yang kemungkinan ditanya client + jawaban terbaik
4. **Objection Handling** — cara menangani keberatan umum selama demo
5. **Closing** — cara menutup demo dan next steps yang harus diusulkan

Tulis dalam Bahasa Indonesia. Setiap tahap harus spesifik untuk project dan client ini.
```

**Catatan implementasi:**
- Response menggunakan **streaming** (`StreamingResponse` di FastAPI, `client.messages.stream` di Anthropic SDK)
- Setelah streaming selesai, hasil di-parse menjadi per-stage dan disimpan ke tabel `demo_plans`
- Readiness score dihitung sebelum prompt: `(filled_tabs/5 * 70) + (processed_images * 3)`, max 100

---

### 10.4 Demo Plan Injection ke Call Session

Digunakan di `routers/call.py` — saat `is_demo_call = True`, Demo Plan di-inject ke system prompt call session.

```
[Ditambahkan di akhir system prompt `build_call_session_system_prompt()`]

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
DEMO CALL MODE — DEMO PLAN CONTEXT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

THIS IS A DEMO CALL. The owner is presenting/demonstrating the project to the client.
Use the Demo Plan below to guide your suggestions.

**Opening**
{content}

**Technical Walkthrough**
{content}

**Potential Questions**
{content}

**Objection Handling**
{content}

**Closing**
{content}

During this demo call:
- Help the owner stay on the Demo Plan's flow
- When the client asks technical questions, answer confidently using the project knowledge
- If the client seems impressed, suggest the owner move to the next demo stage
- If the client raises an objection, use the Objection Handling section of the Demo Plan
```

**Catatan implementasi:**
- Demo Plan diambil dari `get_latest_demo_plan(project_id)` — selalu versi terbaru
- Section ini hanya muncul jika `is_demo_call = True` pada record `call_sessions`
- Section ini adalah bagian dari system prompt yang di-cache — tidak di user message

---

## 11. INSTRUKSI UNTUK CLAUDE CODE

Ketika mengimplementasikan AI Prompt System ini, Claude Code harus:

1. **Selalu gunakan prompt caching** — tidak ada excuse untuk tidak menggunakan prompt caching di mana pun system prompt ada
2. **Jaga system prompt tetap clean** — tidak ada instruksi yang ambigu atau redundant
3. **Selalu parse response dengan try-except** — API bisa return unexpected format
4. **Log semua prompt sizes** — untuk monitoring biaya dan optimasi
5. **Test semua edge cases** — apa yang terjadi jika client diam lama, jika koneksi terputus, jika Claude API lambat
6. **Jangan hardcode apapun** — semua konfigurasi prompt harus bisa diubah dari database Brain
7. **Monitor token usage** — log input_tokens dan output_tokens dari setiap response untuk analisis biaya

---

*Dokumen ini adalah spesifikasi lengkap AI Prompt System Proxie. Setiap perubahan pada prompt structure, model, atau strategy WAJIB dicatat di DECISIONS_LOG.md.*
