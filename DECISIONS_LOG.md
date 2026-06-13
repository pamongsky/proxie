# DECISIONS_LOG.md — Proxie
## Activity Log & Decisions Record
**Versi:** 1.1.0
**Dimulai:** Juni 2026

---

## ⚠️ WAJIB DIBACA OLEH SEMUA AGENT SEBELUM MULAI APAPUN

**Ini adalah instruksi yang tidak boleh diabaikan oleh agent atau tool apapun yang mengerjakan project Proxie — baik Claude Code, GitHub Copilot, Antigravity IDE, Cursor, atau tool lainnya.**

### LANGKAH WAJIB SEBELUM MULAI CODING:

1. **BACA seluruh file ini dari atas sampai bawah** — tanpa terkecuali. Ini adalah satu-satunya cara untuk tau apa yang sudah dikerjakan, siapa yang sudah mengerjakannya, dan keputusan apa yang sudah dibuat. Jangan asumsikan apapun sebelum membaca log ini.

2. **BACA semua file dokumentasi berikut sebelum menyentuh kode:**
   - `PRD.md` — fitur lengkap dan prinsip sistem
   - `ARCHITECTURE.md` — arsitektur teknikal
   - `SCHEMA.md` — database schema
   - `FOLDER_STRUCTURE.md` — struktur folder
   - `AI_PROMPT_SYSTEM.md` — sistem prompt AI
   - `TECH_DECISIONS.md` — keputusan teknikal yang sudah dibuat

3. **JANGAN pernah mengerjakan sesuatu yang sudah ada di log ini** tanpa alasan yang sangat kuat. Jika ingin mengubah sesuatu yang sudah dikerjakan agent lain, catat alasannya dengan jelas.

4. **CATAT semua aktivitas** di log ini sebelum atau sesaat setelah melakukan perubahan. Tidak ada pengecualian.

5. **JANGAN lupakan konteks** — setiap kali mulai sesi baru, baca log ini lagi. Agent tidak boleh lupa apa yang sudah terjadi di sesi sebelumnya.

---

## IDENTITAS AGENT YANG DIKENAL

Agent yang bisa mengerjakan project ini dan cara menulisnya di log:

- `[Claude Code]` — Claude Code CLI atau extension
- `[GitHub Copilot]` — GitHub Copilot di VS Code atau IDE lain
- `[Antigravity IDE]` — Antigravity IDE agent
- `[Cursor]` — Cursor AI editor
- `[GPT-4]` — ChatGPT atau GPT-4 based agent
- `[Gemini]` — Google Gemini based agent
- `[Manual]` — dikerjakan langsung oleh pemilik tanpa AI
- `[Unknown]` — jika tidak tau siapa yang mengerjakan (hindari ini)

**Jika ada agent baru yang tidak ada di daftar ini, tambahkan ke daftar di atas dan catat di log.**

---

## CARA MENGGUNAKAN DOKUMEN INI

Dokumen ini adalah **living document** — terus diupdate selama development berlangsung. Setiap entry di sini adalah catatan permanen yang tidak boleh dihapus.

### Format entry WAJIB (dengan identitas agent):

```
[TANGGAL] [AGENT] [TIPE] nama_file_atau_komponen
Deskripsi: apa yang dilakukan dan mengapa
Impact: file atau komponen lain yang terpengaruh (jika ada)
```

**Contoh yang benar:**
```
[2026-06-13] [Claude Code] CREATE backend/services/claude_service.py
Deskripsi: Setup Claude API client dengan prompt caching aktif untuk semua request
Impact: Semua fitur yang menyentuh Claude API

[2026-06-13] [GitHub Copilot] UPDATE frontend/components/call/TranscriptPanel.tsx
Deskripsi: Tambah auto-scroll behavior saat transcript baru masuk dari WebSocket
Impact: UX call session — user tidak perlu scroll manual

[2026-06-14] [Antigravity IDE] DECISION pakai httpx bukan requests untuk HTTP client
Deskripsi: httpx support async natively, lebih cocok untuk FastAPI async context
Impact: Semua HTTP calls di backend — ganti import di semua file yang pakai requests
```

**Contoh yang SALAH (tidak ada agent identity):**
```
[2026-06-13] CREATE backend/services/claude_service.py  ← SALAH, tidak ada [AGENT]
```

