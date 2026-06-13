# PRD — Proxie
## Product Requirements Document
**Versi:** 1.0.0
**Tanggal:** Juni 2026
**Status:** Active Development

---

## 1. VISI PRODUK

Proxie adalah sebuah dashboard pribadi yang dirancang khusus untuk satu orang — seorang freelancer full stack developer dan AI engineer yang aktif menangani client dari luar negeri. Proxie bukan produk SaaS, bukan multi-user, dan bukan tools generik. Proxie adalah "command center" pribadi yang menggabungkan manajemen project freelance dengan kemampuan AI yang sangat canggih, sehingga pemiliknya bisa berkomunikasi dengan client internasional secara profesional, confident, dan efisien meskipun ada hambatan bahasa.

Proxie hadir untuk memecahkan tiga masalah utama freelancer yang menangani client luar negeri:
1. Hambatan bahasa saat call realtime — client berbicara dalam Bahasa Inggris, freelancer perlu memproses dan menjawab dengan cepat dan profesional
2. Kesulitan tampil sebagai seorang expert yang confident — AI membantu deliver jawaban dengan tone dan bahasa seorang senior developer berpengalaman
3. Manajemen project yang tersebar dan tidak terstruktur — semua informasi project, history call, keputusan, dan pembelajaran tersimpan rapi dalam satu tempat

**Tagline:** *Your AI-powered professional alter ego for freelance client calls.*

---

## 2. PENGGUNA

Proxie hanya memiliki satu pengguna — pemilik sistem itu sendiri. Tidak ada registrasi, tidak ada multi-user, tidak ada role management. Sistem ini diakses langsung setelah dibuka di browser. Keamanan cukup menggunakan environment variable atau simple auth token yang di-set manual.

---

## 3. PRINSIP UTAMA SISTEM

Sebelum membaca fitur apapun, Claude Code dan semua agent yang mengerjakan sistem ini WAJIB memahami prinsip-prinsip berikut karena prinsip ini mempengaruhi cara kerja setiap fitur:

### 3.1 AI Adalah Alter Ego, Bukan Asisten Biasa
AI di dalam Proxie tidak berperilaku seperti chatbot biasa yang hanya menjawab pertanyaan. AI ini dirancang untuk "menjadi" pemiliknya — berbicara dengan cara yang sama, memiliki opini yang kuat, deliver jawaban seperti seorang senior developer dengan pengalaman bertahun-tahun. AI tidak pernah ragu, tidak pernah mengatakan "mungkin" atau "sepertinya", selalu decisive dan confident.

### 3.2 Output AI Selalu Terbaik, Tidak Ada Opsi
AI tidak pernah memberikan beberapa pilihan jawaban (opsi A, B, C). AI selalu memberikan SATU jawaban terbaik yang sudah dianalisis dan dianggap paling tepat untuk situasi tersebut. Pemilik tidak perlu memilih — AI sudah memilihkan yang terbaik.

### 3.3 Warning Tidak Mencampur Output
Ketika ada warning yang perlu ditampilkan (scope creep, red flag, dll), warning tersebut ditampilkan sebagai elemen UI terpisah — bukan disisipkan ke dalam teks jawaban AI. Output AI tetap bersih berisi jawaban terbaik. Warning muncul di panel/banner tersendiri.

### 3.4 Warning Satu Aktif, Semua Tersimpan
Hanya satu warning yang aktif tampil di layar dalam satu waktu. Jika warning baru masuk, warning lama auto-close dan digantikan warning baru. Namun SEMUA warning tersimpan di database — tidak ada yang hilang. User bisa review seluruh warning history kapan saja.

### 3.5 Dual Language Output Saat Call
Setiap suggestion jawaban yang dihasilkan AI saat call session WAJIB dalam dua bahasa — Bahasa Indonesia di atas (untuk dibaca dan dipahami pemilik terlebih dahulu) dan Bahasa Inggris di bawah (untuk diucapkan ke client). Tidak ada pengecualian untuk aturan ini.

### 3.6 Brain Adalah Global, Project Adalah Isolated
Brain (identitas, persona, rules pemilik) berlaku secara global di seluruh sistem. Semua AI di semua project membaca Brain yang sama. Namun data project (detail, history, memory) sepenuhnya terisolasi — AI di project A tidak akan pernah tau tentang project B.

### 3.7 Sistem Harus Realtime, Zero Tolerance Bug
Semua proses yang terjadi saat call session — transcribe audio, generate suggestion, detect warning — HARUS realtime. Tidak boleh ada delay yang terasa oleh pengguna. Error handling harus diimplementasi di setiap layer. Sistem tidak boleh crash saat call sedang berlangsung.

---

## 4. FITUR LENGKAP

---

### MODUL 1: BRAIN (Otak Sistem)

