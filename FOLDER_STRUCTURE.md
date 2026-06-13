# FOLDER_STRUCTURE.md — Proxie
## Folder Structure Document
**Versi:** 1.0.0
**Tanggal:** Juni 2026

---

## OVERVIEW

Proxie terdiri dari dua aplikasi terpisah dalam satu monorepo:
- `frontend/` — Next.js application, deploy ke Vercel
- `backend/` — FastAPI application, deploy ke Railway

```
proxie/
├── frontend/
├── backend/
├── docker-compose.yml          ← Redis untuk local development
├── .gitignore
└── README.md
```

---

## FRONTEND STRUCTURE (Next.js)

```
frontend/
├── app/                                    ← Next.js App Router
│   │
│   ├── layout.tsx                          ← Root layout — wraps seluruh app
│   │                                         Setup: font, global providers, auth check
│   │
│   ├── page.tsx                            ← Root redirect ke /dashboard
│   │
│   ├── (dashboard)/                        ← Route group untuk halaman utama
│   │   │                                     Semua halaman dalam group ini share layout dashboard
│   │   │
│   │   ├── layout.tsx                      ← Dashboard layout — sidebar + top nav
│   │   │                                     Render sidebar, header, dan outlet untuk konten
│   │   │
│   │   ├── page.tsx                        ← Halaman Dashboard Utama (/dashboard)
│   │   │                                     Tampil: daftar project dengan health score,
│   │   │                                     follow-up reminders yang pending,
│   │   │                                     quick stats (active projects, upcoming deadlines)
│   │   │
│   │   ├── brain/
│   │   │   └── page.tsx                    ← Halaman Brain (/dashboard/brain)
│   │   │                                     Tampil: form identity/CV, persona rules manager,
│   │   │                                     don'ts manager, communication style,
│   │   │                                     link ke training chat
│   │   │
│   │   ├── brain/
│   │   │   └── training/
│   │   │       └── page.tsx                ← Training Chat (/dashboard/brain/training)
│   │   │                                     Chat interface khusus untuk melatih AI
│   │   │                                     Berbeda dari AI Assistant — ini untuk kalibrasi persona
│   │   │
│   │   ├── projects/
│   │   │   │
│   │   │   ├── page.tsx                    ← Daftar semua project (/dashboard/projects)
│   │   │   │                                 Grid/list kartu project dengan: nama, client,
│   │   │   │                                 status, health score, deadline, last contact
│   │   │   │                                 Tombol: Create New Project
│   │   │   │
│   │   │   ├── new/
│   │   │   │   └── page.tsx                ← Buat project baru (/dashboard/projects/new)
│   │   │   │                                 Form: satu text area besar untuk paste info project
│   │   │   │                                 AI analisis → tampil hasil ekstraksi untuk di-review
│   │   │   │                                 Konfirmasi → simpan project
│   │   │   │
│   │   │   └── [id]/                       ← Dynamic route per project
│   │   │       │
│   │   │       ├── layout.tsx              ← Layout untuk semua halaman project ini
│   │   │       │                             Tampil: project header (nama, client, status, health score)
│   │   │       │                             Tab navigation: Overview, Assistant, Call, Warnings, Files
│   │   │       │
│   │   │       ├── page.tsx                ← Overview project (/dashboard/projects/[id])
│   │   │       │                             Tampil: semua detail project, milestones timeline,
│   │   │       │                             client persona summary, recent call sessions,
│   │   │       │                             quick action buttons
│   │   │       │
│   │   │       ├── assistant/
│   │   │       │   └── page.tsx            ← AI Assistant chat (/dashboard/projects/[id]/assistant)
│   │   │       │                             Chat interface dengan AI yang sudah tau konteks project
│   │   │       │                             Streaming response, history chat, context panel
│   │   │       │
│   │   │       ├── call/
│   │   │       │   └── page.tsx            ← Call Session (/dashboard/projects/[id]/call)
│   │   │       │                             Halaman utama call: pre-call briefing, start session,
│   │   │       │                             dual panel (transcript + suggestion), tone meter,
│   │   │       │                             warning panel, phrase bank, confidence booster
│   │   │       │
│   │   │       ├── warnings/
│   │   │       │   └── page.tsx            ← Warning History (/dashboard/projects/[id]/warnings)
│   │   │       │                             Daftar semua warning yang pernah muncul
│   │   │       │                             Filter by type, sortable by date
│   │   │       │                             AI insights tentang pattern warning client ini
│   │   │       │
│   │   │       ├── proposal/
│   │   │       │   └── page.tsx            ← Proposal Generator (/dashboard/projects/[id]/proposal)
│   │   │       │                             Trigger generate proposal, tampil hasil,
│   │   │       │                             history proposal yang pernah digenerate
│   │   │       │
│   │   │       ├── import/
│   │   │       │   └── page.tsx            ← Import Conversation (/dashboard/projects/[id]/import)
│   │   │       │                             Paste obrolan dari Claude/ChatGPT/Gemini/AI lain
│   │   │       │                             AI ekstrak insight → tampil untuk di-review
│   │   │       │                             Confirm → simpan ke memories project ini
│   │   │       │                             History semua import yang pernah dilakukan
│   │   │       │
│   │   │       ├── knowledge/
│   │   │       │   └── page.tsx            ← Knowledge Base (/dashboard/projects/[id]/knowledge)
│   │   │       │                             5 tab: development, testing, deployment, maintenance, changelog
│   │   │       │                             Setiap tab: text area + image gallery (0/20 counter)
│   │   │       │                             Tombol Process per tab → konversi ke memories
│   │   │       │                             Tombol Generate Demo Plan → buka Demo Planner
│   │   │       │
│   │   │       ├── demo/
│   │   │       │   └── page.tsx            ← Demo Planner (/dashboard/projects/[id]/demo)
│   │   │       │                             Tampil Demo Plan terbaru + history semua versi
│   │   │       │                             Tombol Generate → streaming response baru
│   │   │       │                             Toggle is_demo_call untuk call session berikutnya
│   │   │       │
│   │   │       └── debrief/
│   │   │           └── page.tsx            ← Post-Project Debrief (/dashboard/projects/[id]/debrief)
│   │   │                                     Hanya muncul jika project status = completed
│   │   │                                     Trigger generate debrief, tampil hasil analisis
│   │   │
│   │   └── phrases/
│   │       └── page.tsx                    ← Phrase Bank Manager (/dashboard/phrases)
│   │                                         CRUD untuk quick phrases yang digunakan saat call
│   │                                         Preview bahasa ID dan EN untuk setiap phrase
│   │
│   └── api/                                ← Next.js API Routes (minimal, hanya untuk hal simpel)
│       └── health/
│           └── route.ts                    ← Health check endpoint
│
├── components/                             ← Semua React components
│   │
│   ├── ui/                                 ← Base UI components dari shadcn/ui
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── input.tsx
│   │   ├── textarea.tsx
│   │   ├── badge.tsx
│   │   ├── dialog.tsx
│   │   ├── tabs.tsx
│   │   ├── toast.tsx
│   │   └── ... (semua shadcn components)
│   │
│   ├── layout/                             ← Layout components
│   │   ├── Sidebar.tsx                     ← Sidebar navigasi utama
│   │   │                                     Link ke: Dashboard, Projects, Brain, Phrases
│   │   ├── Header.tsx                      ← Top header dengan breadcrumb
│   │   └── DashboardShell.tsx              ← Wrapper untuk konten halaman
│   │
│   ├── brain/                              ← Components untuk halaman Brain
│   │   ├── IdentityForm.tsx                ← Form untuk input CV/bio
│   │   ├── RulesManager.tsx                ← CRUD persona rules dan don'ts
│   │   └── TrainingChatInterface.tsx       ← Chat interface untuk training
│   │
│   ├── projects/                           ← Components untuk project management
│   │   ├── ProjectCard.tsx                 ← Kartu project di halaman list
│   │   │                                     Tampil: nama, client, health score indicator, deadline
│   │   ├── ProjectGrid.tsx                 ← Grid/list dari ProjectCard
│   │   ├── NewProjectForm.tsx              ← Form create project baru dengan text area besar
│   │   ├── ProjectAnalysisReview.tsx       ← Tampil hasil AI extraction untuk di-review
│   │   ├── ProjectHeader.tsx               ← Header project dengan status dan health score
│   │   ├── HealthScoreIndicator.tsx        ← Visual indicator health score dengan warna
│   │   ├── MilestoneTimeline.tsx           ← Timeline milestone project
│   │   ├── ClientPersonaPanel.tsx          ← Tampil profil karakter client
│   │   ├── ProjectEditForm.tsx             ← Form edit detail project
│   │   ├── ImportConversationForm.tsx      ← Form untuk paste dan import obrolan dari AI lain
│   │   │                                     Text area besar untuk paste obrolan
│   │   │                                     Tombol analyze → tampil hasil ekstraksi insight
│   │   │                                     Checklist insight yang bisa di-deselect sebelum confirm
│   │   │                                     Tombol confirm → simpan ke memories project
│   │   └── ImportHistoryList.tsx           ← Daftar history import yang pernah dilakukan
│   │                                         Tampil: tanggal import, jumlah insight yang diekstrak
│   │
│   ├── knowledge/                          ← Components untuk Knowledge Base
│   │   ├── KnowledgeTabContent.tsx         ← Konten satu tab (text area + image gallery)
│   │   │                                     Auto-save debounce 2 detik untuk text
│   │   │                                     Tombol Process untuk konversi ke memories
│   │   ├── ImageUploader.tsx               ← Komponen upload gambar
│   │   │                                     Drag & drop atau klik pilih file
│   │   │                                     Validasi: maks 5MB, PNG/JPG/WebP
│   │   │                                     Progress upload indicator
│   │   ├── ImageGallery.tsx                ← Grid gambar yang sudah diupload
│   │   │                                     Counter "X/20" di header
│   │   │                                     Setiap gambar: thumbnail + status (analyzed/pending)
│   │   │                                     Tombol delete per gambar
│   │   ├── ImageDescriptionModal.tsx       ← Modal untuk lihat deskripsi lengkap dari Claude Vision
│   │   │                                     Tampil: gambar + deskripsi AI + history update
│   │   └── DemoPlanDisplay.tsx             ← Tampil hasil Demo Plan dalam format terstruktur
│   │                                         Per-stage accordion, readiness score, rekomendasi
│   │
│   ├── call/                               ← Components untuk Call Session — paling kompleks
│   │   │
│   │   ├── CallSessionPage.tsx             ← Main component yang orchestrate semua sub-components
│   │   │
│   │   ├── PreCallBriefing.tsx             ← Panel pre-call briefing sebelum start session
│   │   │                                     Tampil: summary project, client insights,
│   │   │                                     kemungkinan topik, confidence booster
│   │   │
│   │   ├── CallControls.tsx                ← Tombol Start/End session, status indicator
│   │   │                                     Tampil connection status: Deepgram, Claude, WebSocket
│   │   │
│   │   ├── TranscriptPanel.tsx             ← Panel kiri — transkrip realtime
│   │   │                                     Tampil teks yang baru masuk, scroll otomatis ke bawah
│   │   │                                     Interim transcripts ditampilkan dengan opacity berbeda
│   │   │
│   │   ├── SuggestionPanel.tsx             ← Panel kanan — suggestion jawaban dari AI
│   │   │                                     Layout: Bahasa Indonesia di atas, Inggris di bawah
│   │   │                                     Loading state saat AI sedang generate
│   │   │                                     User bisa ketik feedback ke AI di bagian bawah panel
│   │   │
│   │   ├── WarningBanner.tsx               ← Banner warning yang muncul di atas layar
│   │   │                                     Hanya satu warning aktif di satu waktu
│   │   │                                     Tidak auto-dismiss, user yang close manual
│   │   │                                     Animasi masuk yang jelas (tidak tiba-tiba muncul)
│   │   │
│   │   ├── ToneMeter.tsx                   ← Indikator mood/tone client
│   │   │                                     Visual: label + warna (hijau=positive, dll)
│   │   │
│   │   ├── PhraseBank.tsx                  ← Panel phrase bank saat call
│   │   │                                     Tombol-tombol quick phrase
│   │   │                                     Klik → inject ke suggestion panel
│   │   │
│   │   └── KeywordTrigger.tsx              ← Input untuk ketik keyword (deadline, rate, dll)
│   │                                         Enter keyword → pull info relevan dari project
│   │
│   ├── assistant/                          ← Components untuk AI Assistant chat
│   │   ├── AssistantChatInterface.tsx      ← Main chat interface
│   │   │                                     Streaming response display
│   │   │                                     Chat history dengan auto-scroll
│   │   ├── MessageBubble.tsx               ← Individual message bubble (user vs assistant)
│   │   └── AssistantContextPanel.tsx       ← Panel samping yang tampil konteks project aktif
│   │
│   ├── warnings/                           ← Components untuk warning history
│   │   ├── WarningHistoryList.tsx          ← Daftar warning dengan filter dan sort
│   │   ├── WarningItem.tsx                 ← Individual warning item dengan expand untuk detail
│   │   └── WarningPatternInsight.tsx       ← AI insight tentang pattern warning client ini
│   │
│   └── shared/                             ← Components yang dipakai di banyak tempat
│       ├── LoadingSpinner.tsx              ← Spinner loading
│       ├── EmptyState.tsx                  ← Tampilan ketika tidak ada data
│       ├── ConfirmDialog.tsx               ← Dialog konfirmasi untuk aksi destructive
│       ├── StatusBadge.tsx                 ← Badge untuk status project (Active, On Hold, dll)
│       └── CopyButton.tsx                 ← Tombol copy teks ke clipboard
│
├── hooks/                                  ← Custom React hooks
│   ├── useCallSession.ts                   ← Hook utama untuk manage call session
│   │                                         Handle: WebSocket connection, audio capture,
│   │                                         transcript state, suggestion state, warning state
│   │
│   ├── useWebSocket.ts                     ← Generic WebSocket hook dengan auto-reconnect
│   │                                         Exponential backoff: 1s → 2s → 4s → max 10s
│   │
│   ├── useAudioCapture.ts                  ← Hook untuk capture system audio via getDisplayMedia
│   │                                         Handle permissions, MediaRecorder, audio streaming
│   │
│   ├── useAssistantChat.ts                 ← Hook untuk AI Assistant chat dengan streaming
│   │
│   └── useProject.ts                       ← Hook untuk fetch dan manage data project
│
├── lib/                                    ← Utility libraries dan configurations
│   ├── supabase.ts                         ← Supabase client initialization
│   │                                         Export: supabase client instance
│   │
│   ├── api.ts                              ← HTTP client untuk komunikasi ke FastAPI
│   │                                         Axios instance dengan base URL dan auth header
│   │                                         Semua fungsi API call ada di sini
│   │
│   ├── websocket.ts                        ← WebSocket client utilities
│   │
│   └── utils.ts                            ← Helper functions umum
│                                             Format date, truncate text, dll
│
├── store/                                  ← Zustand global state
│   ├── callSessionStore.ts                 ← State untuk call session yang sedang berjalan
│   │                                         Fields: isActive, transcript, suggestions,
│   │                                         activeWarning, toneIndicator, sessionId
│   │
│   └── appStore.ts                         ← Global app state
│                                             Fields: activeProjectId, notifications
│
├── types/                                  ← TypeScript type definitions
│   ├── project.types.ts                    ← Types untuk Project, Milestone, ClientPersona
│   ├── brain.types.ts                      ← Types untuk Brain data
│   ├── call.types.ts                       ← Types untuk CallSession, Warning, Suggestion
│   ├── memory.types.ts                     ← Types untuk Memory
│   └── api.types.ts                        ← Types untuk API request/response
│
├── public/                                 ← Static assets
│   └── favicon.ico
│
├── .env.local                              ← Environment variables (tidak di-commit)
│   # NEXT_PUBLIC_API_URL=http://localhost:8000
│   # NEXT_PUBLIC_WS_URL=ws://localhost:8000
│
├── next.config.js
├── tailwind.config.js
├── tsconfig.json
└── package.json
```

