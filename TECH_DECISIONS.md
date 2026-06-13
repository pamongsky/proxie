# TECH_DECISIONS.md — Proxie
## Technical Decisions Document
**Versi:** 1.0.0
**Tanggal:** Juni 2026

---

## TUJUAN DOKUMEN INI

Dokumen ini menjelaskan setiap keputusan teknikal yang dibuat untuk sistem Proxie — apa yang dipilih, mengapa dipilih, dan apa alternatif yang ditolak beserta alasannya. Ini sangat penting agar Claude Code dan semua agent yang mengerjakan sistem ini tidak mempertanyakan pilihan stack yang sudah diputuskan, dan jika menemukan alternatif yang lebih baik, memiliki konteks yang cukup untuk mengevaluasi apakah perubahan itu worth it.

**Jika Claude Code atau agent menemukan library atau approach yang lebih baik dari yang tertulis di sini, silakan implementasikan DENGAN SYARAT mencatat perubahan tersebut di DECISIONS_LOG.md beserta alasan mengapa alternatif itu lebih baik.**

---

## KEPUTUSAN 1: AI Model — Claude Sonnet 4.6

**Pilihan:** `claude-sonnet-4-6` untuk semua AI tasks

**Alasan:**
- Balance terbaik antara kecerdasan dan kecepatan untuk use case realtime call session
- Harga yang reasonable — $3/$15 per 1M token, dengan prompt caching efektif turun ~90% untuk input
- Support prompt caching — fitur krusial untuk menekan biaya saat call session berlangsung
- Support streaming — penting untuk AI Assistant chat yang butuh progressive rendering
- Context window 200K token — sangat cukup untuk semua use case Proxie
- Sudah teruji dalam penggunaan nyata untuk software engineering tasks

**Alternatif yang ditolak:**
- **Claude Opus 4.8:** Terlalu mahal ($5/$25), overkill untuk use case ini
- **Claude Haiku 4.5:** Lebih murah tapi kualitas reasoning kurang untuk tasks yang butuh depth seperti arsitektur sistem
- **Gemini 2.5 Flash:** Harga lebih murah, tapi Claude lebih konsisten untuk software engineering dan technical communication tasks
- **GPT-4:** Tidak ada keunggulan signifikan, dan ekosistem Claude lebih familiar

---

## KEPUTUSAN 2: Speech-to-Text — Deepgram

**Pilihan:** Deepgram dengan model `nova-2`

**Alasan:**
- Latency jauh lebih rendah dibanding Whisper API — critical untuk realtime call session
- Native WebSocket streaming support — tidak perlu buffering audio lalu send
- `nova-2` adalah model terbaik Deepgram saat ini — accuracy sangat baik untuk English
- Ada smart_format untuk auto punctuation dan capitalization — membuat transkrip lebih readable
- VAD (Voice Activity Detection) built-in — otomatis detect kapan client mulai/berhenti bicara
- Harga sangat reasonable — $0.0059 per menit, ada $200 free credit untuk akun baru
- SDK tersedia untuk Python (deepgram-sdk)

**Alternatif yang ditolak:**
- **Whisper API (OpenAI):** Tidak support true realtime streaming, latency lebih tinggi, tidak cocok untuk call session
- **Whisper Local:** Gratis tapi butuh GPU untuk latency yang acceptable, setup complexity tinggi
- **Google Speech-to-Text:** Lebih mahal, setup lebih kompleks dengan Google Cloud credentials
- **AssemblyAI:** Alternatif yang bagus, tapi Deepgram lebih established untuk realtime use case

---

## KEPUTUSAN 3: Backend Framework — FastAPI

**Pilihan:** FastAPI (Python)

**Alasan:**
- Native async support — critical untuk handle multiple WebSocket connections dan concurrent requests
- Built-in WebSocket support yang solid dan mature
- Pydantic integration untuk request/response validation
- Auto-generated OpenAPI docs — berguna saat development
- Ekosistem AI/ML library di Python jauh lebih mature (anthropic SDK, deepgram SDK, dll semua Python-first)
- Background tasks built-in
- Performance yang sangat baik untuk async workloads