Brain adalah fondasi seluruh sistem. Ini adalah tempat pemilik mendefinisikan siapa dirinya, bagaimana AI harus berbicara mewakilinya, dan apa saja yang tidak boleh dilakukan AI. Brain dibaca oleh SEMUA AI di seluruh sistem sebagai bagian dari system prompt setiap kali ada request ke Claude API.

#### 4.1.1 Identity & CV

Pemilik dapat menginput informasi lengkap tentang dirinya dalam satu text area besar. Tidak ada form field yang rigid — pemilik bisa paste CV langsung, tulis dalam bentuk prosa, atau kombinasi keduanya. Informasi yang sebaiknya ada di sini meliputi:

- Nama (nama yang dipakai saat berkomunikasi dengan client internasional)
- Skills teknikal secara lengkap — semua bahasa pemrograman, framework, tools, platform yang dikuasai
- Pengalaman kerja — dideskripsikan sebagai pengalaman profesional yang solid, bukan menyebut detail seperti masih kuliah atau umur
- Project-project yang pernah dikerjakan — dideskripsikan dengan hasil konkret dan impact yang terukur
- Bidang spesialisasi — area yang paling dikuasai dan paling sering dikerjakan
- Pendekatan kerja — bagaimana cara mengerjakan project, filosofi sebagai developer

AI akan membaca seluruh teks ini dan menjadikannya sebagai "memori permanen" tentang siapa pemilik sistem ini. Setiap kali AI menjawab pertanyaan client atau berdiskusi tentang apapun, dia selalu mempertimbangkan informasi ini.

#### 4.1.2 Persona Rules

Ini adalah daftar aturan tentang bagaimana AI harus berbicara dan bersikap ketika mewakili pemilik. Aturan ini bukan tentang "jangan bohong soal pengalaman" — melainkan tentang cara deliver jawaban, tone, dan style komunikasi.

Contoh persona rules yang bisa diset:
- Selalu jawab dengan confidence tinggi — tidak ada keraguan dalam setiap kalimat
- Gunakan bahasa teknikal yang tepat dan mature sesuai konteks
- Ketika ditanya rekomendasi, berikan opini yang kuat dan decisive dengan alasan yang jelas
- Jangan pernah gunakan kata "mungkin", "sepertinya", "kayaknya", "I think maybe"
- Ketika menjelaskan konsep teknikal, jelaskan dengan cara yang menunjukkan bahwa ini sudah dilakukan berkali-kali sebelumnya
- Tone harus seperti seorang senior engineer yang sudah handle ratusan project serupa
- Ketika ada masalah teknikal, langsung berikan solusi — bukan daftar kemungkinan masalah

Pemilik dapat menambah, mengedit, dan menghapus persona rules kapan saja melalui UI yang intuitif. Setiap perubahan langsung berlaku untuk semua AI request berikutnya.

#### 4.1.3 Don'ts (Larangan Absolut)

Ini adalah daftar hal-hal yang TIDAK BOLEH disebutkan atau dilakukan AI dalam kondisi apapun, terlepas dari pertanyaan atau konteks apapun yang diberikan client.

Contoh don'ts:
- Jangan pernah menyebut bahwa pemilik masih kuliah atau sedang menempuh pendidikan
- Jangan pernah menyebut umur atau angka tahun yang menunjukkan usia muda
- Jangan pernah menyebut lokasi secara spesifik jika tidak ditanya
- Jangan pernah terkesan tidak yakin atau ragu tentang kemampuan teknikal
- Jangan pernah menyebut bahwa ini adalah project pertama atau baru pertama kali mengerjakan sesuatu
- Jangan pernah memberikan estimasi yang terdengar spekulatif — selalu berikan angka yang confident

Don'ts ini bersifat absolut — tidak ada kondisi yang membuat AI boleh melanggar daftar ini. Pemilik dapat manage daftar ini kapan saja.

#### 4.1.4 Communication Style

Definisi lebih spesifik tentang gaya komunikasi yang diinginkan:
- Seberapa teknikal penjelasan yang diberikan ke client
- Apakah lebih suka penjelasan panjang atau langsung to the point
- Bagaimana cara menyampaikan kabar buruk atau masalah ke client
- Bagaimana cara merespons pujian dari client
- Seberapa formal atau casual tone yang digunakan

#### 4.1.5 Training Chat

Di dalam Brain terdapat ruang chat khusus antara pemilik dan AI — bukan untuk diskusi project, tapi untuk "melatih" AI menjadi lebih baik dalam mewakili pemilik. Di sini pemilik bisa:

- Memberikan contoh situasi dan cara terbaik meresponsnya
- Mengoreksi jawaban AI yang dianggap kurang tepat
- Mengajarkan cara menjawab situasi-situasi spesifik yang sering muncul
- Memberitahu AI tentang nuance tertentu dalam komunikasi dengan client