---

## BACKEND STRUCTURE (FastAPI)

```
backend/
├── main.py                                 ← Entry point FastAPI application
│                                             Setup: app instance, CORS, middleware,
│                                             include semua routers, startup events
│
├── routers/                                ← Route handlers — hanya handle HTTP/WS logic
│   │                                         Tidak ada business logic di sini
│   │                                         Semua logic ada di services/
│   │
│   ├── brain.py                            ← Routes untuk Brain data
│   │                                         GET /brain — ambil brain data
│   │                                         PUT /brain — update brain data
│   │                                         Routes untuk training chat
│   │
│   ├── projects.py                         ← Routes untuk project CRUD
│   │                                         GET /projects — list semua project
│   │                                         POST /projects — create project baru
│   │                                         GET /projects/{id} — detail project
│   │                                         PUT /projects/{id} — update project
│   │                                         DELETE /projects/{id} — hapus project
│   │                                         POST /projects/analyze — AI analyze raw input
│   │
│   ├── milestones.py                       ← Routes untuk milestone management
│   │                                         CRUD milestones per project
│   │
│   ├── call.py                             ← WebSocket handler untuk call session
│   │                                         WS /ws/call/{session_id} — main call WebSocket
│   │                                         POST /call/start/{project_id} — buat session baru
│   │                                         POST /call/end/{session_id} — akhiri session
│   │                                         GET /call/sessions/{project_id} — history sessions
│   │                                         GET /call/session/{session_id} — detail session
│   │
│   ├── assistant.py                        ← WebSocket handler untuk AI Assistant chat
│   │                                         WS /ws/assistant/{project_id} — chat WebSocket
│   │                                         GET /assistant/messages/{project_id} — load history
│   │
│   ├── warnings.py                         ← Routes untuk warning history
│   │                                         GET /warnings/{project_id} — semua warnings
│   │                                         GET /warnings/session/{session_id} — warnings per session
│   │
│   ├── proposals.py                        ← Routes untuk proposal generator
│   │                                         POST /proposals/generate/{project_id} — generate
│   │                                         GET /proposals/{project_id} — history proposals
│   │
│   ├── phrases.py                          ← Routes untuk phrase bank CRUD
│   │                                         GET /phrases — semua phrases
│   │                                         POST /phrases — tambah phrase baru
│   │                                         PUT /phrases/{id} — update phrase
│   │                                         DELETE /phrases/{id} — hapus phrase
│   │
│   ├── files.py                            ← Routes untuk file upload/management
│   │                                         POST /files/upload/{project_id} — upload file
│   │                                         GET /files/{project_id} — list files
│   │                                         DELETE /files/{id} — hapus file
│   │
│   ├── import_conversation.py              ← Routes untuk import conversation
│   │                                         POST /import/analyze/{project_id} — analisis obrolan
│   │                                         (terima raw teks, return list insight hasil ekstraksi)
│   │                                         POST /import/confirm/{project_id} — konfirmasi simpan
│   │                                         (terima list insight yang sudah di-approve, simpan ke memories)
│   │                                         GET /import/history/{project_id} — history semua import
│   │
│   ├── debrief.py                          ← Routes untuk post-project debrief
│   │                                         POST /debrief/generate/{project_id} — generate
│   │                                         GET /debrief/{project_id} — ambil debrief
│   │
│   ├── knowledge.py                        ← Routes untuk Knowledge Base
│   │                                         GET /knowledge/{project_id} — ambil semua tab KB
│   │                                         GET /knowledge/{project_id}/{tab} — ambil satu tab
│   │                                         PUT /knowledge/{project_id}/{tab} — update konten teks tab
│   │                                         POST /knowledge/{project_id}/{tab}/images — upload gambar
│   │                                         DELETE /knowledge/images/{image_id} — hapus gambar
│   │                                         POST /knowledge/{project_id}/{tab}/process — proses tab → memories
│   │                                         POST /knowledge/{project_id}/{tab}/analyze-image — analyze gambar dengan Claude Vision
│   │
│   └── demo.py                             ← Routes untuk Demo Planner
│                                             POST /demo/generate/{project_id} — generate Demo Plan (streaming)
│                                             GET /demo/{project_id} — ambil Demo Plan terbaru
│                                             GET /demo/history/{project_id} — semua versi Demo Plan
│
├── services/                               ← Business logic — semua logic ada di sini
│   │
│   ├── claude_service.py                   ← Semua interaksi dengan Claude API
│   │                                         Functions:
│   │                                         - call_claude_with_caching() — main function dengan caching
│   │                                         - call_claude_streaming() — untuk streaming response
│   │                                         - keep_cache_alive() — silent ping untuk maintain cache
│   │                                         - extract_memories_from_text() — ekstrak insight jadi memories
│   │                                         - generate_summary() — summarize call transcript
│   │                                         - generate_proposal() — generate proposal text
│   │                                         - generate_debrief() — generate post-project analysis
│   │                                         - generate_pre_call_briefing() — pre-call briefing
│   │                                         - generate_follow_up_email() — draft follow-up email
│   │
│   ├── deepgram_service.py                 ← Integrasi dengan Deepgram STT
│   │                                         Functions:
│   │                                         - create_deepgram_connection() — setup WebSocket ke Deepgram
│   │                                         - process_audio_chunk() — kirim audio chunk ke Deepgram
│   │                                         - handle_transcript_event() — proses transcript dari Deepgram
│   │                                         - close_deepgram_connection() — tutup connection
│   │
│   ├── memory_service.py                   ← Manajemen memory system
│   │                                         Functions:
│   │                                         - search_relevant_memories() — semantic search pgvector
│   │                                         - save_memory() — simpan memory baru + generate embedding
│   │                                         - consolidate_memories() — proses memories setelah session
│   │                                         - generate_embedding() — generate vector dari teks
│   │
│   ├── prompt_builder.py                   ← Build prompt untuk setiap jenis request ke Claude
│   │                                         Functions:
│   │                                         - build_call_session_prompt() — prompt untuk call session
│   │                                         - build_assistant_chat_prompt() — prompt untuk AI chat
│   │                                         - build_training_chat_prompt() — prompt untuk training
│   │                                         - build_proposal_prompt() — prompt untuk generate proposal
│   │                                         - build_pre_briefing_prompt() — prompt untuk pre-call briefing
│   │                                         - format_brain_as_system_prompt() — format brain data
│   │
│   ├── warning_service.py                  ← Deteksi dan manajemen warning
│   │                                         Functions:
│   │                                         - parse_warning_from_claude_response() — parse warning dari response Claude
│   │                                         - save_warning() — simpan warning ke DB
│   │                                         - get_warning_patterns() — analisis pattern untuk learning
│   │
│   ├── health_score_service.py             ← Kalkulasi health score project
│   │                                         Functions:
│   │                                         - calculate_health_score() — hitung skor berdasarkan semua faktor
│   │                                         - update_all_project_scores() — update semua project (scheduled)
│   │
│   ├── client_persona_service.py           ← Update dan manajemen client persona
│   │                                         Functions:
│   │                                         - update_persona_from_session() — update persona setelah call
│   │                                         - get_or_create_persona() — ambil atau buat persona baru
│   │
│   ├── project_analyzer_service.py         ← Analisis raw project input menggunakan AI
│   │                                         Functions:
│   │                                         - analyze_project_input() — extract info dari raw text
│   │                                         - format_extracted_data() — format hasil extraction
│   │
│   ├── knowledge_service.py                ← Business logic untuk Knowledge Base
│   │                                         Functions:
│   │                                         - get_or_create_kb_tab() — ambil atau buat KB tab
│   │                                         - update_kb_content() — update teks tab
│   │                                         - upload_kb_image() — upload ke Supabase Storage
│   │                                         - delete_kb_image() — hapus gambar dari storage + DB
│   │                                         - analyze_image_with_vision() — kirim ke Claude Vision
│   │                                         - append_image_description() — update deskripsi dengan history
│   │                                         - process_tab_to_memories() — konversi KB tab → memories
│   │                                         - get_image_count_per_tab() — hitung gambar per tab
│   │
│   └── demo_service.py                     ← Business logic untuk Demo Planner
│                                             Functions:
│                                             - build_kb_context() — kumpulkan semua KB data untuk prompt
│                                             - generate_demo_plan() — call Claude dengan streaming
│                                             - save_demo_plan() — simpan hasil ke demo_plans table
│                                             - get_latest_demo_plan() — ambil versi terbaru
│                                             - calculate_readiness_score() — hitung readiness dari KB completeness
│
├── models/                                 ← Pydantic models untuk request/response validation
│   │
│   ├── brain.py                            ← BrainData, BrainUpdateRequest, PersonaRule, Dont
│   ├── project.py                          ← Project, ProjectCreate, ProjectUpdate, ProjectResponse
│   ├── milestone.py                        ← Milestone, MilestoneCreate, MilestoneUpdate
│   ├── call.py                             ← CallSession, CallWarning, Suggestion, ToneIndicator
│   ├── memory.py                           ← Memory, MemoryCreate, MemorySearchResult
│   ├── chat.py                             ← ChatMessage, ChatMessageCreate
│   ├── proposal.py                         ← Proposal, ProposalCreate
│   ├── phrase.py                           ← Phrase, PhraseCreate, PhraseUpdate
│   ├── knowledge.py                        ← KnowledgeBase, KnowledgeBaseImage, KBImageUpload, KBProcessRequest
│   ├── demo.py                             ← DemoPlan, DemoPlanStage, DemoGenerateRequest
│   └── ws_messages.py                      ← WebSocket message types (JSON schema untuk WS events)
│                                             Contoh: TranscriptMessage, SuggestionMessage, WarningMessage
│
├── db/                                     ← Database connection dan utilities
│   ├── supabase.py                         ← Supabase client initialization dan connection
│   │                                         Export: supabase async client instance
│   └── redis.py                            ← Redis client initialization
│                                             Export: redis client instance
│                                             Helper functions: get, set, append, delete, exists
│
├── middleware/                             ← FastAPI middleware
│   └── auth.py                             ← Simple bearer token authentication
│                                             Check Authorization header di setiap request
│                                             Skip untuk OPTIONS (CORS preflight)
│
├── utils/                                  ← Helper utilities
│   ├── embeddings.py                       ← Generate embeddings untuk pgvector
│   │                                         Wrap embedding API (OpenAI/Gemini/Voyage)
│   │                                         Normalize vector output
│   │
│   ├── background_tasks.py                 ← Background job definitions
│   │                                         - run_post_call_processing() — semua post-call jobs
│   │                                         - run_memory_consolidation() — extract + simpan memories
│   │                                         - run_health_score_update() — update health scores
│   │
│   ├── formatters.py                       ← Utility untuk format data
│   │                                         Format timestamp, truncate text, dll
│   │
│   └── logger.py                           ← Logging configuration
│                                             Setup structured logging dengan level per environment
│
├── scheduler/                              ← APScheduler untuk scheduled jobs
│   └── jobs.py                             ← Definisi dan setup scheduled jobs
│                                             - health_score_job: setiap 1 jam
│                                             - follow_up_reminder_job: setiap 6 jam
│
├── .env                                    ← Environment variables (tidak di-commit)
│   # ANTHROPIC_API_KEY=
│   # DEEPGRAM_API_KEY=
│   # SUPABASE_URL=
│   # SUPABASE_KEY=
│   # REDIS_URL=
│   # AUTH_TOKEN=
│   # VOYAGE_API_KEY=
│   # ENVIRONMENT=development
│
├── requirements.txt                        ← Python dependencies
│   # fastapi
│   # uvicorn[standard]
│   # python-dotenv
│   # anthropic
│   # deepgram-sdk
│   # supabase
│   # redis
│   # httpx
│   # apscheduler
│   # pydantic
│   # openai (untuk embeddings, opsional)
│
└── Procfile                                ← Untuk Railway deployment
    # web: uvicorn main:app --host 0.0.0.0 --port $PORT
```

