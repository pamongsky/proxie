# SCHEMA.md — Proxie
## Database Schema Document
**Versi:** 1.0.0
**Tanggal:** Juni 2026
**Database:** Supabase (PostgreSQL) + pgvector extension

---

## SETUP AWAL

Sebelum menjalankan migration apapun, pastikan pgvector extension sudah diaktifkan di Supabase:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
```

---

## TABLE 1: brain

Menyimpan identitas, persona, dan rules pemilik sistem. Hanya ada SATU row di tabel ini — ini bukan multi-user system.

```sql
CREATE TABLE brain (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Teks lengkap CV dan identitas pemilik
    -- Bisa sangat panjang — CV, bio, deskripsi skill, pengalaman kerja, dll
    -- AI akan membaca seluruh teks ini sebagai "siapa pemilik ini"
    identity_text TEXT NOT NULL DEFAULT '',
    
    -- Array of strings — setiap string adalah satu rule
    -- Contoh: ["Selalu jawab dengan confidence tinggi", "Jangan pakai kata mungkin"]
    -- Disimpan sebagai JSONB supaya bisa query dan update per item
    persona_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
    
    -- Array of strings — hal-hal yang TIDAK BOLEH dilakukan AI
    -- Contoh: ["Jangan sebut masih kuliah", "Jangan sebut umur"]
    donts JSONB NOT NULL DEFAULT '[]'::jsonb,
    
    -- Deskripsi gaya komunikasi yang diinginkan
    -- Contoh: "Teknikal tapi tidak terlalu jargon-heavy, langsung to the point"
    communication_style TEXT NOT NULL DEFAULT '',
    
    -- Timestamp
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger untuk auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_brain_updated_at
    BEFORE UPDATE ON brain
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Insert default row (sistem butuh tepat satu row)
INSERT INTO brain (identity_text, persona_rules, donts, communication_style)
VALUES ('', '[]', '[]', '');
```

**Catatan penting:**
- Tabel ini selalu hanya memiliki satu row
- Setiap update adalah UPDATE WHERE id = {existing_id}, bukan INSERT baru
- Data dari tabel ini di-cache di Redis dengan TTL 1 jam — setiap update ke tabel ini harus invalidate cache

---

## TABLE 2: projects

Menyimpan semua informasi tentang project freelance yang sedang atau pernah ditangani.

```sql
CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Judul project — biasanya nama aplikasi atau sistem yang dibangun
    title VARCHAR(255) NOT NULL,
    
    -- Nama client atau perusahaan client
    client_name VARCHAR(255) NOT NULL,
    
    -- Raw input yang dimasukkan user saat create project
    -- Bisa berupa teks berantakan, email paste, brief dari platform freelance, dll
    -- Disimpan untuk referensi — AI sudah extract info pentingnya ke field lain
    raw_input TEXT,
    
    -- Deskripsi project yang sudah di-cleaned dan di-structured oleh AI
    -- Ini yang digunakan AI sebagai konteks, bukan raw_input
    description TEXT NOT NULL DEFAULT '',
    
    -- Array of strings — tech stack yang digunakan
    -- Contoh: ["Next.js", "FastAPI", "PostgreSQL", "Supabase"]
    tech_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
    
    -- Rate yang disepakati (angka saja)
    rate DECIMAL(10, 2),
    
    -- Mata uang rate — default USD untuk client internasional
    currency VARCHAR(10) DEFAULT 'USD',
    
    -- Deadline project secara keseluruhan
    deadline TIMESTAMPTZ,
    
    -- Status project saat ini
    -- active: sedang dikerjakan
    -- on_hold: sedang ditahan/pause
    -- completed: sudah selesai
    -- cancelled: dibatalkan
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'on_hold', 'completed', 'cancelled')),
    
    -- Health score project — dihitung otomatis oleh sistem
    -- 0-100: 0 sangat buruk, 100 sangat sehat
    -- 80-100: hijau (healthy), 50-79: kuning (needs attention), 0-49: merah (at risk)
    health_score INTEGER NOT NULL DEFAULT 100
        CHECK (health_score >= 0 AND health_score <= 100),
    
    -- Timestamp terakhir ada komunikasi dengan client
    -- Diupdate setiap kali ada call session atau pemilik catat komunikasi manual
    -- Digunakan untuk Smart Follow-up Reminder
    last_contact_at TIMESTAMPTZ,
    
    -- Notes tambahan yang ditulis manual oleh pemilik
    notes TEXT DEFAULT '',
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER update_projects_updated_at
    BEFORE UPDATE ON projects
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Index untuk query yang sering dilakukan
CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_projects_last_contact ON projects(last_contact_at);
CREATE INDEX idx_projects_health_score ON projects(health_score);
```

---

## TABLE 3: project_milestones

Menyimpan milestone atau checkpoint penting dalam sebuah project.

```sql
CREATE TABLE project_milestones (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Nama milestone
    -- Contoh: "MVP Launch", "Design Approval", "Backend Complete"
    title VARCHAR(255) NOT NULL,
    
    -- Deskripsi detail tentang milestone ini (opsional)
    description TEXT DEFAULT '',
    
    -- Tanggal target milestone ini selesai
    due_date TIMESTAMPTZ NOT NULL,
    
    -- Status milestone
    -- pending: belum selesai
    -- completed: sudah selesai
    -- overdue: sudah lewat due_date tapi belum selesai
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'completed', 'overdue')),
    
    -- Tanggal milestone ini benar-benar selesai (diisi saat mark as completed)
    completed_at TIMESTAMPTZ,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER update_milestones_updated_at
    BEFORE UPDATE ON project_milestones
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE INDEX idx_milestones_project ON project_milestones(project_id);
CREATE INDEX idx_milestones_due_date ON project_milestones(due_date);
CREATE INDEX idx_milestones_status ON project_milestones(status);
```

---

## TABLE 4: project_files

Menyimpan metadata file-file yang diupload untuk sebuah project (brief, wireframe, dokumen, dll). File aktualnya disimpan di Supabase Storage.

```sql
CREATE TABLE project_files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Nama file asli saat diupload
    filename VARCHAR(500) NOT NULL,
    
    -- URL file di Supabase Storage
    file_url TEXT NOT NULL,
    
    -- MIME type file
    -- Contoh: "application/pdf", "image/png", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    file_type VARCHAR(100),
    
    -- Ukuran file dalam bytes
    file_size BIGINT,
    
    -- Deskripsi singkat tentang file ini (opsional, diisi manual)
    description TEXT DEFAULT '',
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_project_files_project ON project_files(project_id);
```

---

## TABLE 5: client_persona

Menyimpan profil karakter dan perilaku client yang dibangun secara bertahap dari semua interaksi. Satu project = satu client persona.

```sql
CREATE TABLE client_persona (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project (one-to-one)
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Deskripsi gaya komunikasi client
    -- Contoh: "Sangat teknikal, suka detail, tidak suka basa-basi"
    -- Atau: "Non-teknikal, perlu penjelasan sederhana, suka perumpamaan"
    communication_style TEXT DEFAULT '',
    
    -- Array of strings — hal-hal yang diketahui membuat client senang/puas
    -- Contoh: ["Suka update progress rutin", "Appreciate penjelasan yang detail"]
    preferences JSONB NOT NULL DEFAULT '[]'::jsonb,
    
    -- Array of strings — hal-hal yang sering menjadi keberatan client
    -- Contoh: ["Sering keberatan soal timeline", "Sensitif soal harga"]
    pain_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    
    -- Array of objects — history red flag yang pernah terdeteksi
    -- Setiap object: {type, description, detected_at}
    red_flags_history JSONB NOT NULL DEFAULT '[]'::jsonb,
    
    -- Seberapa teknikal pemahaman client (1-5)
    -- 1: sama sekali tidak teknikal, 5: sangat teknikal
    technical_level INTEGER DEFAULT 3
        CHECK (technical_level >= 1 AND technical_level <= 5),
    
    -- Pattern perilaku dalam negosiasi
    -- Contoh: "Selalu coba nego harga di awal, tapi bisa diterima dengan justifikasi"
    negotiation_pattern TEXT DEFAULT '',
    
    -- Preferensi format komunikasi
    -- Contoh: "Lebih suka ringkasan singkat daripada penjelasan panjang"
    format_preference TEXT DEFAULT '',
    
    -- Catatan tambahan tentang client yang tidak masuk kategori di atas
    additional_notes TEXT DEFAULT '',
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER update_client_persona_updated_at
    BEFORE UPDATE ON client_persona
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
```

---

## TABLE 6: memories

Tabel paling penting untuk AI self-learning system. Menyimpan semua insight yang dipelajari dari interaksi, beserta vector embedding-nya untuk semantic search.

```sql
CREATE TABLE memories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project — NULL berarti ini adalah global memory
    -- (berlaku untuk semua project, biasanya dari training chat di Brain)
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Konteks di mana memory ini dihasilkan
    -- call: dari call session
    -- chat: dari AI assistant chat
    -- training: dari training chat di Brain
    -- manual: diinput manual oleh pemilik
    -- import: dari import conversation (obrolan dari AI lain)
    -- knowledge: dari Knowledge Base yang di-process
    context_type VARCHAR(20) NOT NULL
        CHECK (context_type IN ('call', 'chat', 'training', 'manual', 'import', 'knowledge')),
    
    -- Isi insight yang sudah diekstrak dan disimpan
    -- Ditulis dalam format yang jelas dan actionable
    -- Contoh: "Client lebih suka penjelasan teknikal yang singkat, tidak suka penjelasan panjang"
    -- Contoh: "Ketika ditanya soal pricing, anchor dulu dengan value yang sudah diberikan"
    content TEXT NOT NULL,
    
    -- Vector embedding dari content — digunakan untuk semantic search
    -- Dimensi 512 — Voyage AI voyage-4-lite
    embedding vector(512),
    
    -- Skor kepentingan memory ini — 0 sampai 1
    -- 1.0: sangat penting, harus selalu di-consider
    -- 0.5: cukup penting, muncul jika relevan
    -- 0.1: kurang penting, muncul hanya jika sangat relevan
    importance_score FLOAT NOT NULL DEFAULT 0.5
        CHECK (importance_score >= 0 AND importance_score <= 1),
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk similarity search (HNSW lebih cepat dari IVFFlat untuk read-heavy workload)
CREATE INDEX ON memories USING hnsw (embedding vector_cosine_ops);

-- Index untuk filter by project
CREATE INDEX idx_memories_project ON memories(project_id);
CREATE INDEX idx_memories_context_type ON memories(context_type);

-- Function untuk similarity search — dipanggil dari Python
CREATE OR REPLACE FUNCTION search_memories(
    query_embedding vector(512),
    search_project_id UUID,
    match_count INT DEFAULT 5
)
RETURNS TABLE (
    id UUID,
    project_id UUID,
    context_type VARCHAR,
    content TEXT,
    importance_score FLOAT,
    similarity FLOAT
)
LANGUAGE SQL STABLE
AS $$
    SELECT
        m.id,
        m.project_id,
        m.context_type,
        m.content,
        m.importance_score,
        1 - (m.embedding <=> query_embedding) AS similarity
    FROM memories m
    WHERE 
        m.project_id = search_project_id 
        OR m.project_id IS NULL  -- Include global memories
    ORDER BY 
        (1 - (m.embedding <=> query_embedding)) * m.importance_score DESC
    LIMIT match_count;
$$;
```

---

## TABLE 7: call_sessions

Menyimpan semua call session yang pernah dilakukan, beserta transkrip dan summary-nya.

```sql
CREATE TABLE call_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Waktu session dimulai
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Waktu session berakhir — NULL jika masih berlangsung
    ended_at TIMESTAMPTZ,
    
    -- Status session
    -- active: sedang berlangsung
    -- completed: sudah selesai dengan normal
    -- interrupted: berakhir karena error atau connection loss
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'completed', 'interrupted')),
    
    -- Full transkrip mentah dari seluruh call
    -- Diisi setelah session berakhir (dipindahkan dari Redis ke sini)
    -- Format: Array of strings, setiap string adalah satu utterance dari client
    full_transcript JSONB DEFAULT '[]'::jsonb,
    
    -- Summary yang dihasilkan AI setelah call berakhir
    -- Berisi: topik yang dibahas, keputusan yang dibuat, pertanyaan yang belum terjawab
    summary TEXT DEFAULT '',
    
    -- Action items yang diidentifikasi dari call
    -- Array of objects: {action, owner, deadline}
    action_items JSONB DEFAULT '[]'::jsonb,
    
    -- Draft follow-up email yang dihasilkan AI
    follow_up_email TEXT DEFAULT '',
    
    -- Durasi call dalam detik (dihitung setelah session berakhir)
    duration_seconds INTEGER,
    
    -- Flag apakah ini adalah demo call — jika TRUE, Demo Plan di-inject ke system prompt
    is_demo_call BOOLEAN DEFAULT FALSE,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_call_sessions_project ON call_sessions(project_id);