Setiap percakapan di Training Chat ini di-proses oleh backend — insight penting diekstrak dan disimpan sebagai memory permanen di database. AI tidak perlu membaca ulang seluruh history chat training setiap kali ada request — dia hanya perlu mengambil memory yang relevan melalui vector search.

---

### MODUL 2: PROJECTS

Semua project yang sedang atau pernah ditangani tersimpan di sini. Setiap project benar-benar terisolasi — tidak ada data yang bocor antar project.

#### 4.2.1 Daftar Project (Project List)

Halaman utama Projects menampilkan semua project dalam format kartu atau list. Setiap kartu project menampilkan:
- Nama project
- Nama client
- Status (Active, On Hold, Completed)
- Health Score (0-100 dengan indikator warna — hijau bagus, kuning perlu perhatian, merah bahaya)
- Deadline
- Kapan terakhir ada komunikasi

Dari halaman ini pemilik bisa membuat project baru atau masuk ke detail project tertentu.

#### 4.2.2 Membuat Project Baru

Ketika membuat project baru, pemilik tidak perlu mengisi form field satu per satu. Cukup ada satu text area besar bertuliskan "Paste semua informasi tentang project ini". Di sini pemilik bisa paste apapun — email dari client, deskripsi dari Upwork/Twine/Freelancer, brief dokumen, atau bahkan notes berantakan sekalipun.

Setelah pemilik submit, AI akan menganalisis teks tersebut dan secara otomatis mengekstrak:
- Nama project
- Nama client
- Deskripsi project (apa yang dibangun, tujuannya apa)
- Tech stack yang diminta atau relevan
- Estimasi budget atau rate
- Deadline atau timeline
- Catatan penting lainnya

Hasil ekstraksi ditampilkan untuk di-review oleh pemilik sebelum disimpan. Pemilik bisa edit bagian manapun yang kurang akurat sebelum confirm.

#### 4.2.3 Detail Project

Halaman detail project adalah "hub" dari semua hal yang berkaitan dengan project tersebut. Strukturnya:

**Overview Tab:**
- Semua informasi dasar project (nama, client, scope, tech stack, rate, deadline)
- Health Score dengan breakdown faktor-faktornya
- Timeline milestone
- Catatan tentang karakter client (Client Persona)
- Quick action buttons (Start Call Session, Open AI Assistant, Generate Proposal)

**Warning History Tab:**
- Semua warning yang pernah muncul selama semua call session project ini
- Setiap warning menampilkan: tipe warning, isi warning, snippet transkrip yang memicu warning, dan timestamp
- AI menganalisis pattern dari semua warning ini untuk menjadi makin presisi dalam mendeteksi warning berikutnya

**Files Tab:**
- File-file referensi yang diupload untuk project ini (dokumen, wireframe, brief, dll)
- Setiap file bisa dibaca oleh AI sebagai tambahan konteks

**History Tab:**
- Daftar semua call session yang pernah dilakukan untuk project ini
- Summary dari setiap session
- Action items yang pernah muncul

**Import Conversation Tab:**
- Tempat untuk mengimport obrolan dari AI lain (Claude, ChatGPT, Gemini, atau platform AI manapun) yang berkaitan dengan project ini
- Pemilik paste teks obrolan mentah — format apapun diterima, tidak perlu rapi
- AI menganalisis seluruh isi obrolan dan mengekstrak insight-insight penting yang relevan dengan project ini
- Hasil ekstraksi ditampilkan untuk di-review sebelum disimpan — pemilik bisa hapus insight yang tidak relevan sebelum confirm
- Setelah di-confirm, semua insight disimpan sebagai memory di tabel `memories` dengan `project_id` project ini
- Memory dari import ini langsung bisa digunakan oleh AI Assistant dan Call Session untuk project yang sama
- Setiap import tersimpan dalam history — pemilik bisa lihat kapan import dilakukan dan insight apa yang berhasil diekstrak

---

### MODUL 3: AI ASSISTANT (Per Project)

Setiap project memiliki AI Assistant sendiri. AI ini sudah mengetahui semua detail project dan sudah memiliki persona dari Brain. Fungsinya adalah sebagai partner diskusi teknikal dan strategis.

#### 4.3.1 Kemampuan AI Assistant

**Diskusi Arsitektur Sistem:**
Pemilik bisa bertanya tentang cara terbaik merancang arsitektur sistem untuk project tersebut. AI akan memberikan rekomendasi yang konkret, spesifik, dan sudah mempertimbangkan tech stack yang dipakai di project ini.

**Review dan Improve Jawaban:**
Pemilik bisa paste jawaban yang sudah diberikan ke client dan meminta AI untuk mengevaluasinya. AI akan memberikan feedback jelas dan langsung memberikan versi yang lebih baik — tidak hanya bilang "ini kurang bagus" tapi langsung tunjukkan versi yang benar.

**Draft Komunikasi ke Client:**
Pemilik bisa minta AI untuk menulis pesan, email, atau response ke client dalam Bahasa Inggris yang profesional. AI akan menulis dengan tone dan style yang sesuai dengan persona yang sudah di-set di Brain.

