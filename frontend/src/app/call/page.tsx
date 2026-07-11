"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import ReactMarkdown from "react-markdown";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery } from "@tanstack/react-query";
import { api, WS_URL } from "@/lib/api";
import {
  Phone, PhoneOff, Mic, MicOff, Loader2, AlertTriangle,
  X, Zap, Copy, Check, BookOpen,
  Volume2, RefreshCw,
  Sparkles, Trophy, Target,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";


interface Project { id: string; title: string; client_name: string; }
interface Phrase { id: string; label: string; content_en: string; content_id: string; }
interface Suggestion { indonesian: string; english: string; tone_indicator: string; }
interface Warning { type: string; message: string; strategy: string; }
interface NeedsInput { question: string; topic?: string; }

const TONE_CONFIG: Record<string, { label: string; color: string; bg: string; emoji: string }> = {
  positive: { label: "Positive", color: "#22c55e", bg: "#dcfce7", emoji: "😊" },
  neutral: { label: "Neutral", color: "#6366f1", bg: "#eef2ff", emoji: "😐" },
  skeptical: { label: "Skeptical", color: "#f59e0b", bg: "#fef3c7", emoji: "🤔" },
  frustrated: { label: "Frustrated", color: "#ef4444", bg: "#fee2e2", emoji: "😤" },
};

const WARNING_CONFIG: Record<string, { label: string; color: string; bg: string; border: string }> = {
  scope_creep: { label: "⚠️ Scope Creep", color: "#f59e0b", bg: "#fffbeb", border: "#fde68a" },
  red_flag: { label: "🚨 Red Flag", color: "#ef4444", bg: "#fff5f5", border: "#fca5a5" },
  rate_negotiation: { label: "💬 Rate Negotiation", color: "#8b5cf6", bg: "#faf5ff", border: "#c4b5fd" },
  objection: { label: "🛡️ Objection", color: "#f97316", bg: "#fff7ed", border: "#fed7aa" },
  behavior: { label: "👁️ Behavior Alert", color: "#6366f1", bg: "#eef2ff", border: "#a5b4fc" },
};

function CallPageInner() {
  const searchParams = useSearchParams();
  const preselectedProject = searchParams.get("project");

  const [selectedProject, setSelectedProject] = useState<string>(preselectedProject || "");
  const [callState, setCallState] = useState<"idle" | "briefing" | "active" | "ended">("idle");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<{ text: string; is_final: boolean }[]>([]);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [copilotMessages, setCopilotMessages] = useState<{ role: "user" | "ai"; text: string; isNotif?: boolean }[]>([]);
  const [copilotInput, setCopilotInput] = useState("");
  const [copilotLoading, setCopilotLoading] = useState(false);
  const copilotEndRef = useRef<HTMLDivElement>(null);
  const [activeWarning, setActiveWarning] = useState<Warning | null>(null);
  const [toneIndicator, setToneIndicator] = useState<string>("neutral");
  const [briefing, setBriefing] = useState<string>("");
  const [briefingCached, setBriefingCached] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [copiedSuggestion, setCopiedSuggestion] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [showPhrases, setShowPhrases] = useState(false);
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [isDemoCall, setIsDemoCall] = useState(false);
  const [callMode, setCallMode] = useState<"technical" | "casual">("technical");

  const wsRef = useRef<WebSocket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const reconnectTimeout = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttempts = useRef(0);

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const { data: phrases = [] } = useQuery<Phrase[]>({
    queryKey: ["phrases"],
    queryFn: () => api.get("/phrases").then((r) => r.data),
  });

  const { data: milestones = [] } = useQuery<{ id: string; title: string; status: string }[]>({
    queryKey: ["milestones", selectedProject],
    queryFn: () => selectedProject ? api.get(`/milestones/${selectedProject}`).then((r) => r.data) : Promise.resolve([]),
    enabled: !!selectedProject,
  });

  const selectedProjectData = projects.find((p) => p.id === selectedProject);

  // Auto-scroll transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  // Auto-scroll copilot
  useEffect(() => {
    copilotEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [copilotMessages]);

  // Get pre-call briefing
  const fetchBriefing = useCallback(async (refresh = false) => {
    if (!selectedProject) return;
    setLoadingBriefing(true);
    try {
      const res = await api.get(`/call/briefing/${selectedProject}`, { params: { refresh } });
      setBriefing(res.data.briefing);
      setBriefingCached(res.data.cached === true);
    } catch {
      setBriefing("Gagal memuat briefing. Pastikan backend berjalan.");
    } finally {
      setLoadingBriefing(false);
    }
  }, [selectedProject]);

  const sendCopilotMessage = async () => {
    if (!copilotInput.trim() || copilotLoading) return;
    const msg = copilotInput.trim();
    setCopilotInput("");
    setCopilotMessages((prev) => [...prev, { role: "user", text: msg }]);
    setCopilotLoading(true);
    try {
      const res = await api.post("/call/copilot", {
        message: msg,
        session_id: sessionId,
        project_id: selectedProject,
      });
      setCopilotMessages((prev) => [...prev, { role: "ai", text: res.data.reply }]);
    } catch {
      setCopilotMessages((prev) => [...prev, { role: "ai", text: "Gagal menghubungi AI. Coba lagi." }]);
    } finally {
      setCopilotLoading(false);
    }
  };

  const connectWebSocket = useCallback((sid: string) => {
    const token = process.env.NEXT_PUBLIC_AUTH_TOKEN || "proxie-secret-token-ganti-ini";
    const ws = new WebSocket(`${WS_URL}/call/ws/${sid}?token=${token}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsError(null);
      reconnectAttempts.current = 0;
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "transcript") {
          setTranscript((prev) => {
            const newT = [...prev];
            if (!data.is_final && newT.length > 0 && !newT[newT.length - 1].is_final) {
              newT[newT.length - 1] = { text: data.text, is_final: false };
            } else {
              newT.push({ text: data.text, is_final: data.is_final });
            }
            return newT.slice(-50);
          });
        } else if (data.type === "suggestion") {
          setSuggestion({ indonesian: data.indonesian, english: data.english, tone_indicator: data.tone_indicator });
          setIsProcessing(false);
          setToneIndicator(data.tone_indicator || "neutral");
          if (data.warning) setActiveWarning(data.warning);
          // Inject needs_input ke co-pilot sebagai notif AI
          if (data.needs_input) {
            const notif = data.needs_input;
            const notifText = `⚡ ${notif.question}`;
            setCopilotMessages((prev) => [...prev, { role: "ai", text: notifText, isNotif: true }]);
          }
        } else if (data.type === "processing") {
          // AI sedang proses — tampilkan loading state di suggestion panel
          setSuggestion(null);
          setIsProcessing(true);
        } else if (data.type === "error") {
          setWsError(data.message);
        }
      } catch { /* ignore */ }
    };

    ws.onclose = () => {
      if (callState === "active") {
        const delay = Math.min(1000 * 2 ** reconnectAttempts.current, 10000);
        reconnectAttempts.current++;
        setWsError("Koneksi terputus, mencoba reconnect...");
        reconnectTimeout.current = setTimeout(() => {
          // eslint-disable-next-line react-hooks/immutability
          if (sid) connectWebSocket(sid);
        }, delay);
      }
    };

    ws.onerror = () => setWsError("WebSocket error. Cek koneksi backend.");
  }, [callState]);

  useEffect(() => {
    if (selectedProject && callState === "idle") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCallState("briefing");
      fetchBriefing();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProject]);

  const startCall = async () => {
    if (!selectedProject) return;
    try {
      const res = await api.post(`/call/start/${selectedProject}`, { is_demo_call: isDemoCall, call_mode: callMode });
      const sid = res.data.id;
      setSessionId(sid);
      setCallState("active");
      setTranscript([]);
      setSuggestion(null);
      setActiveWarning(null);

      // Audio capture
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: false,
          audio: { echoCancellation: false, noiseSuppression: false },
        });
        streamRef.current = stream;
        const mr = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus" });
        mediaRecorderRef.current = mr;

        connectWebSocket(sid);

        mr.ondataavailable = (e) => {
          if (e.data.size > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(e.data);
          }
        };
        mr.start(100);
      } catch {
        setWsError("Gagal akses audio. Pastikan izin screen/audio diberikan.");
        connectWebSocket(sid);
      }
    } catch {
      setWsError("Gagal memulai call session. Cek backend.");
    }
  };

  const endCall = async () => {
    mediaRecorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    wsRef.current?.close();
    if (reconnectTimeout.current) clearTimeout(reconnectTimeout.current);

    if (sessionId) {
      try { await api.post(`/call/end/${sessionId}`); } catch { /* ignore */ }
    }
    setCallState("ended");
  };

  const copyEnglish = () => {
    if (!suggestion) return;
    navigator.clipboard.writeText(suggestion.english);
    setCopiedSuggestion(true);
    setTimeout(() => setCopiedSuggestion(false), 2000);
  };

  const applyPhrase = (phrase: Phrase) => {
    setSuggestion({ indonesian: phrase.content_id, english: phrase.content_en, tone_indicator: toneIndicator });
    setShowPhrases(false);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      mediaRecorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      wsRef.current?.close();
      if (reconnectTimeout.current) clearTimeout(reconnectTimeout.current);
    };
  }, []);

  const tone = TONE_CONFIG[toneIndicator] || TONE_CONFIG.neutral;

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Call Session" subtitle="Realtime AI assistance saat call dengan client" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>

          {/* Project selector + status bar */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="card"
            style={{ padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              {/* Project select */}
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Project</span>
                <select
                  value={selectedProject}
                  onChange={(e) => {
                    setSelectedProject(e.target.value);
                    setCallState("idle");
                    setSuggestion(null);
                    setTranscript([]);
                    setBriefing("");
                    setActiveWarning(null);
                  }}
                  disabled={callState === "active"}
                  style={{
                    border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px",
                    fontSize: 13, fontWeight: 600, color: "var(--text-primary)",
                    background: "white", outline: "none", cursor: "pointer",
                    minWidth: 200,
                  }}
                >
                  <option value="">Pilih project...</option>
                  {projects.map((p: Project) => (
                    <option key={p.id} value={p.id}>{p.title} — {p.client_name}</option>
                  ))}
                </select>
              </div>

              {/* Tone indicator */}
              {callState === "active" && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    background: tone.bg, borderRadius: 99, padding: "5px 14px",
                    border: `1px solid ${tone.color}30`,
                  }}
                >
                  <span style={{ fontSize: 14 }}>{tone.emoji}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: tone.color }}>
                    Client Tone: {tone.label}
                  </span>
                </motion.div>
              )}
              {callState === "active" && (
                <div style={{
                  fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 99,
                  background: callMode === "casual" ? "#dcfce7" : "#eef2ff",
                  color: callMode === "casual" ? "#16a34a" : "var(--indigo)",
                }}>
                  {callMode === "casual" ? "💬 Casual Mode" : "⚡ Technical Mode"}
                </div>
              )}
            </div>

            {/* Call controls */}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {callState === "active" && (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#ef4444", fontWeight: 700 }}>
                    <motion.div
                      animate={{ scale: [1, 1.3, 1] }}
                      transition={{ repeat: Infinity, duration: 1.5 }}
                      style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444" }}
                    />
                    LIVE
                  </div>
                  <motion.button
                    onClick={() => setIsMuted(!isMuted)}
                    whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                    style={{
                      width: 36, height: 36, borderRadius: 10, border: "1px solid var(--border)",
                      background: isMuted ? "#fee2e2" : "white", cursor: "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}
                  >
                    {isMuted ? <MicOff size={15} color="#ef4444" /> : <Mic size={15} color="var(--text-secondary)" />}
                  </motion.button>
                  <motion.button
                    onClick={endCall}
                    whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                    style={{
                      display: "flex", alignItems: "center", gap: 6,
                      padding: "8px 18px", borderRadius: 10, border: "none",
                      background: "linear-gradient(135deg, #ef4444, #dc2626)",
                      color: "white", cursor: "pointer", fontSize: 13, fontWeight: 700,
                      boxShadow: "0 4px 12px rgba(239,68,68,0.35)",
                    }}
                  >
                    <PhoneOff size={14} /> End Call
                  </motion.button>
                </>
              )}

              {(callState === "idle" || callState === "briefing") && (
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  {/* Demo Call Toggle */}
                  {selectedProject && (
                    <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                      <div
                        onClick={() => setIsDemoCall(!isDemoCall)}
                        style={{
                          width: 36, height: 20, borderRadius: 99,
                          background: isDemoCall ? "var(--indigo)" : "#e2e8f0",
                          position: "relative", cursor: "pointer", transition: "background 0.2s", flexShrink: 0,
                        }}
                      >
                        <div style={{
                          position: "absolute", top: 2, left: isDemoCall ? 18 : 2,
                          width: 16, height: 16, borderRadius: "50%", background: "white",
                          transition: "left 0.2s", boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                        }} />
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 600, color: isDemoCall ? "var(--indigo)" : "var(--text-muted)" }}>
                        <Sparkles size={11} style={{ display: "inline", marginRight: 4, verticalAlign: "middle" }} />
                        Demo Call
                      </span>
                    </label>
                  )}

                  {/* Casual Mode Toggle */}
                  {selectedProject && (
                    <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                      <div
                        onClick={() => setCallMode(callMode === "casual" ? "technical" : "casual")}
                        style={{
                          width: 36, height: 20, borderRadius: 99,
                          background: callMode === "casual" ? "#22c55e" : "#e2e8f0",
                          position: "relative", cursor: "pointer", transition: "background 0.2s", flexShrink: 0,
                        }}
                      >
                        <div style={{
                          position: "absolute", top: 2, left: callMode === "casual" ? 18 : 2,
                          width: 16, height: 16, borderRadius: "50%", background: "white",
                          transition: "left 0.2s", boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                        }} />
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 600, color: callMode === "casual" ? "#16a34a" : "var(--text-muted)" }}>
                        💬 Casual
                      </span>
                    </label>
                  )}
                  <motion.button
                    onClick={startCall}
                    disabled={!selectedProject || loadingBriefing}
                    whileHover={{ scale: selectedProject ? 1.03 : 1 }}
                    whileTap={{ scale: selectedProject ? 0.97 : 1 }}
                    style={{
                      display: "flex", alignItems: "center", gap: 8,
                      padding: "9px 22px", borderRadius: 10, border: "none",
                      background: selectedProject ? "linear-gradient(135deg, #6366f1, #4f46e5)" : "#e2e8f0",
                      color: selectedProject ? "white" : "#94a3b8",
                      cursor: selectedProject ? "pointer" : "default",
                      fontSize: 13, fontWeight: 700,
                      boxShadow: selectedProject ? "0 4px 14px rgba(99,102,241,0.35)" : "none",
                      transition: "all 0.2s",
                    }}
                  >
                    <Phone size={14} /> {isDemoCall ? "Start Demo Call" : "Start Call Session"}
                  </motion.button>
                </div>
              )}

              {callState === "ended" && (
                <motion.button
                  onClick={() => { setCallState("briefing"); fetchBriefing(); }}
                  whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  className="btn-primary"
                >
                  <RefreshCw size={14} /> New Session
                </motion.button>
              )}
            </div>
          </motion.div>

          {/* Error banner */}
          <AnimatePresence>
            {wsError && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                style={{
                  background: "#fff5f5", border: "1px solid #fca5a5", borderRadius: 10,
                  padding: "10px 16px", display: "flex", alignItems: "center", gap: 8,
                }}
              >
                <AlertTriangle size={14} color="#ef4444" />
                <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>{wsError}</span>
                <button onClick={() => setWsError(null)} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2 }}>
                  <X size={13} color="#dc2626" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Warning panel */}
          <AnimatePresence>
            {activeWarning && (
              <motion.div
                initial={{ opacity: 0, y: -12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.97 }}
                style={{
                  background: WARNING_CONFIG[activeWarning.type]?.bg || "#f8fafc",
                  border: `1px solid ${WARNING_CONFIG[activeWarning.type]?.border || "#e2e8f0"}`,
                  borderRadius: 14, padding: "16px 20px",
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 10 }}>
                  <span style={{
                    fontSize: 12, fontWeight: 800,
                    color: WARNING_CONFIG[activeWarning.type]?.color || "#64748b",
                  }}>
                    {WARNING_CONFIG[activeWarning.type]?.label || activeWarning.type}
                  </span>
                  <button
                    onClick={() => setActiveWarning(null)}
                    style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2 }}
                  >
                    <X size={14} color="var(--text-muted)" />
                  </button>
                </div>
                <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 8 }}>{activeWarning.message}</p>
                <div style={{ background: "rgba(255,255,255,0.7)", borderRadius: 8, padding: "8px 12px" }}>
                  <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Strategi</p>
                  <p style={{ fontSize: 12, color: "var(--text-primary)", lineHeight: 1.5 }}>{activeWarning.strategy}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main content area */}
          {callState === "briefing" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Confidence Booster */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  background: "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)",
                  borderRadius: 16, padding: "20px 24px",
                  display: "flex", alignItems: "center", gap: 20,
                }}
              >
                <div style={{ width: 48, height: 48, borderRadius: 14, background: "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <Trophy size={22} color="white" />
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 13, fontWeight: 800, color: "white", marginBottom: 6 }}>
                    Confidence Booster — {selectedProjectData?.title}
                  </p>
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 12, color: "rgba(255,255,255,0.85)", display: "flex", alignItems: "center", gap: 5 }}>
                      <Target size={11} />
                      {milestones.filter((m) => m.status === "completed").length}/{milestones.length} milestone selesai
                    </span>
                    {isDemoCall && (
                      <span style={{ fontSize: 12, color: "rgba(255,255,255,0.85)", display: "flex", alignItems: "center", gap: 5 }}>
                        <Sparkles size={11} />
                        Demo Plan aktif — AI akan guide demo flow
                      </span>
                    )}
                    <span style={{ fontSize: 12, color: "rgba(255,255,255,0.85)" }}>
                      Kamu expert di bidang ini — jawab dengan confident ✓
                    </span>
                  </div>
                </div>
              </motion.div>

              {/* Pre-Call Briefing */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="card"
                style={{ padding: 24 }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Zap size={15} color="var(--indigo)" />
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Pre-Call Briefing</p>
                        {briefingCached && !loadingBriefing && (
                          <span style={{ fontSize: 10, fontWeight: 700, background: "#f1f5f9", color: "var(--text-muted)", padding: "2px 8px", borderRadius: 99 }}>tersimpan</span>
                        )}
                      </div>
                      <p style={{ fontSize: 11, color: "var(--text-muted)" }}>Untuk {selectedProjectData?.title}</p>
                    </div>
                  </div>
                  {!loadingBriefing && briefing && (
                    <motion.button
                      onClick={() => fetchBriefing(true)}
                      whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                      style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)" }}
                    >
                      <RefreshCw size={11} /> Perbarui
                    </motion.button>
                  )}
                </div>
                {loadingBriefing ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "24px 0", color: "var(--text-muted)" }}>
                    <Loader2 size={18} style={{ animation: "spin 1s linear infinite" }} />
                    <span style={{ fontSize: 13 }}>{briefingCached ? "Memperbarui briefing dengan data terbaru..." : "AI sedang menyiapkan briefing..."}</span>
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.8 }} className="markdown-briefing">
                    <ReactMarkdown>{briefing || "Klik Start Call Session untuk mulai."}</ReactMarkdown>
                  </div>
                )}
              </motion.div>
            </div>
          )}

          {callState === "active" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, flex: 1 }}>
              {/* Left: Transcript */}
              <motion.div
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                className="card"
                style={{ display: "flex", flexDirection: "column", overflow: "hidden", minHeight: 400 }}
              >
                <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444", animation: "pulse 1.5s infinite" }} />
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Transkrip Realtime</span>
                  </div>
                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{transcript.filter(t => t.is_final).length} utterances</span>
                </div>
                <div style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                  {transcript.length === 0 ? (
                    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", opacity: 0.5 }}>
                      <Volume2 size={28} color="var(--text-muted)" style={{ marginBottom: 10 }} />
                      <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Menunggu audio dari client...</p>
                      <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Pastikan audio system berhasil di-share</p>
                    </div>
                  ) : (
                    transcript.map((t, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        style={{
                          padding: "8px 12px", borderRadius: 8,
                          background: t.is_final ? "#f8fafc" : "#fff7ed",
                          border: `1px solid ${t.is_final ? "#f1f5f9" : "#fed7aa"}`,
                          fontSize: 13, color: "var(--text-primary)", lineHeight: 1.5,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: t.is_final ? "var(--text-muted)" : "#f97316", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                            {t.is_final ? "Client" : "..."}
                          </span>
                        </div>
                        {t.text}
                      </motion.div>
                    ))
                  )}
                  <div ref={transcriptEndRef} />
                </div>
              </motion.div>

              {/* Right: Suggestion + Co-pilot */}
              <motion.div
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                style={{ display: "flex", flexDirection: "column", gap: 12 }}
              >
                {/* Phrase bank button */}
                <div className="card" style={{ padding: "10px 16px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>Quick Phrases</span>
                    <motion.button
                      onClick={() => setShowPhrases(!showPhrases)}
                      whileHover={{ scale: 1.03 }}
                      style={{
                        display: "flex", alignItems: "center", gap: 6,
                        border: "1px solid var(--border)", borderRadius: 8, padding: "5px 10px",
                        background: "white", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)",
                      }}
                    >
                      <BookOpen size={12} />
                      {showPhrases ? "Tutup" : "Buka"} Phrase Bank
                    </motion.button>
                  </div>
                  <AnimatePresence>
                    {showPhrases && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        style={{ overflow: "hidden", marginTop: 10 }}
                      >
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {phrases.map((p: Phrase) => (
                            <motion.button
                              key={p.id}
                              onClick={() => applyPhrase(p)}
                              whileHover={{ scale: 1.03 }}
                              whileTap={{ scale: 0.97 }}
                              style={{
                                padding: "5px 12px", borderRadius: 99,
                                border: "1px solid var(--border)", background: "white",
                                cursor: "pointer", fontSize: 11, fontWeight: 600,
                                color: "var(--text-secondary)", transition: "all 0.15s",
                              }}
                            >
                              {p.label}
                            </motion.button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Suggestion panel */}
                <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
                  <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Zap size={14} color="var(--indigo)" />
                      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>AI Suggestion</span>
                    </div>
                    {suggestion && (
                      <motion.button
                        onClick={copyEnglish}
                        whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                        style={{
                          display: "flex", alignItems: "center", gap: 5,
                          border: "1px solid var(--border)", borderRadius: 8, padding: "5px 10px",
                          background: copiedSuggestion ? "#dcfce7" : "white",
                          cursor: "pointer", fontSize: 11, fontWeight: 600,
                          color: copiedSuggestion ? "#16a34a" : "var(--text-secondary)",
                          transition: "all 0.2s",
                        }}
                      >
                        {copiedSuggestion ? <Check size={12} /> : <Copy size={12} />}
                        {copiedSuggestion ? "Copied!" : "Copy EN"}
                      </motion.button>
                    )}
                  </div>

                  <div style={{ flex: 1, overflowY: "auto", padding: 18 }}>
                    {!suggestion && !isProcessing ? (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", textAlign: "center", opacity: 0.5 }}>
                        <Zap size={28} color="var(--text-muted)" style={{ marginBottom: 10 }} />
                        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Suggestion akan muncul setelah client bicara</p>
                      </div>
                    ) : isProcessing ? (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", textAlign: "center" }}>
                        <Loader2 size={24} color="var(--indigo)" style={{ animation: "spin 1s linear infinite", marginBottom: 12 }} />
                        <p style={{ fontSize: 13, color: "var(--indigo)", fontWeight: 600 }}>AI sedang menyiapkan jawaban...</p>
                        <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Mendeteksi jeda bicara client</p>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        {/* Indonesian — Primary */}
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                            <span style={{ fontSize: 10, fontWeight: 800, color: "var(--indigo)", textTransform: "uppercase", letterSpacing: "0.08em" }}>🇮🇩 Bahasa Indonesia</span>
                            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>— baca dulu sebelum jawab</span>
                          </div>
                          <div style={{
                            background: "linear-gradient(135deg, #eef2ff, #f0f4ff)",
                            border: "1px solid #c7d2fe", borderRadius: 12, padding: "14px 16px",
                          }}>
                            <p style={{ fontSize: 15, fontWeight: 600, color: "#1e1b4b", lineHeight: 1.7 }}>
                              {suggestion?.indonesian}
                            </p>
                          </div>
                        </div>

                        {/* English — Secondary */}
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                            <span style={{ fontSize: 10, fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.08em" }}>🇺🇸 English</span>
                            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>— ucapkan ke client</span>
                          </div>
                          <div style={{
                            background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 12, padding: "12px 16px",
                          }}>
                            <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                              {suggestion?.english}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Co-pilot Chat */}
                <div className="card" style={{ display: "flex", flexDirection: "column", overflow: "hidden", maxHeight: 280 }}>
                  <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#22c55e" }} />
                    <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>Co-pilot Chat</span>
                    <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: "auto" }}>Tanya AI atau kasih instruksi</span>
                  </div>

                  {/* Messages */}
                  <div style={{ flex: 1, overflowY: "auto", padding: "10px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
                    {copilotMessages.length === 0 ? (
                      <p style={{ fontSize: 12, color: "var(--text-muted)", textAlign: "center", padding: "12px 0", opacity: 0.7 }}>
                        Ketik instruksi atau pertanyaan ke AI...
                      </p>
                    ) : (
                      copilotMessages.map((msg, i) => (
                        <div
                          key={i}
                          style={{
                            display: "flex",
                            justifyContent: msg.role === "user" ? "flex-end" : "flex-start",
                          }}
                        >
                          <div
                            style={{
                              maxWidth: "85%",
                              padding: msg.isNotif ? "8px 12px" : "8px 12px",
                              borderRadius: msg.role === "user" ? "12px 12px 4px 12px" : "12px 12px 12px 4px",
                              background: msg.isNotif
                                ? "#fef3c7"
                                : msg.role === "user" ? "var(--indigo)" : "#f1f5f9",
                              color: msg.isNotif ? "#92400e" : msg.role === "user" ? "white" : "var(--text-primary)",
                              fontSize: 12,
                              lineHeight: 1.5,
                              border: msg.isNotif ? "1px solid #fde68a" : "none",
                            }}
                          >
                            {msg.text}
                          </div>
                        </div>
                      ))
                    )}
                    {copilotLoading && (
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <Loader2 size={12} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
                        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>AI sedang berpikir...</span>
                      </div>
                    )}
                    <div ref={copilotEndRef} />
                  </div>

                  {/* Input */}
                  <div style={{ padding: "8px 12px", borderTop: "1px solid var(--border)", display: "flex", gap: 8, flexShrink: 0 }}>
                    <input
                      value={copilotInput}
                      onChange={(e) => setCopilotInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendCopilotMessage()}
                      placeholder='Contoh: "bilang bisa selesai 3 hari"'
                      style={{
                        flex: 1, border: "1px solid var(--border)", borderRadius: 8,
                        padding: "6px 10px", fontSize: 12, outline: "none",
                        background: "#f8fafc", color: "var(--text-primary)",
                      }}
                      onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")}
                      onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
                    />
                    <motion.button
                      onClick={sendCopilotMessage}
                      disabled={!copilotInput.trim() || copilotLoading}
                      whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                      style={{
                        width: 32, height: 32, borderRadius: 8, border: "none",
                        background: copilotInput.trim() ? "var(--indigo)" : "#e2e8f0",
                        cursor: copilotInput.trim() ? "pointer" : "default",
                        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                      }}
                    >
                      <Zap size={13} color={copilotInput.trim() ? "white" : "#94a3b8"} />
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}

          {callState === "idle" && !selectedProject && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="card"
              style={{ padding: "60px 24px", textAlign: "center" }}
            >
              <div style={{ width: 64, height: 64, borderRadius: 20, background: "linear-gradient(135deg, #eef2ff, #f0f4ff)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px", border: "1px solid #c7d2fe" }}>
                <Phone size={28} color="var(--indigo)" />
              </div>
              <p style={{ fontSize: 17, fontWeight: 800, color: "var(--text-primary)", marginBottom: 6 }}>
                Siap untuk Call?
              </p>
              <p style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.6, maxWidth: 400, margin: "0 auto 20px" }}>
                Pilih project dari dropdown di atas, baca pre-call briefing yang disiapkan AI, lalu klik Start Call Session.
              </p>
              {projects.length === 0 && (
                <Link href="/projects">
                  <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className="btn-primary">
                    Buat Project Dulu
                  </motion.button>
                </Link>
              )}
            </motion.div>
          )}

          {callState === "ended" && (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="card"
              style={{ padding: 32, textAlign: "center" }}
            >
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "#dcfce7", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                <PhoneOff size={24} color="#16a34a" />
              </div>
              <p style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)", marginBottom: 6 }}>Call Selesai</p>
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                AI sedang memproses transkrip — summary dan memory akan tersimpan otomatis.
              </p>
              <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 20 }}>
                <Link href="/debrief">
                  <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} style={{ padding: "8px 18px", borderRadius: 10, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)" }}>
                    Lihat Debrief
                  </motion.button>
                </Link>
                <motion.button
                  onClick={() => { setCallState("briefing"); fetchBriefing(); setTranscript([]); setSuggestion(null); }}
                  whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  className="btn-primary"
                >
                  <RefreshCw size={13} /> Call Lagi
                </motion.button>
              </div>
            </motion.div>
          )}
        </div>
      </main>
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
      `}</style>
    </div>
  );
}

export default function CallPage() {
  return (
    <Suspense fallback={null}>
      <CallPageInner />
    </Suspense>
  );
}