**Alternatif yang ditolak:**
- **Node.js/Hono/Fastify:** TypeScript consistency dengan frontend bagus, tapi AI library ecosystem Python jauh lebih baik. Untuk sistem yang heavy di AI processing, Python lebih tepat
- **Django:** Terlalu berat untuk use case ini, synchronous by default (meskipun bisa async)
- **Go/Gin:** Performance luar biasa tapi ekosistem AI library sangat terbatas, overkill untuk personal tool

---

## KEPUTUSAN 4: Frontend Framework — Next.js 14+ dengan App Router

**Pilihan:** Next.js 14+ dengan App Router

**Alasan:**
- App Router memberikan struktur yang sangat clean untuk routing complex seperti Proxie
- Server Components untuk halaman yang tidak butuh interaktivitas — performa lebih baik
- Client Components untuk halaman yang butuh realtime update (call session, chat)
- TypeScript support first-class
- Deploy ke Vercel sangat straightforward
- Sudah familiar dalam stack pemilik

**Alternatif yang ditolak:**
- **Next.js Pages Router:** Sudah legacy, App Router adalah masa depan
- **Remix:** Bagus tapi familiarity lebih rendah, community lebih kecil
- **Vite + React SPA:** Lebih simple tapi kehilangan SSR/SSG benefits dan routing conventions

---

## KEPUTUSAN 5: Database — Supabase (PostgreSQL)

**Pilihan:** Supabase sebagai database utama

**Alasan:**
- PostgreSQL di baliknya — battle-tested, fitur lengkap, SQL standard
- Built-in storage untuk file uploads (project files)
- **pgvector extension tersedia** — ini krusial, artinya tidak perlu database terpisah untuk vector store
- Row Level Security jika suatu saat diperlukan
- Free tier yang generous untuk personal tool
- SDK Python dan TypeScript tersedia
- Dashboard yang user-friendly untuk inspeksi data
- Sudah familiar dalam stack pemilik

**Alternatif yang ditolak:**
- **PostgreSQL self-hosted:** Lebih complex setup, tidak ada built-in storage dan auth
- **PlanetScale (MySQL):** Tidak ada pgvector support
- **MongoDB:** Tidak ada native vector search yang seamless, kurang cocok untuk relational data
- **Pinecone + PostgreSQL terpisah:** Overkill, pgvector cukup untuk skala personal tool

---

## KEPUTUSAN 6: Vector Database — pgvector (di Supabase)

**Pilihan:** pgvector extension di Supabase

**Alasan:**
- Tidak perlu database terpisah — mengurangi complexity dan biaya
- Terintegrasi langsung dengan PostgreSQL — query bisa mix antara vector search dan relational filter
- Performance cukup untuk skala personal tool
- HNSW index tersedia di pgvector versi terbaru — lebih cepat dari IVFFlat
- Support cosine similarity, euclidean distance, dan inner product
- Gratis sebagai extension di Supabase

**Alternatif yang ditolak:**
- **Pinecone:** Dedicated vector database dengan performa sangat baik, tapi biaya tambahan dan complexity tambahan tidak worth it untuk personal tool
- **Weaviate:** Open source dan powerful, tapi butuh hosting terpisah
- **Chroma:** Bagus untuk local development, tapi production deployment lebih complex
- **Qdrant:** Performa tinggi tapi setup dan biaya tidak justify untuk skala ini

---

## KEPUTUSAN 7: Cache — Redis

**Pilihan:** Redis untuk hot cache session data

**Alasan:**
- In-memory — latency sangat rendah, critical untuk real-time call session
- Support berbagai data structure (string, list, hash) — fleksibel untuk kebutuhan berbeda
- Pub/Sub support jika suatu saat diperlukan
- TTL built-in — data session otomatis expire
- Mature, battle-tested, ecosystem yang sangat kaya
- Docker image tersedia untuk local development
- Redis Cloud free tier untuk production (30MB — cukup untuk personal tool)

