"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, WS_URL } from "@/lib/api";
import { QRCodeSVG } from "qrcode.react";
import ReactMarkdown from "react-markdown";
import {
  Plus, Loader2, Phone, PhoneOff, Zap, Copy, Check,
  Trash2, ChevronRight, Mic, MicOff, Smartphone,
  Brain, Briefcase, Users, X, RefreshCw, Code2,
} from "lucide-react";

interface InterviewSession {
  id: string;
  session_name?: string;  // Optional for old sessions
  platform: string;
  custom_platform?: string;  // Optional for old sessions
  job_description: string;
  interview_mode: string;
  status: string;
  created_at: string;
  description_summary?: string;
}

interface Suggestion {
  id: string;
  question: string;
  answer_en: string;
  answer_id: string;
}

const PLATFORM_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  micro1: { label: "Micro1 / Zara", color: "#6366f1", bg: "#eef2ff" },
  alignerr: { label: "Alignerr", color: "#0284c7", bg: "#e0f2fe" },
  custom: { label: "Custom", color: "#64748b", bg: "#f1f5f9" },
};

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  pending: { label: "Pending", color: "#64748b", bg: "#f1f5f9" },
  active: { label: "Active", color: "#22c55e", bg: "#dcfce7" },
  completed: { label: "Completed", color: "#6366f1", bg: "#eef2ff" },
  accepted: { label: "Accepted ✓", color: "#16a34a", bg: "#dcfce7" },
  rejected: { label: "Rejected", color: "#dc2626", bg: "#fee2e2" },
  withdrawn: { label: "Withdrawn", color: "#94a3b8", bg: "#f8fafc" },
};