### Tipe entry:
- `CREATE` — file atau komponen baru dibuat
- `UPDATE` — file atau komponen yang ada diupdate
- `INSTALL` — package atau library baru diinstall
- `DECISION` — keputusan teknikal yang dibuat (dengan alasan)
- `REFACTOR` — kode yang di-refactor untuk alasan tertentu
- `FIX` — bug atau issue yang diperbaiki
- `REMOVE` — file, komponen, atau dependency yang dihapus
- `SCHEMA` — perubahan pada database schema
- `NOTE` — catatan penting yang tidak masuk kategori di atas

---

## LOG

### Inisialisasi Proyek — Dokumentasi Awal

```
[2026-06-12] [Claude] CREATE proxie-docs/PRD.md
Deskripsi: Product Requirements Document lengkap mencakup semua fitur, prinsip sistem,
           dan constraints yang harus diikuti selama development
Impact: Dokumen ini adalah referensi utama untuk semua keputusan product

[2026-06-12] [Claude] CREATE proxie-docs/ARCHITECTURE.md
Deskripsi: Arsitektur teknikal lengkap mencakup overview sistem, tech stack final,
           flow detail setiap fitur, Redis usage, Deepgram integration,
           audio capture browser, embedding & vector search, error handling, deployment
Impact: Referensi untuk semua implementasi teknikal

[2026-06-12] [Claude] CREATE proxie-docs/SCHEMA.md
Deskripsi: Database schema lengkap untuk semua 14 tabel dengan SQL CREATE statements,
           indexes, triggers, dan migration order yang jelas
Impact: Harus dijalankan di Supabase sebelum backend development dimulai

[2026-06-12] [Claude] CREATE proxie-docs/FOLDER_STRUCTURE.md
Deskripsi: Struktur folder lengkap untuk frontend (Next.js) dan backend (FastAPI)
           dengan penjelasan fungsi setiap file dan folder
Impact: Panduan untuk membuat struktur project dari awal

[2026-06-12] [Claude] CREATE proxie-docs/AI_PROMPT_SYSTEM.md
Deskripsi: Dokumentasi lengkap sistem prompt AI mencakup struktur prompt universal,
           implementasi prompt caching, prompt untuk setiap use case (call session,
           AI assistant, training, proposal, pre-call briefing, memory extraction,
           import conversation), memory injection strategy, dan output parsing
Impact: Referensi kritis untuk semua implementasi yang menyentuh Claude API

[2026-06-12] [Claude] CREATE proxie-docs/TECH_DECISIONS.md
Deskripsi: Dokumentasi 14 keputusan teknikal dengan alasan pemilihan dan alternatif
           yang ditolak — mencakup AI model, STT, backend, frontend, database,
           vector store, cache, deployment, auth, dan lainnya
Impact: Mencegah pertanyaan ulang tentang pilihan stack selama development

[2026-06-12] [Claude] CREATE proxie-docs/DECISIONS_LOG.md
Deskripsi: Dokumen ini — living log untuk semua aktivitas development
Impact: Tracking progress dan accountability selama development
```

---

### Update: Penambahan Fitur Import Conversation

```
[2026-06-12] [Claude] UPDATE PRD.md
Deskripsi: Tambah sub-fitur Import Conversation di Modul 2 (Projects) — tab baru
           di dalam project detail untuk paste dan import obrolan dari AI lain
           (Claude, ChatGPT, Gemini, dll). AI ekstrak insight → user review →
           confirm → simpan ke memories project tersebut. Raw conversation tidak
           disimpan, hanya insight hasil ekstrasinya.
Impact: Tab baru di project detail UI

[2026-06-12] [Claude] UPDATE FOLDER_STRUCTURE.md
Deskripsi: Tambah halaman import/page.tsx di dalam [id]/ route, tambah dua
           component baru (ImportConversationForm.tsx, ImportHistoryList.tsx)
           di components/projects/, tambah router import_conversation.py
           di backend/routers/
Impact: Struktur folder frontend dan backend

[2026-06-12] [Claude] UPDATE AI_PROMPT_SYSTEM.md
Deskripsi: Tambah section 5.8 — Import Conversation Prompt, lengkap dengan
           system prompt, user message template, dan flow implementasi backend
           (analyze endpoint + confirm endpoint dengan Redis sebagai temp storage)
Impact: Backend implementation untuk import conversation feature

[2026-06-12] [Claude] UPDATE SCHEMA.md
Deskripsi: Tambah TABLE 14 — conversation_imports untuk history import,
           update CHECK constraint di tabel memories untuk tambah
           context_type "import"
Impact: Database migration perlu dijalankan untuk table baru ini
```