CREATE INDEX idx_call_sessions_status ON call_sessions(status);
CREATE INDEX idx_call_sessions_started ON call_sessions(started_at DESC);
```

---

## TABLE 8: call_warnings

Menyimpan semua warning yang pernah muncul selama call sessions. Digunakan untuk learning dan pattern detection.

```sql
CREATE TABLE call_warnings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke call session
    session_id UUID NOT NULL REFERENCES call_sessions(id) ON DELETE CASCADE,
    
    -- Relasi ke project (denormalized untuk kemudahan query)
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Tipe warning
    -- scope_creep: client minta di luar scope
    -- red_flag: tanda-tanda yang mencurigakan
    -- rate_negotiation: client coba nego harga
    -- objection: client keberatan terhadap sesuatu
    -- behavior: pattern perilaku tidak biasa
    warning_type VARCHAR(30) NOT NULL
        CHECK (warning_type IN ('scope_creep', 'red_flag', 'rate_negotiation', 'objection', 'behavior')),
    
    -- Pesan warning dalam Bahasa Indonesia
    -- Deskripsi singkat dan jelas tentang apa yang terdeteksi
    message TEXT NOT NULL,
    
    -- Strategi yang disarankan AI untuk menghadapi situasi ini
    strategy TEXT NOT NULL,
    
    -- Snippet transkrip yang memicu warning ini muncul
    -- Berguna untuk review dan training AI
    transcript_snippet TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_warnings_session ON call_warnings(session_id);