**Alternatif yang ditolak:**
- **Memcached:** Lebih simple tapi kurang fitur, tidak ada persistence
- **Supabase Realtime:** Bukan cache solution, berbeda fungsi
- **In-memory Python dict:** Tidak persisten antar request, tidak aman untuk concurrent WebSocket connections
- **DragonflyDB:** Compatible dengan Redis protocol tapi kurang mature, tidak worth it untuk switch

---

## KEPUTUSAN 8: Embedding Model — TBD saat implementasi

**Pilihan:** Belum final — pilih saat implementasi berdasarkan evaluasi

**Opsi yang tersedia:**
1. **text-embedding-3-small (OpenAI):** $0.02/1M token, 1536 dimensi, kualitas sangat baik
2. **text-embedding-004 (Google/Gemini):** Murah, kualitas bagus
3. **voyage-2 (Voyage AI):** Kualitas terbaik untuk code dan technical content, ada free tier

**Rekomendasi untuk implementasi:**
Mulai dengan **text-embedding-3-small** karena dokumentasi lengkap, SDK tersedia di Python, dan harga yang sangat murah. Jika kualitas semantic search dirasa kurang, switch ke voyage-2.

**Dimensi vector yang dipilih harus konsisten** — jangan ganti di tengah jalan karena akan mengharuskan re-embed semua memories yang ada.

---

## KEPUTUSAN 9: Deployment Backend — Railway

**Pilihan:** Railway untuk backend FastAPI

**Alasan:**
- Deploy semudah push ke GitHub
- Support Python natively
- WebSocket support tanpa konfigurasi tambahan
- Tidak ada cold start (berbeda dengan serverless)
- $5/bulan Hobby plan, dan usage personal tool kemungkinan tidak habis $5
- Environment variables management yang mudah
- Log streaming realtime dari dashboard
- Auto-restart jika process crash

**Alternatif yang ditolak:**
- **Oracle Cloud Free Tier:** Gratis selamanya dan spec sangat kuat (4 core ARM, 24GB RAM), tapi setup manual sangat kompleks (nginx, systemd, firewall) — tidak worth it untuk personal tool yang butuh development cepat
- **Render:** Ada cold start di free tier, kurang ideal untuk WebSocket yang butuh persistent connection
- **Fly.io:** Bagus dan free tier lumayan, tapi Railway lebih straightforward untuk FastAPI
- **AWS/GCP/Azure:** Overkill dan lebih mahal untuk personal tool

---

## KEPUTUSAN 10: Deployment Frontend — Vercel

**Pilihan:** Vercel untuk Next.js frontend

**Alasan:**
- Made by the same team as Next.js — integration paling sempurna
- Deploy dari GitHub sangat mudah
- Edge functions jika diperlukan suatu saat
- Free tier sangat generous untuk personal tool
- Preview deployments untuk setiap PR
- Custom domain gratis
- Analytics built-in

**Alternatif yang ditolak:**
- **Netlify:** Bagus tapi Vercel lebih optimal untuk Next.js spesifically
- **Railway:** Bisa, tapi Vercel lebih optimal dan gratis untuk static/SSR
- **Self-hosted:** Tidak perlu untuk personal tool

---

## KEPUTUSAN 11: State Management — Zustand

**Pilihan:** Zustand untuk global state management di frontend

**Alasan:**
- Sangat simple dan minimal boilerplate
- TypeScript support first-class
- Tidak butuh Provider wrapper seperti Redux
- Cukup untuk kebutuhan Proxie (session state, active project, notifications)
- Devtools support
- Bundle size sangat kecil

**Alternatif yang ditolak:**
- **Redux Toolkit:** Overkill untuk scale dan complexity Proxie
- **Jotai:** Bagus tapi Zustand lebih popular dan familiar
- **Context API + useReducer:** Mudah jadi messy untuk state yang complex seperti call session
- **Recoil:** Kurang maintained