**Scenario Planning:**
Pemilik bisa bertanya "kalau client nanya ini, aku harus jawab gimana?" dan AI akan mempersiapkan jawaban terbaik sebelum situasi itu benar-benar terjadi. Ini sangat berguna sebelum call dimulai.

**Analisis Teknikal:**
Tanya apapun yang berkaitan dengan teknikal project — pilihan library, approach implementasi, cara optimasi, debugging strategy — AI akan menjawab berdasarkan konteks full project, bukan secara generik.

#### 4.3.2 Cara AI Mengingat

AI Assistant tidak perlu diajari ulang setiap kali chat baru dibuka. Sistem memory bekerja sebagai berikut:

- Setiap percakapan selesai, backend mengekstrak insight penting dan menyimpannya ke database
- Insight ini di-embed sebagai vector menggunakan pgvector
- Setiap kali percakapan baru dimulai, backend melakukan semantic search untuk menemukan memory yang paling relevan
- Memory yang relevan tersebut di-inject ke system prompt — bukan seluruh history chat
- Hasilnya: AI terasa seperti "ingat" segalanya tanpa harus membaca ulang ribuan pesan lama

#### 4.3.3 Sliding Window Context

Selama satu sesi chat berlangsung, AI mendapat konteks dari beberapa pesan terakhir (bukan hanya satu pesan terakhir saja). Ini membuat percakapan terasa natural dan AI bisa mengikuti alur diskusi yang sedang berlangsung tanpa kehilangan thread pembicaraan.

---

### MODUL 4: CALL SESSION (Per Project)

Ini adalah fitur utama dan paling penting di Proxie. Call Session diaktifkan ketika pemilik sedang dalam call dengan client — baik melalui Zoom, Google Meet, Teams, Slack, Discord, WhatsApp, atau platform apapun lainnya.

#### 4.4.1 Cara Kerja Teknikal

Sistem menangkap audio bukan dari aplikasi call secara langsung, melainkan dari **audio output device** komputer (speaker atau headphone). Ini berarti apapun yang keluar dari speaker — suara client dari platform manapun — bisa ditangkap dan diproses.

Di browser, ini dilakukan menggunakan `getDisplayMedia` API yang support system audio capture. Di Windows ini bekerja langsung. Di Mac membutuhkan virtual audio driver seperti BlackHole (free, open source) yang perlu diinstall sekali oleh pemilik.

#### 4.4.2 Flow Lengkap Call Session

**Sebelum Call Dimulai — Pre-Call Briefing:**
Ketika pemilik membuka halaman Call Session untuk project tertentu, sebelum session dimulai, AI secara otomatis men-generate Pre-Call Briefing. Briefing ini berisi:
- Ringkasan singkat tentang project ini (status, progress, isu terakhir)
- Karakter client berdasarkan data yang sudah terkumpul (komunikasi style, hal yang dia suka, hal yang bikin dia keberatan)
- Kemungkinan topik yang akan dibahas berdasarkan history komunikasi sebelumnya
- Jawaban siap pakai untuk pertanyaan-pertanyaan yang kemungkinan besar akan muncul
- Poin-poin penting yang perlu diingat selama call

**Saat Call Berlangsung:**

1. Pemilik klik "Start Call Session" — sistem meminta izin akses audio
2. Audio dari speaker/headphone mulai ditangkap secara realtime
3. Audio stream dikirim ke Deepgram melalui WebSocket — Deepgram melakukan Speech-to-Text secara realtime
4. Setiap kali ada transkrip baru dari Deepgram, FastAPI backend menerima teks tersebut
5. Backend mengambil konteks yang diperlukan:
   - System prompt (Brain + Persona + Rules) dari cache atau database
   - Memory relevan dari pgvector melalui semantic search
   - Full transkrip session yang sedang berjalan dari Redis
   - Data project aktif dari Supabase
6. Backend mengirim semuanya ke Claude API dengan prompt caching aktif
7. Claude generate suggestion jawaban terbaik
8. Suggestion dikirim ke frontend melalui WebSocket dan langsung ditampilkan
9. Di layar pemilik, tampilan dibagi dua panel:
   - Panel kiri: Transkrip realtime apa yang diucapkan client (dalam Bahasa Indonesia hasil terjemahan)
   - Panel kanan: Suggestion jawaban dari AI — Bahasa Indonesia di atas, Bahasa Inggris di bawah

**Interaksi Pemilik Selama Call:**

Pemilik bisa berinteraksi dengan AI selama call berlangsung tanpa menghentikan session:
- Ketik feedback langsung ke AI: "ini terlalu teknikal, client-nya awam" → AI adjust suggestion berikutnya
- Ketik keyword untuk trigger informasi spesifik: ketik "deadline" → muncul timeline project, ketik "rate" → muncul info pricing
- Akses Phrase Bank dengan satu klik untuk situasi umum