export default function InterviewPage() {
  const queryClient = useQueryClient();
  const [activeSession, setActiveSession] = useState<InterviewSession | null>(null);
  const [sessionState, setSessionState] = useState<"idle" | "setup" | "live" | "ended">("idle");
  const [showCreate, setShowCreate] = useState(false);

  const DEFAULT_FORM = { session_name: "", platform: "custom", custom_platform: "", job_description: "", interview_mode: "technical" };

  const [createForm, setCreateForm] = useState<{ session_name: string; platform: string; custom_platform: string; job_description: string; interview_mode: string }>(() => {
    // Persist form ke localStorage biar JD gak ilang saat refresh
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("proxie_interview_form");
        if (saved) {
          // Merge dengan default supaya field baru (session_name, custom_platform) selalu ada
          return { ...DEFAULT_FORM, ...JSON.parse(saved) };
        }
      } catch { /* ignore */ }
    }
    return DEFAULT_FORM;
  });

  // Auto-save form ke localStorage tiap kali berubah
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("proxie_interview_form", JSON.stringify(createForm));
      } catch { /* ignore */ }
    }
  }, [createForm]);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [transcript, setTranscript] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [copiedEN, setCopiedEN] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [interviewError, setInterviewError] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<"qr" | "inline">("inline");
  const [localIp, setLocalIp] = useState("192.168.x.x");
  const [analyzingCode, setAnalyzingCode] = useState(false);
  const [showLiveQr, setShowLiveQr] = useState(false);
  const [showSummary, setShowSummary] = useState(true);
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [summaryEdit, setSummaryEdit] = useState("");
  const [regeneratingSummary, setRegeneratingSummary] = useState(false);

  // Persist localIp ke localStorage biar gak ilang saat refresh
  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("proxie_local_ip");
      if (saved && saved !== "192.168.x.x") setLocalIp(saved);
    }
  }, []);
  useEffect(() => {
    if (typeof window !== "undefined" && localIp && localIp !== "192.168.x.x") {
      localStorage.setItem("proxie_local_ip", localIp);
    }
  }, [localIp]);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const { data: sessions = [], isLoading } = useQuery<InterviewSession[]>({
    queryKey: ["interview_sessions"],
    queryFn: () => api.get("/interview").then((r) => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (data: typeof createForm) => api.post("/interview", data).then((r) => r.data),
    onSuccess: (session) => {
      queryClient.invalidateQueries({ queryKey: ["interview_sessions"] });
      setActiveSession(session);
      setSessionState("setup");
      setShowCreate(false);
      // Reset form ke default supaya sesi berikutnya fresh (JD lama gak carry over)
      const freshForm = { platform: "custom", job_description: "", interview_mode: "technical" };
      setCreateForm(freshForm);
      // IMPORTANT: Clear localStorage supaya sesi baru benar-benar bersih
      if (typeof window !== "undefined") {
        localStorage.removeItem("proxie_interview_form");
      }
      // Clear state runtime supaya bersih dari sesi sebelumnya
      setSuggestion(null);
      setTranscript("");
      setWsError(null);
    },
    onError: () => setInterviewError("Gagal membuat sesi interview. Coba lagi."),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.put(`/interview/${id}`, { status }).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["interview_sessions"] }),
    onError: () => setInterviewError("Gagal update status. Coba lagi."),
  });

  const updateSummaryMutation = useMutation({
    mutationFn: ({ id, description_summary }: { id: string; description_summary: string }) =>
      api.put(`/interview/${id}`, { description_summary }).then((r) => r.data),
    onSuccess: (updatedSession) => {
      queryClient.invalidateQueries({ queryKey: ["interview_sessions"] });
      // Update activeSession state supaya UI langsung reflect perubahan
      if (activeSession && activeSession.id === updatedSession.id) {
        setActiveSession({ ...activeSession, description_summary: updatedSession.description_summary });
      }
      setIsEditingSummary(false);
    },
    onError: () => setInterviewError("Gagal update summary. Coba lagi."),
  });

  const regenerateSummaryMutation = useMutation({
    mutationFn: (id: string) =>
      api.post(`/interview/${id}/summarize`).then((r) => r.data),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["interview_sessions"] });
      if (activeSession) {
        setActiveSession({ ...activeSession, description_summary: data.description_summary });
      }
    },
    onError: () => setInterviewError("Gagal regenerate summary. Coba lagi."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/interview/${id}`).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["interview_sessions"] }),
    onError: () => setInterviewError("Gagal hapus sesi. Coba lagi."),
  });

  // QR code URL
  const mobileUrl = activeSession
    ? `http://${localIp}:3000/interview/mobile?session=${activeSession.id}`
    : "";

  const connectWebSocket = useCallback(() => {
    if (!activeSession) return;
    const token = process.env.NEXT_PUBLIC_AUTH_TOKEN || "proxie-secret-token-ganti-ini";
    const ws = new WebSocket(`${WS_URL}/interview/ws/${activeSession.id}?token=${token}&type=desktop`);
    wsRef.current = ws;

    ws.onopen = () => { setWsError(null); };
    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === "transcript") setTranscript(data.text);
        else if (data.type === "processing") { setIsProcessing(true); setSuggestion(null); }
        else if (data.type === "suggestion") {
          setIsProcessing(false);
          setSuggestion({ id: data.id, question: data.question, answer_en: data.answer_en, answer_id: data.answer_id });
          setTranscript("");  // clear running transcript, sudah di-consume jadi question di suggestion
        }
        else if (data.type === "trigger_screenshot") {
          console.log("[Interview] Screenshot triggered from HP/Electron");
          captureCodeScreenshot();
        } else if (data.type === "error") setWsError(data.message);
      } catch { /* ignore */ }
    };
    ws.onclose = () => { if (sessionState === "live") setWsError("Koneksi terputus"); };
    ws.onerror = () => setWsError("WebSocket error");
  }, [activeSession, sessionState]);

  const startSession = async () => {
    if (!activeSession) return;
    setWsError(null);

    try {
      console.log("[Interview] Memanggil getDisplayMedia...");
      // Chrome WAJIB video:true untuk getDisplayMedia. Kita ambil video lalu stop.
      // User harus centang "Share tab audio" atau "Share system audio" di popup.
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        } as MediaTrackConstraints,
      });
      console.log("[Interview] getDisplayMedia OK", {
        video: stream.getVideoTracks().length,
        audio: stream.getAudioTracks().length,
      });

      // Cek apakah ada audio track
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        setWsError("Tidak ada audio yang di-share. Ulangi dan CENTANG 'Share tab audio' / 'Share system audio' di popup.");
        return;
      }

      // Simpan stream lengkap (video + audio) untuk screenshot Test Code
      streamRef.current = stream;
      // Buat MediaStream terpisah khusus audio untuk MediaRecorder
      const audioStream = new MediaStream(audioTracks);

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";

      connectWebSocket();
      setSessionState("live");
      updateStatusMutation.mutate({ id: activeSession.id, status: "active" });

      // Cycle stop+start setiap 4 detik supaya tiap blob = webm lengkap (ada header)
      // Ini WAJIB untuk Groq Whisper — chunk mentah dari mr.start(3000) TANPA header di-reject 400
      const CHUNK_MS = 3000;
      let stopping = false;

      const startCycle = () => {
        if (stopping || !streamRef.current) return;
        const mr = new MediaRecorder(audioStream, { mimeType });
        mediaRecorderRef.current = mr;
        const chunks: Blob[] = [];

        mr.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        mr.onstop = () => {
          if (chunks.length && wsRef.current?.readyState === WebSocket.OPEN) {
            const blob = new Blob(chunks, { type: mimeType });
            // Skip blob terlalu kecil (silence)
            if (blob.size > 2000) {
              wsRef.current.send(blob);
            }
          }
          if (!stopping) startCycle();
        };

        mr.start();
        setTimeout(() => {
          if (mr.state === "recording") mr.stop();
        }, CHUNK_MS);
      };

      startCycle();

      // Handle jika user stop share screen manual
      audioStream.getAudioTracks()[0].onended = () => {
        stopping = true;
        if (sessionState === "live") endSession();
      };
      // Simpan flag stopping ke ref biar endSession bisa akses (via closure)
      (mediaRecorderRef as unknown as { _stopping?: () => void })._stopping = () => { stopping = true; };

    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      const msg = err instanceof Error ? err.message : String(err);
      // NotAllowedError = user klik Cancel — expected behavior, jangan console.error
      if (name === "NotAllowedError" || msg.includes("Permission denied")) {
        console.log("[Interview] User cancelled share screen dialog");
        setWsError("Kamu klik Batal. Klik Mulai Interview lagi lalu pilih layar + centang audio → Bagikan.");
      } else if (name === "NotSupportedError") {
        console.error("[Interview] Browser not supported:", err);
        setWsError("Browser tidak support. Pakai Chrome/Edge terbaru di localhost atau HTTPS.");
      } else if (name === "NotFoundError") {
        console.error("[Interview] No audio source:", err);
        setWsError("Tidak ada source audio. Pastikan Chrome versi baru dan pilih tab yang ada audionya.");
      } else {
        console.error("[Interview] getDisplayMedia error:", err);
        setWsError(`Gagal start: ${name || "Error"} — ${msg}`);
      }
    }
  };

  const endSession = () => {
    const stopFlag = (mediaRecorderRef as unknown as { _stopping?: () => void })._stopping;
    if (stopFlag) stopFlag();
    mediaRecorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    wsRef.current?.close();
    if (activeSession) updateStatusMutation.mutate({ id: activeSession.id, status: "completed" });
    setSessionState("ended");
  };

  useEffect(() => {
    return () => {
      mediaRecorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      wsRef.current?.close();
    };
  }, []);

  const captureCodeScreenshot = async () => {
    if (!activeSession || !streamRef.current) {
      setWsError("Session belum aktif. Mulai session dulu.");
      return;
    }
    const videoTrack = streamRef.current.getVideoTracks()[0];
    if (!videoTrack || videoTrack.readyState !== "live") {
      setWsError("Video track tidak tersedia. Restart session dan pilih 'Seluruh Layar' atau 'Tab Chrome'.");
      return;
    }

    setAnalyzingCode(true);
    setIsProcessing(true);
    setSuggestion(null);
    try {
      // Capture 1 frame via ImageCapture atau canvas
      const video = document.createElement("video");
      video.srcObject = new MediaStream([videoTrack]);
      await video.play();

      // Tunggu metadata ready
      await new Promise<void>((resolve) => {
        if (video.videoWidth > 0) resolve();
        else video.onloadedmetadata = () => resolve();
      });

      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context tidak tersedia");
      ctx.drawImage(video, 0, 0);
      video.pause();
      video.srcObject = null;

      const dataUrl = canvas.toDataURL("image/png");
      const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, "");

      console.log("[Interview] Screenshot captured", { width: canvas.width, height: canvas.height, size: base64.length });

      // POST ke backend
      const res = await api.post("/interview/analyze-code", {
        session_id: activeSession.id,
        image_base64: base64,
        image_media_type: "image/png",
        interview_mode: activeSession.interview_mode,
        job_description: activeSession.job_description,
      });

      // Set suggestion langsung (WS Redis polling juga akan push, tapi ini lebih cepat)
      setSuggestion({
        id: res.data.id,
        question: res.data.question,
        answer_en: res.data.answer_en,
        answer_id: res.data.answer_id,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[Interview] Analyze code error:", err);
      setWsError(`Gagal analisa screenshot: ${msg}`);
    } finally {
      setAnalyzingCode(false);
      setIsProcessing(false);
    }
  };

  const copyEN = () => {
    if (!suggestion) return;
    navigator.clipboard.writeText(suggestion.answer_en);
    setCopiedEN(true);
    setTimeout(() => setCopiedEN(false), 2000);
  };

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Interview Mode" subtitle="AI-assisted interview dengan Groq Whisper + Claude" />
        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Global error banner */}
          <AnimatePresence>
            {interviewError && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                style={{ background: "#fff5f5", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 16px", display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>{interviewError}</span>
                <button onClick={() => setInterviewError(null)} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2 }}>
                  <X size={13} color="#dc2626" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Session list + create */}
          {sessionState === "idle" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 360px", gap: 20 }}>
              {/* Sessions */}
              <div className="card" style={{ overflow: "hidden" }}>
                <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Interview Sessions</p>
                  <motion.button onClick={() => setShowCreate(true)} whileHover={{ scale: 1.03 }} className="btn-primary" style={{ fontSize: 12 }}>
                    <Plus size={13} /> Sesi Baru
                  </motion.button>
                </div>
                {isLoading ? (
                  <div style={{ padding: 40, display: "flex", justifyContent: "center" }}>
                    <Loader2 size={20} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
                  </div>
                ) : sessions.length === 0 ? (
                  <div style={{ padding: "40px 20px", textAlign: "center" }}>
                    <Brain size={32} color="var(--text-muted)" style={{ opacity: 0.3, display: "block", margin: "0 auto 12px" }} />
                    <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Belum ada sesi interview. Buat sesi baru untuk mulai.</p>
                  </div>
                ) : (
                  sessions.map((s) => {
                    const platform = PLATFORM_CONFIG[s.platform] || PLATFORM_CONFIG.custom;
                    const statusCfg = STATUS_CONFIG[s.status] || STATUS_CONFIG.pending;
                    
                    // Display name: session_name if available, otherwise custom_platform, otherwise platform label
                    // Safety: handle undefined/null values from old sessions
                    const displayName = (s.session_name && s.session_name.trim()) || 
                                       (s.platform === "custom" && s.custom_platform && s.custom_platform.trim()) || 
                                       platform.label;
                    
                    return (
                      <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 20px", borderBottom: "1px solid #f1f5f9", cursor: "pointer" }}
                        onClick={() => { setActiveSession(s); setSessionState("setup"); }}>
                        <div style={{ width: 38, height: 38, borderRadius: 10, background: platform.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <Briefcase size={16} color={platform.color} />
                        </div>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{displayName}</p>
                          <p style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {s.interview_mode === "culture" ? "Culture" : "Technical"} · {new Date(s.created_at).toLocaleDateString("id-ID")}
                          </p>
                        </div>
                        <span style={{ fontSize: 11, fontWeight: 700, color: statusCfg.color, background: statusCfg.bg, padding: "3px 10px", borderRadius: 99 }}>{statusCfg.label}</span>
                        <div style={{ display: "flex", gap: 6 }}>
                          <ChevronRight size={14} color="var(--text-muted)" />
                          <button onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(s.id); }} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, opacity: 0.4 }}>
                            <Trash2 size={12} color="#ef4444" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Create form */}
              {showCreate && (
                <div className="card" style={{ padding: 24 }}>
                  <p style={{ fontSize: 14, fontWeight: 700, marginBottom: 16 }}>Buat Sesi Baru</p>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>
                        Nama Sesi <span style={{ color: "var(--indigo)" }}>*</span>
                      </label>
                      <input 
                        type="text"
                        value={createForm.session_name} 
                        onChange={(e) => setCreateForm(p => ({ ...p, session_name: e.target.value }))}
                        placeholder="e.g., Full Stack Engineer Interview"
                        style={{ width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", background: "white" }}
                        onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")}
                        onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>Platform</label>
                      <select value={createForm.platform} onChange={(e) => setCreateForm(p => ({ ...p, platform: e.target.value }))} style={{ width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", background: "white" }}>
                        <option value="micro1">Micro1 / Zara</option>
                        <option value="alignerr">Alignerr</option>
                        <option value="custom">Custom / Lainnya</option>
                      </select>
                    </div>
                    {createForm.platform === "custom" && (
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>
                          Platform Custom (opsional)
                        </label>
                        <input 
                          type="text"
                          value={createForm.custom_platform} 
                          onChange={(e) => setCreateForm(p => ({ ...p, custom_platform: e.target.value }))}
                          placeholder="e.g., Toptal, Upwork, Freelancer"
                          style={{ width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", background: "white" }}
                          onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")}
                          onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
                        />
                      </div>
                    )}
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>Mode</label>
                      <div style={{ display: "flex", gap: 8 }}>
                        {[{ k: "technical", label: "⚡ Technical" }, { k: "culture", label: "🤝 Culture" }].map(({ k, label }) => (
                          <button key={k} onClick={() => setCreateForm(p => ({ ...p, interview_mode: k }))} style={{ flex: 1, padding: "8px", borderRadius: 8, border: `1px solid ${createForm.interview_mode === k ? "var(--indigo)" : "var(--border)"}`, background: createForm.interview_mode === k ? "var(--indigo-light)" : "white", color: createForm.interview_mode === k ? "var(--indigo)" : "var(--text-secondary)", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>Job Description (opsional)</label>
                      <textarea value={createForm.job_description} onChange={(e) => setCreateForm(p => ({ ...p, job_description: e.target.value }))} placeholder="Paste job description di sini..." style={{ width: "100%", minHeight: 100, border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 12, outline: "none", background: "#f8fafc", resize: "vertical", fontFamily: "inherit" }} onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")} onBlur={(e) => (e.target.style.borderColor = "var(--border)")} />
                    </div>
                    <motion.button 
                      onClick={() => {
                        if (!createForm.session_name || !createForm.session_name.trim()) {
                          alert("Nama sesi harus diisi!");
                          return;
                        }
                        createMutation.mutate(createForm);
                      }} 
                      disabled={createMutation.isPending || !createForm.session_name || !createForm.session_name.trim()} 
                      whileHover={{ scale: 1.02 }} 
                      className="btn-primary" 
                      style={{ justifyContent: "center", opacity: (!createForm.session_name || !createForm.session_name.trim()) ? 0.5 : 1 }}
                    >
                      {createMutation.isPending ? <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Membuat...</> : <><Plus size={13} /> Buat Sesi</>}
                    </motion.button>
                    <button onClick={() => setShowCreate(false)} style={{ padding: "8px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, color: "var(--text-secondary)" }}>Batal</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Setup/briefing */}
          {sessionState === "setup" && activeSession && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 20 }}>
              <div className="card" style={{ padding: 24 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
                  <div>
                    <p style={{ fontSize: 16, fontWeight: 800 }}>Siap Mulai Interview</p>
                    <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                      {PLATFORM_CONFIG[activeSession.platform]?.label} · {activeSession.interview_mode === "culture" ? "Culture Mode" : "Technical Mode"}
                    </p>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, background: "#f1f5f9", padding: "4px 8px", borderRadius: 6, width: "fit-content" }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Session ID</span>
                      <code style={{ fontSize: 11, color: "var(--indigo)", fontFamily: "monospace" }}>{activeSession.id}</code>
                      <button
                        onClick={() => { navigator.clipboard.writeText(activeSession.id); }}
                        title="Copy session ID untuk Electron Float"
                        style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, display: "flex", alignItems: "center" }}
                      >
                        <Copy size={11} color="var(--indigo)" />
                      </button>
                    </div>
                  </div>
                  <button onClick={() => setSessionState("idle")} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 4 }}>
                    <X size={16} color="var(--text-muted)" />
                  </button>
                </div>

                {/* AI Summary Section */}
                {(activeSession.description_summary || activeSession.job_description) && (
                  <div style={{ background: "linear-gradient(135deg, #f0f4ff, #f8fafc)", border: "1px solid #c7d2fe", borderRadius: 12, padding: 16, marginBottom: 20 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                      <button
                        onClick={() => setShowSummary(!showSummary)}
                        style={{ display: "flex", alignItems: "center", gap: 8, border: "none", background: "transparent", cursor: "pointer", padding: 0 }}
                      >
                        <Brain size={16} color="var(--indigo)" />
                        <span style={{ fontSize: 13, fontWeight: 700, color: "var(--indigo)" }}>
                          AI Summary — Apa yang AI Pelajari
                        </span>
                        <motion.div
                          animate={{ rotate: showSummary ? 180 : 0 }}
                          transition={{ duration: 0.2 }}
                          style={{ display: "flex", alignItems: "center" }}
                        >
                          <ChevronRight size={14} color="var(--indigo)" />
                        </motion.div>
                      </button>
                      {activeSession.job_description && !regenerateSummaryMutation.isPending && (
                        <button
                          onClick={() => regenerateSummaryMutation.mutate(activeSession.id)}
                          disabled={regeneratingSummary}
                          title="Regenerate summary dari job description"
                          style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 10px", borderRadius: 6, border: "1px solid var(--indigo)", background: "white", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "var(--indigo)" }}
                        >
                          <RefreshCw size={11} /> Regenerate
                        </button>
                      )}
                      {regenerateSummaryMutation.isPending && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--indigo)" }}>
                          <Loader2 size={11} style={{ animation: "spin 1s linear infinite" }} />
                          <span>Generating...</span>
                        </div>
                      )}
                    </div>

                    <AnimatePresence>
                      {showSummary && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          style={{ overflow: "hidden" }}
                        >
                          {activeSession.description_summary ? (
                            <div>
                              {isEditingSummary ? (
                                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                  <textarea
                                    value={summaryEdit}
                                    onChange={(e) => setSummaryEdit(e.target.value)}
                                    style={{ width: "100%", minHeight: 150, border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px", fontSize: 12, outline: "none", background: "white", resize: "vertical", fontFamily: "inherit", lineHeight: 1.6 }}
                                    placeholder="Edit summary..."
                                  />
                                  <div style={{ display: "flex", gap: 8 }}>
                                    <button
                                      onClick={() => {
                                        updateSummaryMutation.mutate({
                                          id: activeSession.id,
                                          description_summary: summaryEdit,
                                        });
                                      }}
                                      disabled={updateSummaryMutation.isPending}
                                      style={{ padding: "6px 14px", borderRadius: 6, border: "none", background: "var(--indigo)", color: "white", cursor: "pointer", fontSize: 12, fontWeight: 600 }}
                                    >
                                      {updateSummaryMutation.isPending ? "Saving..." : "Save"}
                                    </button>
                                    <button
                                      onClick={() => setIsEditingSummary(false)}
                                      style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
                                    <div style={{ fontSize: 12, color: "#4338ca", lineHeight: 1.7, whiteSpace: "pre-wrap", flex: 1 }}>
                                      {activeSession.description_summary}
                                    </div>
                                    <button
                                      onClick={() => {
                                        setSummaryEdit(activeSession.description_summary || "");
                                        setIsEditingSummary(true);
                                      }}
                                      title="Edit summary"
                                      style={{ border: "none", background: "transparent", cursor: "pointer", padding: 4, opacity: 0.6, flexShrink: 0 }}
                                    >
                                      <Code2 size={13} color="var(--indigo)" />
                                    </button>
                                  </div>
                                  <p style={{ fontSize: 10, color: "#6366f1", opacity: 0.7, marginTop: 8 }}>
                                    💡 AI akan gunakan summary ini untuk jawab pertanyaan interview. Kamu bisa edit kalau perlu tambah info.
                                  </p>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div style={{ padding: "12px 0" }}>
                              <p style={{ fontSize: 12, color: "#6366f1", marginBottom: 8 }}>
                                Tidak ada job description. Summary akan di-generate otomatis jika kamu input JD saat buat sesi.
                              </p>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {/* Display mode toggle */}
                <div style={{ background: "#f8fafc", borderRadius: 12, padding: 16, marginBottom: 20 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.05em" }}>Tampilkan Suggestion Di</p>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button onClick={() => setDisplayMode("inline")} style={{ flex: 1, padding: "10px", borderRadius: 10, border: `1px solid ${displayMode === "inline" ? "var(--indigo)" : "var(--border)"}`, background: displayMode === "inline" ? "var(--indigo-light)" : "white", color: displayMode === "inline" ? "var(--indigo)" : "var(--text-secondary)", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>
                      💻 Layar Ini
                    </button>
                    <button onClick={() => setDisplayMode("qr")} style={{ flex: 1, padding: "10px", borderRadius: 10, border: `1px solid ${displayMode === "qr" ? "var(--indigo)" : "var(--border)"}`, background: displayMode === "qr" ? "var(--indigo-light)" : "white", color: displayMode === "qr" ? "var(--indigo)" : "var(--text-secondary)", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>
                      📱 HP via QR
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    console.log("[Interview] Mulai Interview clicked", { activeSession, sessionState });
                    startSession();
                  }}
                  className="btn-primary"
                  style={{ width: "100%", justifyContent: "center", fontSize: 14, padding: "12px", display: "flex", alignItems: "center", gap: 8, cursor: "pointer", position: "relative", zIndex: 10 }}
                >
                  <Phone size={15} /> Mulai Interview Session
                </button>
              </div>

              {/* QR code panel */}
              <div className="card" style={{ padding: 24, display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Smartphone size={16} color="var(--indigo)" />
                  <p style={{ fontSize: 13, fontWeight: 700 }}>Mobile Teleprompter</p>
                </div>
                <p style={{ fontSize: 12, color: "var(--text-muted)", textAlign: "center" }}>Scan dari HP untuk tampilkan suggestion di layar terpisah</p>
                <div style={{ background: "white", padding: 12, borderRadius: 12, border: "1px solid var(--border)" }}>
                  <QRCodeSVG value={mobileUrl || "http://proxie.local"} size={160} />
                </div>
                <div style={{ width: "100%" }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: 4 }}>IP Laptop kamu</label>
                  <input value={localIp} onChange={(e) => setLocalIp(e.target.value)} placeholder="192.168.x.x" style={{ width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "6px 10px", fontSize: 12, outline: "none", background: "white", color: "var(--text-primary)" }} />
                  <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 4 }}>Cek dengan: ipconfig (cari IPv4)</p>
                </div>
              </div>
            </div>
          )}

          {/* Live session */}
          {sessionState === "live" && activeSession && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Control bar */}
              <div className="card" style={{ padding: "12px 20px", display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#ef4444", fontWeight: 700 }}>
                  <motion.div animate={{ scale: [1, 1.3, 1] }} transition={{ repeat: Infinity, duration: 1.5 }} style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444" }} />
                  LIVE · {PLATFORM_CONFIG[activeSession.platform]?.label}
                </div>
                <span style={{ fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 99, background: activeSession.interview_mode === "culture" ? "#fef3c7" : "#eef2ff", color: activeSession.interview_mode === "culture" ? "#d97706" : "var(--indigo)" }}>
                  {activeSession.interview_mode === "culture" ? "🤝 Culture" : "⚡ Technical"}
                </span>
                <button
                  onClick={() => { navigator.clipboard.writeText(activeSession.id); }}
                  title="Copy session ID untuk Electron Float"
                  style={{ display: "flex", alignItems: "center", gap: 4, padding: "3px 8px", borderRadius: 6, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 10, fontFamily: "monospace", color: "var(--text-muted)" }}
                >
                  <Copy size={10} /> {activeSession.id.slice(0, 8)}...
                </button>
                <span style={{ flex: 1 }} />
                {activeSession.interview_mode === "technical" && (
                  <motion.button
                    onClick={captureCodeScreenshot}
                    disabled={analyzingCode}
                    whileHover={{ scale: 1.03 }}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 10, border: "none", background: analyzingCode ? "#94a3b8" : "linear-gradient(135deg, #6366f1, #4f46e5)", color: "white", cursor: analyzingCode ? "wait" : "pointer", fontSize: 13, fontWeight: 700 }}
                    title="Screenshot layar → analisa coding challenge via AI"
                  >
                    {analyzingCode ? <Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> : <Code2 size={13} />}
                    {analyzingCode ? "Analisa..." : "Test Code"}
                  </motion.button>
                )}
                <motion.button
                  onClick={() => setShowLiveQr((s) => !s)}
                  whileHover={{ scale: 1.03 }}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 10, border: "1px solid var(--border)", background: showLiveQr ? "var(--indigo-light)" : "white", color: showLiveQr ? "var(--indigo)" : "var(--text-secondary)", cursor: "pointer", fontSize: 12, fontWeight: 700 }}
                  title="Toggle QR untuk scan HP"
                >
                  <Smartphone size={13} /> QR
                </motion.button>
                <motion.button onClick={endSession} whileHover={{ scale: 1.03 }} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 16px", borderRadius: 10, border: "none", background: "linear-gradient(135deg, #ef4444, #dc2626)", color: "white", cursor: "pointer", fontSize: 13, fontWeight: 700 }}>
                  <PhoneOff size={13} /> End Session
                </motion.button>
              </div>

              {wsError && (
                <div style={{ background: "#fff5f5", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 16px", display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>{wsError}</span>
                  <button onClick={() => setWsError(null)} style={{ border: "none", background: "transparent", cursor: "pointer" }}><X size={13} color="#dc2626" /></button>
                </div>
              )}

              {/* QR panel — toggle via tombol QR di control bar */}
              <AnimatePresence>
                {showLiveQr && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="card"
                    style={{ padding: 16, display: "flex", alignItems: "center", gap: 20, overflow: "hidden" }}
                  >
                    <div style={{ background: "white", padding: 8, borderRadius: 10, border: "1px solid var(--border)", flexShrink: 0 }}>
                      <QRCodeSVG value={mobileUrl || "http://proxie.local"} size={120} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>Scan dari HP</p>
                      <p style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8 }}>Buka teleprompter di HP + tombol Test Code</p>
                      <div style={{ background: "#f8fafc", padding: "6px 10px", borderRadius: 6, fontSize: 11, fontFamily: "monospace", color: "var(--text-secondary)", wordBreak: "break-all", marginBottom: 6 }}>
                        {mobileUrl}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <label style={{ fontSize: 11, color: "var(--text-muted)" }}>IP:</label>
                        <input value={localIp} onChange={(e) => setLocalIp(e.target.value)} placeholder="192.168.x.x" style={{ border: "1px solid var(--border)", borderRadius: 6, padding: "4px 8px", fontSize: 11, outline: "none", width: 140 }} />
                        <button
                          onClick={() => navigator.clipboard.writeText(mobileUrl)}
                          style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 10, fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}
                        >
                          <Copy size={10} /> Copy URL
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Panel Pertanyaan Berjalan — real-time, muncul selama interviewer bicara */}
              {transcript && (
                <div className="card" style={{ padding: "14px 18px", background: "linear-gradient(135deg, #fef3c7, #fef9c3)", border: "1px solid #fcd34d" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.2 }} style={{ width: 8, height: 8, borderRadius: "50%", background: "#f59e0b" }} />
                    <span style={{ fontSize: 10, fontWeight: 800, color: "#92400e", textTransform: "uppercase", letterSpacing: "0.08em" }}>Interviewer sedang bicara · flush setelah 3 detik silence</span>
                  </div>
                  <p style={{ fontSize: 15, color: "#78350f", lineHeight: 1.6, fontWeight: 500 }}>{transcript}</p>
                </div>
              )}

              {/* Suggestion panel */}
              <div className="card" style={{ padding: 24, minHeight: 280 }}>
                {isProcessing ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: 200, gap: 12 }}>
                    <Loader2 size={28} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
                    <p style={{ fontSize: 13, color: "var(--indigo)", fontWeight: 600 }}>AI sedang menyiapkan jawaban...</p>
                  </div>
                ) : suggestion ? (
                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                      <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Pertanyaan: <strong style={{ color: "var(--text-primary)" }}>{suggestion.question}</strong></p>
                      <motion.button onClick={copyEN} whileHover={{ scale: 1.05 }} style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 8, border: "1px solid var(--border)", background: copiedEN ? "#dcfce7" : "white", cursor: "pointer", fontSize: 11, fontWeight: 600, color: copiedEN ? "#16a34a" : "var(--text-secondary)" }}>
                        {copiedEN ? <Check size={12} /> : <Copy size={12} />} {copiedEN ? "Copied!" : "Copy EN"}
                      </motion.button>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                      <div>
                        <p style={{ fontSize: 10, fontWeight: 800, color: "var(--indigo)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>🇮🇩 Bahasa Indonesia — baca & pahami</p>
                        <div className="md-desktop" style={{ background: "linear-gradient(135deg, #eef2ff, #f0f4ff)", border: "1px solid #c7d2fe", borderRadius: 12, padding: "16px 18px", fontSize: 14, color: "#1e1b4b", lineHeight: 1.7 }}>
                          <ReactMarkdown>{suggestion.answer_id}</ReactMarkdown>
                        </div>
                      </div>
                      <div>
                        <p style={{ fontSize: 10, fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>🇺🇸 English — ucapkan ke interviewer</p>
                        <div className="md-desktop" style={{ background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 12, padding: "14px 16px", fontSize: 14, color: "var(--text-primary)", lineHeight: 1.7 }}>
                          <ReactMarkdown>{suggestion.answer_en}</ReactMarkdown>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: 200, opacity: 0.5 }}>
                    <Zap size={32} color="var(--text-muted)" style={{ marginBottom: 10 }} />
                    <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Suggestion akan muncul setelah interviewer bicara</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Ended */}
          {sessionState === "ended" && activeSession && (
            <div className="card" style={{ padding: 32, textAlign: "center" }}>
              <p style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>Session Selesai</p>
              <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 24 }}>Update status interview ini:</p>
              <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                {["accepted", "rejected", "withdrawn"].map((s) => {
                  const cfg = STATUS_CONFIG[s];
                  return (
                    <motion.button key={s} onClick={() => { updateStatusMutation.mutate({ id: activeSession.id, status: s }); setSessionState("idle"); }} whileHover={{ scale: 1.03 }} style={{ padding: "8px 20px", borderRadius: 10, border: `1px solid ${cfg.color}30`, background: cfg.bg, color: cfg.color, cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                      {cfg.label}
                    </motion.button>
                  );
                })}
                <motion.button onClick={() => setSessionState("idle")} whileHover={{ scale: 1.03 }} style={{ padding: "8px 20px", borderRadius: 10, border: "1px solid var(--border)", background: "white", color: "var(--text-secondary)", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                  <RefreshCw size={13} style={{ display: "inline", marginRight: 6, verticalAlign: "middle" }} /> Kembali
                </motion.button>
              </div>
            </div>
          )}

        </div>
      </main>
      
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .md-desktop h1, .md-desktop h2, .md-desktop h3 {
          font-size: 12px; font-weight: 800; margin-top: 14px; margin-bottom: 6px;
          color: var(--indigo); text-transform: uppercase; letter-spacing: 0.06em;
        }
        .md-desktop h1:first-child, .md-desktop h2:first-child, .md-desktop h3:first-child { margin-top: 0; }
        .md-desktop p { margin: 6px 0; }
        .md-desktop ul, .md-desktop ol { margin: 6px 0; padding-left: 22px; }
        .md-desktop li { margin: 3px 0; }
        .md-desktop code { background: rgba(0,0,0,0.08); padding: 2px 6px; border-radius: 4px; font-size: 13px; font-family: 'JetBrains Mono', 'Consolas', monospace; }
        .md-desktop pre { background: #0f172a; color: #e2e8f0; padding: 12px; border-radius: 8px; margin: 8px 0; overflow-x: auto; }
        .md-desktop pre code { background: transparent; color: #e2e8f0; padding: 0; font-size: 12px; line-height: 1.6; }
        .md-desktop strong { font-weight: 700; }
        .md-desktop hr { border: none; border-top: 1px solid var(--border); margin: 12px 0; }
      `}</style>
    </div>
  );
}