---

## KEPUTUSAN 12: Audio Capture — getDisplayMedia API

**Pilihan:** Browser's `getDisplayMedia` API untuk capture system audio

**Alasan:**
- Platform-agnostic — bekerja dengan Zoom, Meet, Teams, Discord, WhatsApp, atau platform apapun
- Tidak perlu integrasi khusus per platform
- Tersedia di semua browser modern (Chrome, Edge, Firefox)
- Tidak perlu install tambahan di Windows
- User control — browser meminta permission setiap kali, user punya kontrol penuh

**Limitation yang diketahui:**
- **macOS:** Browser tidak bisa capture system audio secara native. User perlu install BlackHole (free virtual audio driver) sekali. Ini harus didokumentasikan di setup guide dengan langkah-langkah yang jelas.
- **Firefox:** Ada beberapa limitasi di `getDisplayMedia` — Chrome/Edge lebih direkomendasikan

**Alternatif yang ditolak:**
- **Native app (Electron):** Lebih mudah capture audio, tapi development complexity jauh lebih tinggi
- **Browser extension:** Bisa capture audio lebih mudah, tapi perlu publish ke Chrome store
- **Virtual audio cable solutions:** Perlu install software tambahan yang tidak free
- **Zoom/Meet API integration:** Lock-in ke platform tertentu, tidak platform-agnostic

---

## KEPUTUSAN 13: Authentication — Simple Bearer Token

**Pilihan:** Single bearer token authentication

**Alasan:**
- Ini adalah personal tool dengan single user — tidak perlu sistem auth yang complex
- Token di-set di environment variable backend
- Frontend menyimpan token di localStorage dan attach ke setiap request
- Simple, tidak ada overhead, tidak ada library tambahan yang diperlukan

**Limitation yang diketahui:**
- Token tidak expire otomatis
- Jika token bocor, perlu ganti di environment variable dan restart backend

**Alternatif yang ditolak:**
- **Supabase Auth:** Overkill untuk single user personal tool
- **NextAuth.js:** Overkill, butuh OAuth provider setup
- **JWT dengan rotation:** Overkill untuk use case ini

---

## KEPUTUSAN 14: Scheduled Jobs — APScheduler

**Pilihan:** APScheduler untuk scheduled background jobs

**Alasan:**
- Pure Python, in-process scheduler
- Tidak butuh celery worker terpisah
- Cukup untuk kebutuhan Proxie (health score update, follow-up reminder check)
- AsyncIO support dengan AsyncIOScheduler
- Persistent job store bisa ditambahkan jika diperlukan

**Alternatif yang ditolak:**
- **Celery:** Overkill, butuh message broker terpisah (Redis/RabbitMQ)
- **Cron + separate script:** Lebih complex deployment
- **Cloud scheduler (AWS EventBridge, Google Cloud Scheduler):** Tambah dependency dan cost
- **Rocketry:** Menarik tapi kurang mature

---

## INSTRUKSI UNTUK CLAUDE CODE

1. **Jangan pertanyakan keputusan di atas** tanpa alasan yang sangat kuat
2. Jika menemukan library yang lebih baik untuk suatu task, **implementasikan dan catat di DECISIONS_LOG.md** dengan alasan yang jelas
3. Jika ada keputusan yang belum tercakup di sini (misalnya pilihan library spesifik untuk suatu feature), **buat keputusan terbaik berdasarkan konteks** dan catat di DECISIONS_LOG.md
4. Prioritaskan: **simplicity > performance > features** untuk personal tool ini
5. Jika ada tradeoff antara biaya dan kualitas, **pilih yang lebih murah selama kualitasnya masih acceptable**

---

*Dokumen ini adalah catatan resmi semua keputusan teknikal Proxie. Update dokumen ini jika ada keputusan besar yang berubah selama development.*