---

### Update: Penambahan Agent Identity System

```
[2026-06-12] [Claude] UPDATE DECISIONS_LOG.md
Deskripsi: Tambah sistem identitas agent — setiap agent yang mengerjakan project
           (Claude Code, GitHub Copilot, Antigravity IDE, Cursor, dll) WAJIB
           mencantumkan identitasnya di setiap log entry. Tambah instruksi wajib
           baca dokumen ini sebelum mulai coding. Format entry diupdate untuk
           include [AGENT] di setiap baris.
Impact: Semua entry log berikutnya harus mengikuti format baru ini
```

---

### Setup Backend & Frontend — Sesi 2026-06-12 s/d 2026-06-13

```
[2026-06-12] [Claude Code] DECISION ganti OpenAI embeddings → Voyage AI
Deskripsi: OpenAI tidak ada free tier untuk API. Diganti ke Voyage AI yang gratis
           200 juta token. Model yang dipakai: voyage-4-lite (512 dimensi).
           Lebih cepat dari voyage-4-large, cocok untuk realtime call session.
Impact: utils/embeddings.py, requirements.txt, .env (OPENAI_API_KEY → VOYAGE_API_KEY)

[2026-06-12] [Claude Code] SCHEMA UPDATE memories.embedding
Deskripsi: Dimensi vector diubah dari 1536 (OpenAI) ke 512 (Voyage AI voyage-4-lite).
           SQL: ALTER TABLE memories DROP COLUMN embedding;
                ALTER TABLE memories ADD COLUMN embedding vector(512);
Impact: Supabase table memories — sudah dijalankan dan berhasil

[2026-06-12] [Claude Code] INSTALL backend dependencies
Deskripsi: Semua backend dependencies diinstall via pip ke venv:
           fastapi, uvicorn, anthropic, deepgram-sdk, supabase, redis,
           apscheduler, voyageai, httpx, pydantic, python-dotenv
Impact: backend/requirements.txt, backend/venv/

[2026-06-12] [Claude Code] CREATE backend/ (seluruh struktur)
Deskripsi: Seluruh backend FastAPI dibuat dari scratch mencakup:
           - main.py (FastAPI app, CORS, AuthMiddleware, lifespan scheduler)
           - db/supabase.py, db/redis.py (dengan InMemoryFallback)
           - middleware/auth.py (Bearer token, WebSocket auth via query param)
           - models/ (brain, project, milestone, call, memory, chat, proposal, phrase, ws_messages)
           - services/ (claude_service, prompt_builder, memory_service, deepgram_service,
             warning_service, health_score_service, client_persona_service)
           - utils/ (logger, formatters, embeddings, background_tasks)
           - routers/ (brain, projects, milestones, call, assistant, warnings,
             proposals, phrases, import_conversation, debrief)
           - scheduler/jobs.py (APScheduler: health score 1h, follow-up reminders 6h)
Impact: Seluruh backend — 30+ file dibuat

[2026-06-12] [Claude Code] NOTE backend berjalan sukses
Deskripsi: Backend ditest dengan uvicorn main:app --reload.
           GET /health → 200 OK. Semua scheduler berjalan.
           URL: http://127.0.0.1:8000
Impact: Siap digunakan oleh frontend

[2026-06-13] [Claude Code] CREATE frontend/ (struktur Next.js 16)
Deskripsi: Frontend Next.js disetup dengan:
           - TypeScript, Tailwind CSS v4, ESLint, App Router, src/ dir
           - Dependencies: framer-motion, lucide-react, zustand, @tanstack/react-query,
             axios, recharts, clsx, tailwind-merge, class-variance-authority,
             next-themes, @fontsource/inter, voyageai
           - src/app/globals.css — CSS variables based design system (indigo theme)
           - src/app/layout.tsx — Inter font, Providers wrapper
           - src/components/providers.tsx — React Query client
           - src/lib/api.ts — axios instance dengan auth header
           - src/lib/utils.ts — cn(), formatDate(), truncate()
           - src/components/layout/sidebar.tsx — animated sidebar dengan active indicator
           - src/components/layout/header.tsx — header dengan search & notif button
           - src/app/page.tsx — Dashboard page (greeting banner, stats, project list, quick actions)
           - frontend/.env.local — NEXT_PUBLIC_API_URL, NEXT_PUBLIC_AUTH_TOKEN
Impact: Frontend running di http://localhost:3000

[2026-06-13] [Claude Code] DECISION design system frontend
Deskripsi: Warna dominan Indigo (#6366f1). CSS variables based (tidak pakai Tailwind
           config karena Tailwind v4 breaking changes). Inline styles + CSS classes
           untuk komponen utama. Font: Inter. Radius: 10/14/20px. Shadow: custom CSS vars.
Impact: Seluruh frontend UI
```