**Prompt Caching Strategy Saat Call:**

Bagian-bagian prompt yang tidak berubah selama call (Brain, Persona, Rules, konteks project) di-cache di Claude API. Setiap request baru hanya mengirim bagian yang fresh (transkrip terbaru). Untuk menjaga cache tetap hidup, backend mengirim silent ping setiap 4 menit jika tidak ada aktivitas — ini mencegah cache expired saat client sedang diam lama.

#### 4.4.3 Tone Meter

Selama call berlangsung, AI menganalisis nada dan pilihan kata client dari transkrip secara realtime. Hasilnya ditampilkan sebagai indikator visual kecil di layar — misalnya indikator dengan label: Positive / Neutral / Skeptical / Frustrated. Ini membantu pemilik menyesuaikan cara berkomunikasi secara real-time berdasarkan mood client yang terdeteksi.

#### 4.4.4 Warning System

Warning adalah notifikasi penting yang muncul saat AI mendeteksi sesuatu yang perlu diperhatikan dari ucapan client. Warning ditampilkan sebagai banner/panel yang mencolok di layar — bukan bagian dari suggestion jawaban.

**Tipe-tipe Warning:**

**Scope Creep Warning:**
Muncul ketika client meminta sesuatu yang jelas-jelas di luar scope yang sudah disepakati di awal project. AI mengetahui scope awal dari data project dan bisa mendeteksi inkonsistensi. Warning ini muncul bersamaan dengan suggestion cara menolak dengan sopan atau cara menegosiasikan biaya tambahan.

**Red Flag Warning:**
Muncul ketika ada tanda-tanda yang mencurigakan dari client — misalnya menyebut budget yang tidak realistis untuk scope yang diminta, menolak untuk membayar deposit, atau menunjukkan tanda-tanda bahwa pembayaran akan bermasalah.

**Rate Negotiation Warning:**
Muncul ketika client mulai mencoba menegosiasikan harga ke bawah. Warning ini disertai dengan suggestion strategi negosiasi — misalnya "Turunkan sedikit tapi minta deposit lebih besar" atau "Tawarkan scope yang lebih kecil dulu".

**Objection Warning:**
Muncul ketika client menunjukkan keberatan terhadap deadline, pendekatan teknikal, atau keputusan yang sudah dibuat. Warning ini disertai suggestion cara menghadapi objection tersebut dengan confident.

**Behavior Warning:**
Muncul ketika AI mendeteksi pattern perilaku client yang tidak biasa atau berpotensi masalah berdasarkan perbandingan dengan history interaksi sebelumnya.

**Mekanisme Warning:**

- Hanya satu warning aktif di layar dalam satu waktu
- Warning baru masuk → warning lama auto-close → warning baru tampil
- Warning tidak auto-dismiss — tetap di layar sampai pemilik close manual (kecuali digantikan warning baru)
- Semua warning tersimpan ke database (tabel `call_warnings`) dengan timestamp dan snippet transkrip yang memicunya
- AI belajar dari pattern warning — semakin banyak data, semakin presisi deteksinya untuk client tersebut

#### 4.4.5 Rate Negotiation Coach

Ketika Rate Negotiation Warning aktif, selain warning itu sendiri, AI juga generate beberapa strategi konkret yang bisa digunakan saat itu juga:
- Anchor dengan value yang sudah diberikan sebelum sebut angka
- Tawarkan pengurangan scope daripada pengurangan harga
- Minta deposit lebih besar sebagai trade-off diskon kecil
- Explain breakdown harga secara transparan untuk justify rate

#### 4.4.6 Objection Handler

Ketika Objection Warning aktif, AI generate cara menghadapi objection tersebut dengan bahasa yang confident dan profesional. Jawaban ini tidak terdengar defensif — melainkan terdengar seperti orang yang sudah berkali-kali menghadapi situasi ini dan tahu cara terbaik mengatasinya.

#### 4.4.7 Quick Phrase Bank (Saat Call)

Di panel call session tersedia tombol-tombol quick phrase untuk situasi yang sering muncul. Satu klik → teks langsung muncul di area suggestion. Contoh phrase:
- "I need some time to give you an accurate estimate for that"
- "That would be outside the scope we initially agreed on"
- "I'd recommend a different approach that would be more efficient"
- "Let me think about the best solution and get back to you"
- "Based on my experience with similar projects, I suggest..."

Pemilik bisa menambah, edit, dan hapus phrase dari halaman Phrase Bank.

#### 4.4.8 Confidence Booster

Sebelum pemilik klik "Start Call Session", sistem menampilkan "Confidence Booster" — sebuah panel singkat yang berisi:
- Reminder tentang achievement yang sudah dicapai di project ini
- Poin-poin kuat yang bisa di-leverage saat ngobrol dengan client ini
- Reminder tentang expertise relevan yang dimiliki untuk topik yang kemungkinan akan dibahas