---

## DOCKER COMPOSE (Local Development)

```yaml
# docker-compose.yml — di root project
version: '3.8'

services:
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    command: redis-server --appendonly yes

volumes:
  redis_data:
```

Untuk local development, jalankan:
```bash
docker-compose up -d  # Start Redis
cd backend && uvicorn main:app --reload  # Start FastAPI
cd frontend && npm run dev  # Start Next.js
```

---

## NAMING CONVENTIONS

### Frontend:
- Components: PascalCase (contoh: `TranscriptPanel.tsx`)
- Hooks: camelCase dengan prefix "use" (contoh: `useCallSession.ts`)
- Types: PascalCase dengan suffix sesuai jenis (contoh: `ProjectResponse`, `CallWarning`)
- Files: kebab-case untuk non-components (contoh: `api.ts`, `call-session-store.ts`)

### Backend:
- Files: snake_case (contoh: `claude_service.py`, `project_analyzer_service.py`)
- Classes: PascalCase (contoh: `ClaudeService`, `MemoryService`)
- Functions: snake_case (contoh: `build_call_session_prompt`, `search_relevant_memories`)
- Constants: UPPER_SNAKE_CASE (contoh: `MAX_MEMORY_RESULTS`, `CACHE_TTL_SECONDS`)

### Database:
- Tables: snake_case, plural (contoh: `call_sessions`, `project_milestones`)
- Columns: snake_case (contoh: `project_id`, `created_at`, `health_score`)
- Indexes: `idx_{table}_{column}` (contoh: `idx_memories_project`)
- Functions: snake_case (contoh: `search_memories`, `update_updated_at_column`)

---

*Dokumen ini mendefinisikan struktur folder lengkap Proxie. Jika ada file atau folder baru yang dibuat di luar struktur ini, WAJIB dicatat di DECISIONS_LOG.md dengan alasan yang jelas.*