---

### Penambahan Fitur: Knowledge Base, Demo Planner, Image Understanding — Sesi 2026-06-13

```
[2026-06-13] [Claude Code] DECISION tambah fitur Knowledge Base per project
Deskripsi: Setiap project punya Knowledge Base dengan 5 tab tetap (development,
           testing, deployment, maintenance, changelog). Setiap tab bisa isi teks
           (auto-save debounce 2s) + upload gambar maks 20 per tab. Tombol Process
           konversi isi tab menjadi memories (context_type = 'knowledge').
Impact: TABLE 15 knowledge_base, TABLE 16 knowledge_base_images,
        router knowledge.py, service knowledge_service.py,
        frontend halaman /knowledge, komponen ImageUploader, ImageGallery

[2026-06-13] [Claude Code] DECISION image limit 20 per tab
Deskripsi: Maksimal 20 gambar per tab × 5 tab = 100 gambar max per project.
           Batasan ini dipilih karena: cukup untuk semua screenshot/wireframe
           yang dibutuhkan dalam satu tab, biaya terkontrol (hanya bayar gambar
           yang dianalisis, bukan slot tersedia), dan 500 gambar total masih aman
           untuk free tier Supabase Storage. UI menampilkan counter "X/20".
Impact: Constraint logika di knowledge_service.py, counter di ImageGallery.tsx

[2026-06-13] [Claude Code] DECISION image history — tidak hapus deskripsi lama
Deskripsi: Ketika gambar diganti (delete + upload baru), deskripsi lama dari
           Claude Vision TIDAK dihapus. Deskripsi baru ditambahkan dengan prefix
           "[UPDATE - YYYY-MM-DD]: ". History lengkap tersimpan dalam satu field
           ai_description yang terus bertambah. Sama berlaku untuk update teks tab.
Impact: knowledge_service.py fungsi append_image_description(),
        di frontend ImageDescriptionModal menampilkan full history

[2026-06-13] [Claude Code] DECISION tambah fitur Demo Planner per project
Deskripsi: Feature on-demand — pemilik klik "Generate Demo Plan", AI membaca
           semua 5 tab KB + deskripsi gambar yang sudah diproses + client_persona,
           lalu generate Demo Plan dengan streaming response. Hasil disimpan di
           tabel demo_plans. Toggle is_demo_call di call session untuk inject
           Demo Plan ke system prompt saat demo call.
Impact: TABLE 17 demo_plans, column is_demo_call di call_sessions,
        router demo.py, service demo_service.py,
        frontend halaman /demo, komponen DemoPlanDisplay.tsx

[2026-06-13] [Claude Code] SCHEMA UPDATE memories + call_sessions
Deskripsi: 
  1. memories.context_type CHECK constraint ditambah 'knowledge'
     SQL: ALTER TABLE memories DROP CONSTRAINT memories_context_type_check;
          ALTER TABLE memories ADD CONSTRAINT memories_context_type_check
          CHECK (context_type IN ('call','chat','training','manual','import','knowledge'));
  2. call_sessions ditambah column is_demo_call:
     SQL: ALTER TABLE call_sessions ADD COLUMN is_demo_call BOOLEAN DEFAULT FALSE;
  3. memories.embedding dimensi sudah diubah ke vector(512) di sesi sebelumnya
  4. search_memories function signature sudah diupdate ke vector(512)
Impact: Supabase — perlu jalankan migration SQL ini sebelum implement backend

[2026-06-13] [Claude Code] UPDATE semua file dokumentasi .md
Deskripsi: Semua file dokumentasi diupdate dengan fitur baru:
           - PRD.md: tambah Modul 14 (Knowledge Base) dan Modul 15 (Demo Planner)
           - SCHEMA.md: tambah TABLE 15/16/17, update constraints, update migration order
           - FOLDER_STRUCTURE.md: tambah halaman /knowledge, /demo, komponen dan services baru
           - DECISIONS_LOG.md: catat semua keputusan baru (file ini)
           - ARCHITECTURE.md: ✅ SELESAI — tambah section 9 (Knowledge Base flow detail),
             update embeddings ke Voyage AI, update section 3.1 (REST API list)
Impact: Dokumentasi project up to date dengan fitur terbaru

[2026-06-13] [Claude Code] UPDATE services/prompt_builder.py — Demo Call Mode
Deskripsi: Tambah helper _build_demo_plan_section() dan parameter opsional
           demo_plan: Optional[str] = None ke build_call_session_system_prompt().
           Jika demo_plan diisi, section "DEMO CALL MODE" otomatis muncul di akhir
           system prompt dengan instruksi khusus untuk context demo presentation.
           Jika None (call biasa), prompt tidak berubah sama sekali.
Impact: routers/call.py (yang memanggil fungsi ini), semua call session

[2026-06-13] [Claude Code] UPDATE routers/call.py — is_demo_call support
Deskripsi: Tambah StartCallRequest Pydantic model dengan field is_demo_call: bool = False.
           POST /call/start/{project_id} kini menerima body opsional — jika is_demo_call=True,
           flag tersimpan ke tabel call_sessions. WebSocket handler membaca flag ini,
           jika True fetch Demo Plan terbaru via get_latest_demo_plan() dan inject ke system prompt.
Impact: Frontend harus kirim {is_demo_call: true} saat start session dari halaman demo

[2026-06-13] [Claude Code] INSTALL python-multipart
Deskripsi: Diperlukan untuk FastAPI UploadFile (file upload endpoint di knowledge.py).
           Tanpa package ini, router tidak bisa di-load saat startup.
Impact: backend/requirements.txt diupdate, wajib ada di production

[2026-06-13] [Claude Code] UPDATE AI_PROMPT_SYSTEM.md
Deskripsi: Tambah Section 10 baru dengan dokumentasi 4 prompt baru:
           10.1 Image Analysis (Claude Vision), 10.2 KB→Memory Extraction,
           10.3 Demo Planner, 10.4 Demo Plan Injection ke Call Session.
           Section 10 (lama) diubah nomor menjadi Section 11.
Impact: Referensi untuk semua implementasi yang menyentuh KB dan Demo features
```