Tujuannya agar pemilik masuk ke call dengan mindset yang benar — sebagai seorang expert yang confident, bukan sebagai orang yang takut salah bicara.

---

### MODUL 5: POST-CALL PROCESSING

Setelah pemilik mengakhiri call session, sistem secara otomatis memproses semua yang terjadi selama call.

#### 4.5.1 Auto Summary Generation

AI membaca seluruh transkrip call session yang tersimpan di Redis dan men-generate ringkasan komprehensif yang mencakup:
- Topik-topik yang dibahas selama call
- Keputusan-keputusan yang dibuat selama call
- Pertanyaan client yang belum terjawab atau perlu follow-up
- Action items — apa yang perlu dikerjakan oleh pemilik setelah call ini
- Perubahan scope atau requirement (jika ada)
- Hal-hal penting yang disebutkan client yang perlu diperhatikan

Summary ini disimpan ke tabel `call_sessions` dan ditampilkan langsung setelah session berakhir.

#### 4.5.2 Follow-up Email Generator

Berdasarkan summary call yang sudah digenerate, AI langsung men-draft email follow-up yang bisa dikirim ke client. Email ini berisi:
- Ucapan terima kasih atas waktu yang diberikan untuk call
- Ringkasan poin-poin yang disepakati selama call
- Action items yang akan dilakukan beserta estimasi waktu
- Next steps yang diharapkan dari client (jika ada)

Email ditulis dalam Bahasa Inggris yang profesional, dengan tone sesuai komunikasi style yang sudah di-set di Brain. Pemilik bisa review, edit, dan copy untuk dikirim melalui email client biasa.

#### 4.5.3 Memory Consolidation

Setelah call selesai, background job dijalankan:
1. AI membaca full transkrip dan summary
2. Mengekstrak insight-insight penting (learned preferences client, technical decisions, warning patterns)
3. Menyimpan insight ke tabel `memories` di Supabase
4. Meng-embed insight ke pgvector untuk semantic search di masa depan
5. Update tabel `client_persona` dengan informasi baru yang dipelajari dari call ini
6. Membersihkan data sesi dari Redis

#### 4.5.4 Notes Auto-Update

Informasi penting dari call secara otomatis ditambahkan ke notes project — terutama hal-hal yang memperkaya pemahaman tentang karakter dan preferensi client.

---

### MODUL 6: CLIENT PERSONA PROFILING

Setiap kali ada interaksi dengan client — baik dari call session maupun dari catatan manual — AI secara bertahap membangun profil karakter client tersebut dan menyimpannya di tabel `client_persona`.

Profil ini mencakup:
- Gaya komunikasi client (formal/casual, teknikal/non-teknikal, langsung/berputar-putar)
- Hal-hal yang membuat client senang dan puas
- Hal-hal yang sering menjadi keberatan client
- Seberapa dalam pemahaman teknikal client
- Pattern perilaku dalam negosiasi
- Red flag yang pernah terdeteksi
- Preferensi dalam cara menerima informasi (suka penjelasan singkat atau detail)

Semakin banyak interaksi yang tersimpan, semakin akurat profil ini. AI menggunakan profil ini secara aktif untuk:
- Menyesuaikan tone dan level teknikal suggestion jawaban
- Menjadi lebih presisi dalam mendeteksi warning
- Memberikan Pre-Call Briefing yang makin relevan dari call ke call

---

### MODUL 7: PROJECT HEALTH SCORE

Setiap project memiliki Health Score yang dihitung otomatis berdasarkan beberapa faktor:

- **Deadline proximity** — seberapa dekat deadline, apakah ada milestone yang overdue
- **Communication recency** — kapan terakhir ada komunikasi dengan client, makin lama makin turun skornya
- **Warning count** — berapa banyak warning yang pernah muncul dan seberapa serius tipenya
- **Scope stability** — apakah sudah ada scope creep yang terdeteksi
- **Milestone progress** — berapa persen milestone yang sudah selesai vs yang seharusnya sudah selesai

Score ditampilkan sebagai angka 0-100 dengan indikator warna:
- 80-100: Hijau (Healthy)
- 50-79: Kuning (Needs Attention)
- 0-49: Merah (At Risk)

---

### MODUL 8: SMART FOLLOW-UP REMINDER

Sistem secara otomatis memantau kapan terakhir ada komunikasi dengan setiap client. Jika sudah melewati threshold tertentu (default 5 hari untuk project active) tanpa ada update, sistem menampilkan notifikasi di dashboard dan menawarkan untuk men-draft pesan follow-up.

AI akan men-generate pesan follow-up yang natural dan sesuai konteks — bukan template generic, tapi pesan yang spesifik berdasarkan apa yang terakhir dibahas dengan client tersebut.

---

### MODUL 9: PROPOSAL GENERATOR