CREATE INDEX idx_warnings_project ON call_warnings(project_id);
CREATE INDEX idx_warnings_type ON call_warnings(warning_type);
CREATE INDEX idx_warnings_created ON call_warnings(created_at DESC);
```

---

## TABLE 9: chat_messages

Menyimpan history pesan dari AI Assistant chat per project dan dari Training Chat di Brain.

```sql
CREATE TABLE chat_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project — NULL jika ini adalah training chat di Brain
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Tipe chat
    -- assistant: chat dengan AI Assistant di dalam project
    -- training: chat di Training section Brain
    chat_type VARCHAR(20) NOT NULL DEFAULT 'assistant'
        CHECK (chat_type IN ('assistant', 'training')),
    
    -- Siapa yang mengirim pesan ini
    -- user: pemilik sistem
    -- assistant: AI
    role VARCHAR(20) NOT NULL
        CHECK (role IN ('user', 'assistant')),
    
    -- Isi pesan
    content TEXT NOT NULL,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_chat_messages_project ON chat_messages(project_id);
CREATE INDEX idx_chat_messages_type ON chat_messages(chat_type);
CREATE INDEX idx_chat_messages_created ON chat_messages(created_at ASC);

-- Untuk ambil sliding window: 10 pesan terakhir per project
-- SELECT * FROM chat_messages WHERE project_id = $1 ORDER BY created_at DESC LIMIT 10
```

---

## TABLE 10: proposals

Menyimpan proposal yang pernah di-generate untuk setiap project.

```sql
CREATE TABLE proposals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Isi proposal lengkap dalam Bahasa Inggris
    content TEXT NOT NULL,
    
    -- Versi proposal (jika di-generate ulang, versi bertambah)
    version INTEGER NOT NULL DEFAULT 1,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_proposals_project ON proposals(project_id);