---

## AREA YANG PERLU DIISI SELAMA DEVELOPMENT

Area-area berikut belum ada keputusan finalnya dan harus diputuskan saat implementasi. Setiap keputusan yang dibuat HARUS dicatat di dokumen ini:

1. ~~**Embedding model yang digunakan**~~ — ✅ RESOLVED: Voyage AI voyage-4-lite
2. ~~**Dimensi vector**~~ — ✅ RESOLVED: 512 dimensi
3. **Redis provider untuk production** — Redis Cloud free tier atau Railway Redis add-on
4. **BlackHole setup documentation** — perlu ditulis untuk user macOS
5. **Auth token management** — bagaimana token dirotasi jika diperlukan
6. **Error monitoring** — apakah perlu Sentry atau cukup Railway logs
7. **Rate limiting** — apakah perlu implementasi rate limiting untuk Claude API calls

---

## TEMPLATE UNTUK ENTRY BARU

Copy dan isi template ini setiap kali ada aktivitas:

```
[TANGGAL] [NAMA AGENT] [TIPE] nama_komponen
Deskripsi: 
Impact: 
```

---

*Dokumen ini harus diupdate SETIAP KALI ada perubahan apapun pada codebase. Tidak ada pengecualian. Setiap agent yang masuk ke project ini WAJIB membaca dokumen ini dari awal sebelum mengerjakan apapun.*