Proposal Generator adalah fitur on-demand — tidak pernah auto-generate tanpa permintaan eksplisit dari pemilik.

**Flow:**
1. Pemilik masuk ke halaman project tertentu
2. Klik "Generate Proposal"
3. Jika data project sudah lengkap, AI langsung generate
4. Jika ada informasi yang kurang, AI tanya dulu sebelum generate
5. AI menghasilkan proposal lengkap dalam Bahasa Inggris yang profesional

Proposal yang dihasilkan mencakup:
- Pemahaman tentang masalah dan kebutuhan client
- Proposed solution dengan pendekatan teknikal yang jelas
- Tech stack yang akan digunakan beserta alasannya
- Timeline dan milestone breakdown
- Pricing dengan justifikasi yang kuat
- Kenapa harus memilih pemilik (ditulis berdasarkan expertise dari Brain)

Proposal ditulis dengan tone seorang senior developer yang sudah berkali-kali mengerjakan project serupa — confident, konkret, dan compelling.

---

### MODUL 10: DEADLINE SIMULATOR

Pemilik bisa input semua task yang perlu dikerjakan beserta estimasi waktu masing-masing. Sistem akan:
- Menghitung apakah timeline realistis berdasarkan jumlah task dan waktu yang tersedia
- Memberikan warning jika ada yang berisiko tidak kejar
- Menampilkan visualisasi simple tentang distribusi workload

---

### MODUL 11: POST-PROJECT DEBRIEF

Setelah project di-mark sebagai "Completed", AI secara otomatis (atau bisa di-trigger manual) men-generate analisis menyeluruh tentang project tersebut:
- Apa yang berjalan dengan baik
- Apa yang bermasalah dan bagaimana seharusnya ditangani
- Pelajaran yang bisa diterapkan untuk project serupa di masa depan
- Analisis tentang karakter client dan cara terbaik bekerja dengan tipe client seperti ini
- Apakah estimasi awal akurat dan di mana biasanya melesat

---

### MODUL 12: TEMPLATE LIBRARY (Global)

Koleksi jawaban dan response yang sudah terbukti efektif dari semua session yang pernah dilakukan. Pemilik bisa save jawaban tertentu sebagai template, beri label, dan reuse di project lain ketika situasinya mirip. Template Library bersifat global — tidak terikat ke satu project tertentu.

---

### MODUL 13: AI SELF-LEARNING SYSTEM

Semua interaksi dengan AI — baik di Training Chat, AI Assistant, maupun Call Session — berkontribusi pada pembelajaran AI. Mekanismenya:

- Setiap feedback yang diberikan pemilik ke AI disimpan sebagai structured memory
- Memory dikategorikan berdasarkan konteks (call/chat/negotiation/technical)
- Setiap request ke AI, backend melakukan semantic search untuk menemukan memory yang paling relevan dengan situasi saat ini
- Memory yang relevan di-inject ke system prompt sebagai tambahan konteks
- Hasilnya: AI makin lama makin "jadi" pemilik — makin presisi, makin sesuai style, makin tau cara terbaik menjawab situasi-situasi tertentu

---

### MODUL 14: KNOWLEDGE BASE (Per Project)

Knowledge Base adalah "otak" per project — tempat pemilik menyimpan semua informasi teknikal, konteks, dan dokumentasi yang relevan dengan project tersebut. KB ini dibaca oleh AI saat generate suggestion, Demo Plan, dan Pre-Call Briefing.

#### 4.14.1 Struktur Knowledge Base

Setiap project memiliki Knowledge Base dengan **5 tab tetap**:
- **Development** — arsitektur sistem, tech stack, alur kerja, endpoint API, skema database
- **Testing** — test case, bug yang diketahui, edge case, cara reproduce issue
- **Deployment** — infrastruktur, environment variables, pipeline CI/CD, cara deploy
- **Maintenance** — panduan troubleshooting, task rutin, monitoring, SLA
- **Changelog** — history perubahan, keputusan teknikal, catatan versi

Setiap tab memiliki:
- **Text area** — pemilik menulis bebas, auto-save dengan debounce 2 detik
- **Image gallery** — upload screenshot, wireframe, diagram (maks 20 gambar per tab)
- **Counter** — "X/20" menampilkan berapa slot gambar yang sudah terpakai
- **Tombol Process** — memproses semua konten tab (teks + deskripsi gambar) menjadi memories

#### 4.14.2 Image Understanding (Claude Vision)

Setiap gambar yang diupload ke Knowledge Base dianalisis oleh Claude Vision API:
1. Pemilik upload gambar (PNG, JPG, WebP — maks 5MB per gambar)
2. File disimpan di Supabase Storage bucket `knowledge-images`
3. Claude Vision menganalisis gambar dan menghasilkan deskripsi yang detail dan teknikal
4. Deskripsi disimpan di database dan langsung bisa digunakan sebagai konteks AI