```

---

## TABLE 11: phrase_bank

Menyimpan quick phrases yang bisa diakses dengan satu klik saat call session berlangsung.

```sql
CREATE TABLE phrase_bank (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Label situasi — ditampilkan sebagai tombol di UI
    -- Contoh: "Need More Time", "Out of Scope", "Recommend Different Approach"
    label VARCHAR(100) NOT NULL,
    
    -- Kalimat dalam Bahasa Inggris yang akan muncul sebagai suggestion
    content_en TEXT NOT NULL,
    
    -- Terjemahan dalam Bahasa Indonesia untuk konteks pemilik
    content_id TEXT NOT NULL,
    
    -- Urutan tampil di UI
    display_order INTEGER DEFAULT 0,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER update_phrase_bank_updated_at
    BEFORE UPDATE ON phrase_bank
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Insert default phrases
INSERT INTO phrase_bank (label, content_en, content_id, display_order) VALUES
('Need More Time', 'I need some time to give you an accurate estimate for that. Let me analyze the requirements and get back to you within 24 hours.', 'Saya butuh waktu untuk memberikan estimasi yang akurat. Biarkan saya analisis dulu dan akan saya kabari dalam 24 jam.', 1),
('Out of Scope', 'That''s actually outside the scope we initially agreed on. I''d be happy to discuss it as an additional feature with a separate timeline and budget.', 'Itu di luar scope yang sudah kita sepakati di awal. Saya senang membahasnya sebagai fitur tambahan dengan timeline dan budget terpisah.', 2),
('Recommend Different Approach', 'Based on my experience with similar projects, I''d actually recommend a different approach that would be more efficient and maintainable long-term.', 'Berdasarkan pengalaman saya dengan project serupa, saya rekomendasikan pendekatan yang berbeda yang lebih efisien dan maintainable jangka panjang.', 3),
('Clarify Requirements', 'Before I proceed, I want to make sure I fully understand the requirements. Could you clarify what you mean by...', 'Sebelum lanjut, saya ingin memastikan saya benar-benar memahami requirement-nya. Bisakah Anda klarifikasi yang dimaksud dengan...', 4),
('Confirm Understanding', 'Let me confirm my understanding — you want... Is that correct?', 'Biarkan saya konfirmasi pemahaman saya — Anda ingin... Apakah itu benar?', 5),
('Timeline Concern', 'I want to be transparent with you — that timeline is quite aggressive for the scope involved. To deliver quality work, I''d suggest...', 'Saya ingin transparan — timeline itu cukup ketat untuk scope yang terlibat. Untuk menghasilkan kualitas yang baik, saya sarankan...', 6),
('Rate Justification', 'My rate reflects the expertise and quality I bring to this project. Based on similar projects I''ve delivered, the ROI you get from this investment is...', 'Rate saya mencerminkan expertise dan kualitas yang saya bawa ke project ini. Berdasarkan project serupa yang pernah saya kerjakan, ROI dari investasi ini adalah...', 7);
```

---

## TABLE 12: post_project_debriefs

Menyimpan hasil analisis setelah project selesai.

```sql
CREATE TABLE post_project_debriefs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Hal-hal yang berjalan dengan baik selama project
    what_went_well TEXT DEFAULT '',
    
    -- Hal-hal yang bermasalah dan seharusnya ditangani berbeda
    what_went_wrong TEXT DEFAULT '',
    
    -- Pelajaran yang bisa diterapkan untuk project serupa
    lessons_learned TEXT DEFAULT '',
    
    -- Analisis tentang karakter client dan cara terbaik bekerja dengan tipe ini
    client_analysis TEXT DEFAULT '',
    
    -- Apakah estimasi awal akurat? Di mana melesat?
    estimation_accuracy TEXT DEFAULT '',
    
    -- Rekomendasi untuk project serupa di masa depan
    recommendations TEXT DEFAULT '',
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## TABLE 13: deadline_simulator_tasks

Menyimpan task-task yang diinput untuk Deadline Simulator.

```sql
CREATE TABLE deadline_simulator_tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Nama task
    title VARCHAR(255) NOT NULL,
    
    -- Estimasi waktu dalam jam
    estimated_hours DECIMAL(5, 1) NOT NULL,
    
    -- Dependency — task mana yang harus selesai dulu sebelum task ini bisa dimulai
    -- Array of task IDs
    dependencies JSONB DEFAULT '[]'::jsonb,
    
    -- Urutan prioritas
    priority INTEGER DEFAULT 0,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_simulator_tasks_project ON deadline_simulator_tasks(project_id);
```

---

## RELASI ANTAR TABLE

```
brain (1 row)
    └── (global, tidak ada FK ke table lain)

projects
    ├── project_milestones (one-to-many)
    ├── project_files (one-to-many)
    ├── client_persona (one-to-one)
    ├── memories (one-to-many, project_id nullable untuk global memories)
    ├── call_sessions (one-to-many)
    │       └── call_warnings (one-to-many)
    ├── chat_messages (one-to-many, project_id nullable untuk training chat)
    ├── proposals (one-to-many)
    ├── post_project_debriefs (one-to-one)
    ├── deadline_simulator_tasks (one-to-many)
    ├── conversation_imports (one-to-many)
    ├── knowledge_base (one-to-many, max 5 rows per project — satu per tab)
    ├── knowledge_base_images (one-to-many, max 20 per tab × 5 tab = 100 per project)
    └── demo_plans (one-to-many, setiap generate = banyak rows per stage)

phrase_bank (global, tidak ada FK ke projects)
```

---

## MIGRATION ORDER

Jalankan migration dalam urutan ini:

1. Enable extensions (vector, uuid-ossp)
2. Buat function `update_updated_at_column()`
3. Buat table `brain` + insert default row
4. Buat table `projects`
5. Buat table `project_milestones`
6. Buat table `project_files`
7. Buat table `client_persona`
8. Buat table `memories` + function `search_memories`
9. Buat table `call_sessions`
10. Buat table `call_warnings`
11. Buat table `chat_messages`
12. Buat table `proposals`
13. Buat table `phrase_bank` + insert default phrases
14. Buat table `post_project_debriefs`
15. Buat table `deadline_simulator_tasks`
16. Buat table `conversation_imports`
17. Buat table `knowledge_base`
18. Buat table `knowledge_base_images`
19. Buat table `demo_plans`
20. ALTER TABLE `call_sessions` ADD COLUMN `is_demo_call`
21. ALTER TABLE `memories` — update context_type CHECK constraint tambah 'knowledge'

---

## TABLE 14: conversation_imports

Menyimpan history setiap kali pemilik mengimport obrolan dari AI lain ke dalam sebuah project. Digunakan untuk tracking dan audit.

```sql
CREATE TABLE conversation_imports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Jumlah insight yang berhasil diekstrak dan di-approve oleh pemilik
    total_extracted INTEGER NOT NULL DEFAULT 0,
    
    -- Sumber obrolan (opsional, diisi manual oleh pemilik)
    -- Contoh: "ChatGPT", "Claude", "Gemini", "Perplexity"
    source VARCHAR(100),
    
    -- Waktu import dilakukan
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_imports_project ON conversation_imports(project_id);
CREATE INDEX idx_imports_imported_at ON conversation_imports(imported_at DESC);
```

**Catatan:** Isi obrolan mentah yang di-paste TIDAK disimpan ke database — hanya insight hasil eksraksinya yang disimpan di tabel `memories`. Ini untuk menjaga database tetap lean dan menghindari duplikasi data yang tidak perlu.

---

## TABLE 15: knowledge_base

Menyimpan konten teks Knowledge Base per project per tab. Satu row = satu tab dalam satu project.

```sql
CREATE TABLE knowledge_base (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Tab identifier — 5 tab tetap per project
    tab VARCHAR(20) NOT NULL
        CHECK (tab IN ('development', 'testing', 'deployment', 'maintenance', 'changelog')),
    
    -- Konten teks yang ditulis pemilik di tab ini
    -- Auto-save dengan debounce 2 detik dari frontend
    content TEXT DEFAULT '',
    
    -- Skor kepercayaan diri keseluruhan tab ini (0-100)
    -- Dihitung dari kombinasi: completeness teks + jumlah gambar yang sudah diproses
    overall_confidence_score INTEGER
        CHECK (overall_confidence_score >= 0 AND overall_confidence_score <= 100),
    
    -- TRUE jika konten tab ini sudah pernah di-process → dikonversi ke memories
    is_processed BOOLEAN DEFAULT FALSE,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Setiap project hanya boleh punya satu row per tab
CREATE UNIQUE INDEX idx_knowledge_base_project_tab ON knowledge_base(project_id, tab);
CREATE INDEX idx_knowledge_base_project ON knowledge_base(project_id);

CREATE TRIGGER update_knowledge_base_updated_at
    BEFORE UPDATE ON knowledge_base
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
```

---

## TABLE 16: knowledge_base_images

Menyimpan metadata gambar yang diupload ke Knowledge Base. File aktual disimpan di Supabase Storage bucket `knowledge-images`.

```sql
CREATE TABLE knowledge_base_images (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Tab mana gambar ini di-upload
    tab VARCHAR(20) NOT NULL
        CHECK (tab IN ('development', 'testing', 'deployment', 'maintenance', 'changelog')),
    
    -- URL file di Supabase Storage (bucket: knowledge-images)
    image_url TEXT NOT NULL,
    
    -- Nama file asli saat diupload
    filename VARCHAR(500) NOT NULL,
    
    -- Deskripsi yang dihasilkan Claude Vision API
    -- Format history: deskripsi terbaru ditulis langsung, versi lama diawali "[UPDATE - YYYY-MM-DD]: "
    -- Contoh: "[UPDATE - 2026-06-13]: deskripsi baru\n\nDeskripsi asli sebelumnya..."
    ai_description TEXT DEFAULT '',
    
    -- TRUE jika gambar ini sudah pernah dianalisis Claude Vision
    is_processed BOOLEAN DEFAULT FALSE,
    
    -- Urutan tampil di UI (0 = pertama)
    display_order INTEGER DEFAULT 0,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk query gambar per project per tab
CREATE INDEX idx_kb_images_project_tab ON knowledge_base_images(project_id, tab);
CREATE INDEX idx_kb_images_project ON knowledge_base_images(project_id);
```

**Aturan gambar per tab:**
- Maksimal **20 gambar** per tab
- Counter "X/20" ditampilkan di UI
- Gambar bisa dihapus untuk membebaskan slot
- Ketika gambar lama diganti (delete + upload baru), deskripsi lama tetap disimpan dengan prefix `[UPDATE - tanggal]:` — tidak ada data yang hilang
- Maksimal biaya realistis = 20 gambar × 5 tab = 100 gambar per project

---

## TABLE 17: demo_plans

Menyimpan hasil generasi Demo Plan per project. Satu project bisa punya banyak versi Demo Plan (history).

```sql
CREATE TABLE demo_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Relasi ke project
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    
    -- Tahap / fase demo (diisi oleh AI)
    -- Contoh: "Opening", "Technical Walkthrough", "Q&A Preparation", "Closing"
    stage VARCHAR(100) NOT NULL,
    
    -- Konten penjelasan untuk tahap ini (Bahasa Indonesia)
    content TEXT NOT NULL,
    
    -- Skor kesiapan demo (0-100) berdasarkan kelengkapan Knowledge Base
    readiness_score INTEGER
        CHECK (readiness_score >= 0 AND readiness_score <= 100),
    
    -- Rekomendasi AI: apakah project sudah siap demo?
    recommendation VARCHAR(20)
        CHECK (recommendation IN ('ready', 'caution', 'not_ready')),
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_demo_plans_project ON demo_plans(project_id);
CREATE INDEX idx_demo_plans_created ON demo_plans(created_at DESC);
```

**Cara kerja Demo Planner:**
1. Pemilik klik "Generate Demo Plan" di halaman Knowledge Base project
2. Backend membaca: semua 5 tab KB + deskripsi gambar yang sudah diproses + client_persona
3. Claude generate Demo Plan dengan streaming response
4. Hasilnya disimpan ke tabel ini per-stage
5. Saat `is_demo_call = TRUE` di call session, Demo Plan terbaru di-inject ke system prompt sebagai konteks tambahan

---

## INDEXING STRATEGY

Semua index sudah didefinisikan di setiap table di atas. Prinsip indexing yang digunakan:
- Foreign key columns selalu di-index untuk JOIN performance
- Columns yang sering dipakai di WHERE clause di-index
- Columns yang dipakai untuk sorting (created_at, updated_at) di-index dengan DESC untuk query terbaru
- pgvector index menggunakan HNSW (lebih cepat untuk read-heavy, cocok untuk use case ini)

---

*Dokumen ini mendefinisikan seluruh schema database Proxie. Setiap perubahan schema WAJIB dicatat di DECISIONS_LOG.md dan schema ini harus di-update bersamaan.*