**History deskripsi gambar:**
- Ketika gambar lama dihapus dan diganti gambar baru, deskripsi lama **tidak hilang**
- Deskripsi baru ditulis di atas dengan prefix `[UPDATE - tanggal]:`
- Seluruh history deskripsi tersimpan dalam satu field text yang terus bertambah
- Prinsip yang sama berlaku untuk perubahan konten teks tab (timestamp history)

#### 4.14.3 Proses Knowledge → Memory

Setelah pemilik klik tombol "Process" di sebuah tab:
1. Backend membaca konten teks + semua deskripsi gambar yang sudah dianalisis di tab tersebut
2. AI mengekstrak insight-insight penting dan menyusunnya menjadi memory yang berguna
3. Memory disimpan ke tabel `memories` dengan `context_type = 'knowledge'` dan `project_id` yang sesuai
4. Memory ini langsung tersedia untuk semantic search di Call Session dan AI Assistant

#### 4.14.4 Aturan Gambar

- Maksimal **20 gambar per tab** (5 tab × 20 = maksimal 100 gambar per project)
- Counter "X/20" selalu terlihat di UI
- Gambar bisa dihapus kapan saja untuk membebaskan slot
- Biaya Claude Vision hanya dihitung per gambar yang benar-benar dianalisis — bukan per slot tersedia

---

### MODUL 15: DEMO PLANNER (Per Project)

Demo Planner adalah fitur on-demand yang membantu pemilik mempersiapkan demo project kepada client. AI membaca seluruh Knowledge Base dan menghasilkan rencana demo yang terstruktur dan siap pakai.

#### 4.15.1 Cara Kerja

1. Pemilik masuk ke halaman Knowledge Base project, klik "Generate Demo Plan"
2. AI membaca semua 5 tab KB (teks + deskripsi gambar yang sudah diproses) + client persona
3. AI generate Demo Plan dengan **streaming response** (tampil bertahap seperti mengetik)
4. Demo Plan berisi beberapa stage:
   - **Opening** — cara membuka presentasi, highlight utama yang perlu disampaikan pertama
   - **Technical Walkthrough** — urutan fitur yang paling impresif untuk didemonstrasikan
   - **Potential Questions** — pertanyaan yang kemungkinan besar ditanyakan client beserta jawaban terbaik
   - **Objection Handling** — cara menangani keberatan umum selama demo
   - **Closing** — cara menutup demo dan langkah selanjutnya
5. Hasil disimpan ke tabel `demo_plans` sebagai history

#### 4.15.2 Demo Mode di Call Session

Ketika pemilik mengaktifkan toggle "Demo Call" sebelum memulai Call Session:
- Demo Plan terbaru dari project tersebut di-inject ke system prompt sebagai konteks tambahan
- AI suggestion menjadi lebih spesifik untuk konteks demo — lebih fokus ke showcasing dan menjawab pertanyaan teknikal
- Flag `is_demo_call = TRUE` tersimpan di record call session

#### 4.15.3 Readiness Score

Bersamaan dengan Demo Plan, AI juga memberikan:
- **Readiness Score** (0-100) — seberapa siap project ini untuk didemokan berdasarkan kelengkapan KB
- **Rekomendasi** — `ready` (hijau) / `caution` (kuning) / `not_ready` (merah)
- Saran spesifik apa yang perlu dilengkapi di KB sebelum demo jika score rendah

---

## 5. FITUR YANG TIDAK DIBANGUN

Fitur-fitur berikut secara eksplisit TIDAK dimasukkan ke dalam sistem ini dan tidak boleh diimplementasikan:

- Smart Contract / Agreement Generator
- Earnings Dashboard / Financial tracking
- Multi-user support
- Public-facing pages
- Client portal
- Invoice generation dan sending

---

## 6. TECHNICAL CONSTRAINTS

- Sistem ini adalah personal tool — tidak perlu dioptimasi untuk scale atau traffic tinggi
- Semua proses saat call session HARUS realtime — tidak boleh ada buffering atau delay yang terasa
- Error handling wajib diimplementasi di setiap layer — sistem tidak boleh crash saat call berlangsung
- Prompt caching WAJIB diaktifkan untuk semua request ke Claude API untuk efisiensi biaya
- Data antar project HARUS terisolasi sepenuhnya di level database query
- Brain data HARUS ter-cache dengan baik karena digunakan di setiap single request ke Claude API

---

## 7. NAMA SISTEM

**Proxie** — nama ini dipilih karena sistem ini secara literal berfungsi sebagai "proxy" pemilik saat berkomunikasi dengan client. Proxie adalah alter ego digital yang mewakili pemilik dengan cara terbaik.

---

*Dokumen ini adalah sumber kebenaran utama untuk seluruh pengembangan sistem Proxie. Semua keputusan implementasi harus merujuk ke dokumen ini terlebih dahulu.*
