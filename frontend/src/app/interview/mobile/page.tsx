"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSearchParams } from "next/navigation";
import { Loader2, Zap } from "lucide-react";
import ReactMarkdown from "react-markdown";

interface Suggestion {
  id: string;
  question: string;
  answer_en: string;
  answer_id: string;
}

interface InterviewSession {
  id: string;
  platform: string;
  job_description: string;
  interview_mode: string;
  status: string;
  description_summary?: string;
}

function MobileInterviewInner() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [isWaiting, setIsWaiting] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [question, setQuestion] = useState("");
  const [debugInfo, setDebugInfo] = useState<string>("");
  const [showSummary, setShowSummary] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  // Streaming state
  const [accumulatedEN, setAccumulatedEN] = useState("");
  const [accumulatedID, setAccumulatedID] = useState("");
  const [streamingId, setStreamingId] = useState<string | null>(null);

  // Fetch session data on mount
  useEffect(() => {
    if (!sessionId) return;
    
    const fetchSession = async () => {
      try {
        const token = process.env.NEXT_PUBLIC_AUTH_TOKEN || "proxie-secret-token-ganti-ini";
        const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
        const url = `http://${host}:8000/interview/${sessionId}`;
        
        const res = await fetch(url, {
          headers: { "Authorization": `Bearer ${token}` },
        });
        
        if (res.ok) {
          const data = await res.json();
          setSession(data);
        }
      } catch (err) {
        console.error("[Mobile] Failed to fetch session:", err);
      }
    };
    
    fetchSession();
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    const token = process.env.NEXT_PUBLIC_AUTH_TOKEN || "proxie-secret-token-ganti-ini";
    // Pakai hostname dari URL browser HP (IP laptop yang di-scan via QR)
    // Backend selalu di port 8000
    const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
    const wsUrl = `ws://${host}:8000`;
    const fullUrl = `${wsUrl}/interview/ws/${sessionId}?token=${token}&type=mobile`;
    setDebugInfo(`WS: ${wsUrl} · connecting...`);
    console.log("[Mobile] Connecting WebSocket to", fullUrl);
    const ws = new WebSocket(fullUrl);
    wsRef.current = ws;

    ws.onopen = () => { setConnected(true); setDebugInfo(`WS: ${wsUrl} · OPEN`); };
    ws.onerror = () => setDebugInfo(`WS: ${wsUrl} · ERROR`);
    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === "suggestion") {
          // OLD FORMAT: terima jawaban utuh sekaligus (fallback)
          setSuggestion({ id: data.id, question: data.question, answer_en: data.answer_en, answer_id: data.answer_id });
          setQuestion(data.question || "");
          setIsWaiting(false);
          setIsProcessing(false);
          setAccumulatedEN("");
          setAccumulatedID("");
          setStreamingId(null);
          
          // AUTO CODE MODE: Send auto-type command to Electron
          if ((window as any).__autoCodeMode) {
            (window as any).__autoCodeMode = false;
            
            // Send command to Electron via WebSocket
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({
                type: 'auto_type',
                text: data.answer_en,
                options: {
                  typo_level: 'rare',
                  autoFocus: false,
                },
              }));
              console.log('[Mobile] Sent auto-type command to Electron');
              alert("⚡ Auto-type command sent to Electron!\n\nElectron akan auto-type ke code editor.");
            }
          }
        } else if (data.type === "suggestion_chunk") {
          // STREAMING: terima chunk per chunk
          if (!streamingId || streamingId !== data.id) {
            // New streaming session
            setStreamingId(data.id);
            setAccumulatedEN("");
            setAccumulatedID("");
            setQuestion(data.question || "");
          }
          
          if (data.lang === "EN") {
            setAccumulatedEN(prev => prev + data.chunk);
          } else if (data.lang === "ID") {
            setAccumulatedID(prev => prev + data.chunk);
          }
          
          // Update suggestion dengan accumulated text
          setSuggestion({
            id: data.id,
            question: data.question || question,
            answer_en: data.lang === "EN" ? accumulatedEN + data.chunk : accumulatedEN,
            answer_id: data.lang === "ID" ? accumulatedID + data.chunk : accumulatedID,
          });
          
          setIsWaiting(false);
          setIsProcessing(false);
        } else if (data.type === "suggestion_complete") {
          // Streaming selesai — set final state
          setSuggestion({
            id: data.id,
            question: data.question || "",
            answer_en: data.answer_en || "",
            answer_id: data.answer_id || "",
          });
          setQuestion(data.question || "");
          setIsWaiting(false);
          setIsProcessing(false);
          setAccumulatedEN("");
          setAccumulatedID("");
          setStreamingId(null);
          
          // AUTO CODE MODE: Send auto-type command to Electron
          if ((window as any).__autoCodeMode) {
            (window as any).__autoCodeMode = false;
            
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({
                type: 'auto_type',
                text: data.answer_en,
                options: {
                  typo_level: 'rare',
                  autoFocus: false,
                },
              }));
              console.log('[Mobile] Sent auto-type command to Electron');
              alert("⚡ Auto-type command sent to Electron!\n\nElectron akan auto-type ke code editor.");
            }
          }
        } else if (data.type === "processing") {
          setIsProcessing(true);
          setSuggestion(null);
          setAccumulatedEN("");
          setAccumulatedID("");
          setStreamingId(null);
        } else if (data.type === "transcript") {
          // HANYA update pertanyaan yang sedang berjalan — JANGAN set processing
          // Processing hanya trigger dari klik manual (Test Code button) atau dari message "processing"
          setQuestion(data.text || "");
        }
      } catch { /* ignore */ }
    };
    ws.onclose = (ev) => { setConnected(false); setDebugInfo(`WS closed · code=${ev.code} reason=${ev.reason || "-"}`); };

    return () => ws.close();
  }, [sessionId]);

  const handleDone = () => {
    setIsWaiting(true);
    setSuggestion(null);
    setQuestion("");
    setAccumulatedEN("");
    setAccumulatedID("");
    setStreamingId(null);
  };

  if (!sessionId) {
    return (
      <div style={{ minHeight: "100vh", background: "#0f172a", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ color: "#94a3b8", fontSize: 14 }}>No session ID provided</p>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0f172a", display: "flex", flexDirection: "column", padding: "16px" }}>
      {/* Status bar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: connected ? "#22c55e" : "#ef4444" }} />
          <span style={{ fontSize: 12, color: "#94a3b8", fontWeight: 600 }}>
            {connected ? "Connected" : "Disconnected"}
          </span>
          {debugInfo && <span style={{ fontSize: 9, color: "#475569", marginLeft: 4 }}>· {debugInfo}</span>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Zap size={13} color="#6366f1" />
          <span style={{ fontSize: 12, color: "#6366f1", fontWeight: 700 }}>Proxie Interview</span>
        </div>
      </div>

      {/* AI Summary Section — collapsible */}
      {session?.description_summary && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ marginBottom: 12, flexShrink: 0 }}
        >
          <button
            onClick={() => setShowSummary(!showSummary)}
            style={{ width: "100%", background: "linear-gradient(135deg, #1e1b4b, #312e81)", border: "1px solid #4338ca", borderRadius: 12, padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 16 }}>🧠</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#a5b4fc" }}>AI Summary — Context</span>
            </div>
            <motion.div
              animate={{ rotate: showSummary ? 180 : 0 }}
              transition={{ duration: 0.2 }}
              style={{ fontSize: 18, color: "#a5b4fc" }}
            >
              ▼
            </motion.div>
          </button>
          
          <AnimatePresence>
            {showSummary && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                style={{ overflow: "hidden" }}
              >
                <div style={{ background: "#1e1b4b", border: "1px solid #4338ca", borderTop: "none", borderRadius: "0 0 12px 12px", padding: "12px 14px" }}>
                  <p style={{ fontSize: 11, color: "#c7d2fe", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                    {session.description_summary}
                  </p>
                  <p style={{ fontSize: 9, color: "#818cf8", opacity: 0.7, marginTop: 8, fontStyle: "italic" }}>
                    💡 AI menggunakan summary ini untuk context jawaban
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Coding Test Buttons */}
      {connected && (
        <div style={{ marginBottom: 12, display: "flex", flexDirection: "column", gap: 8, flexShrink: 0 }}>
          {/* Test Code button — Manual typing */}
          <button
            onClick={async () => {
              const token = process.env.NEXT_PUBLIC_AUTH_TOKEN || "proxie-secret-token-ganti-ini";
              const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
              const url = `http://${host}:8000/interview/trigger-screenshot/${sessionId}`;
              console.log("[Mobile] Test Code clicked → triggering:", url);
              setDebugInfo("[CLICKED] Sending trigger...");
              setSuggestion(null);
              setQuestion("");
              setIsProcessing(true);

              try {
                const res = await fetch(url, {
                  method: "POST",
                  headers: { "Authorization": `Bearer ${token}` },
                });
                if (!res.ok) {
                  const errText = await res.text();
                  throw new Error(`HTTP ${res.status}: ${errText}`);
                }
                await res.json();
                setDebugInfo("SENT · waiting laptop capture...");
                // Timeout 30s
                setTimeout(() => {
                  setIsProcessing((cur) => {
                    if (cur) {
                      setDebugInfo("TIMEOUT — pastikan laptop LIVE + share layar");
                      alert("30 detik tidak ada balasan dari laptop.\n\nPastikan:\n1. Laptop di halaman /interview\n2. Session LIVE (Mulai + share layar)\n3. Backend jalan");
                      return false;
                    }
                    return cur;
                  });
                }, 30000);
              } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                console.error("[Mobile] Trigger failed:", err);
                setDebugInfo(`ERROR: ${msg}`);
                setIsProcessing(false);
                alert(`Gagal trigger: ${msg}`);
              }
            }}
            disabled={isProcessing}
            style={{
              padding: "12px 14px",
              borderRadius: 10,
              border: "none",
              background: isProcessing ? "#374151" : "linear-gradient(135deg, #6366f1, #4f46e5)",
              color: "white",
              cursor: isProcessing ? "wait" : "pointer",
              fontSize: 13,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              width: "100%",
              boxShadow: isProcessing ? "none" : "0 3px 10px rgba(99,102,241,0.3)",
            }}
          >
            {isProcessing ? "⏳ Menunggu..." : "✍️ Test Code — Manual Typing"}
          </button>

          {/* Auto Code button — Electron auto-type */}
          <button
            onClick={async () => {
              const token = process.env.NEXT_PUBLIC_AUTH_TOKEN || "proxie-secret-token-ganti-ini";
              const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
              const url = `http://${host}:8000/interview/trigger-screenshot/${sessionId}`;
              console.log("[Mobile] Auto Code clicked → triggering:", url);
              setDebugInfo("[CLICKED] Auto Code mode...");
              setSuggestion(null);
              setQuestion("");
              setIsProcessing(true);

              try {
                // Step 1: Trigger screenshot
                const res = await fetch(url, {
                  method: "POST",
                  headers: { "Authorization": `Bearer ${token}` },
                });
                if (!res.ok) {
                  const errText = await res.text();
                  throw new Error(`HTTP ${res.status}: ${errText}`);
                }
                await res.json();
                setDebugInfo("SENT · waiting for solution...");
                
                // Step 2: Wait for suggestion via WebSocket
                // When suggestion arrives, send command to Electron via WebSocket
                // (Electron will receive via "auto_type" message type)
                // This is handled in onmessage handler below
                
                // Set flag untuk trigger auto-type setelah suggestion complete
                (window as any).__autoCodeMode = true;
                
              } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                console.error("[Mobile] Auto Code trigger failed:", err);
                setDebugInfo(`ERROR: ${msg}`);
                setIsProcessing(false);
                alert(`Gagal trigger: ${msg}`);
              }
            }}
            disabled={isProcessing}
            style={{
              padding: "12px 14px",
              borderRadius: 10,
              border: "none",
              background: isProcessing ? "#374151" : "linear-gradient(135deg, #22c55e, #16a34a)",
              color: "white",
              cursor: isProcessing ? "wait" : "pointer",
              fontSize: 13,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              width: "100%",
              boxShadow: isProcessing ? "none" : "0 3px 10px rgba(34,197,94,0.3)",
            }}
          >
            {isProcessing ? "⏳ Menunggu..." : "⚡ Auto Code — Electron Types"}
          </button>
          
          <p style={{ fontSize: 10, color: "#64748b", textAlign: "center" }}>
            Laptop wajib LIVE + share layar dulu, baru bisa capture
          </p>
        </div>
      )}

      {/* Question (jika ada) */}
      {question && (
        <div style={{ background: "#1e293b", borderRadius: 12, padding: "12px 16px", marginBottom: 12, border: "1px solid #334155", flexShrink: 0 }}>
          <p style={{ fontSize: 11, color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Pertanyaan</p>
          <p style={{ fontSize: 13, color: "#e2e8f0", lineHeight: 1.5 }}>{question}</p>
        </div>
      )}

      {/* Main content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <AnimatePresence mode="wait">
          {isProcessing ? (
            <motion.div key="processing" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 20, background: "linear-gradient(135deg, rgba(99,102,241,0.15), rgba(139,92,246,0.1))", borderRadius: 20, padding: 40, border: "2px solid rgba(99,102,241,0.4)" }}>
              <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }}>
                <Loader2 size={56} color="#818cf8" />
              </motion.div>
              <p style={{ color: "#c7d2fe", fontSize: 16, fontWeight: 800, textAlign: "center" }}>AI SEDANG PROSES...</p>
              <p style={{ color: "#8b8fa8", fontSize: 12, textAlign: "center", lineHeight: 1.5 }}>{debugInfo || "Laptop capturing layar → Claude vision analyze → jawaban akan muncul di sini"}</p>
              <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.5 }} style={{ display: "flex", gap: 4 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#818cf8" }} />
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#818cf8" }} />
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#818cf8" }} />
              </motion.div>
            </motion.div>
          ) : suggestion ? (
            <motion.div key="suggestion" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
              style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
              {/* ID — Primary (Indonesian, kamu baca ini) */}
              <div style={{ background: "linear-gradient(135deg, #1e1b4b, #312e81)", borderRadius: 16, padding: "20px 18px", border: "1px solid #4338ca" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
                  <span style={{ fontSize: 18 }}>🇮🇩</span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: "#a5b4fc", textTransform: "uppercase", letterSpacing: "0.08em" }}>Bahasa Indonesia — baca & pahami</span>
                </div>
                <div className="md-content" style={{ fontSize: 14, color: "#e0e7ff", lineHeight: 1.7 }}>
                  <ReactMarkdown>{suggestion.answer_id}</ReactMarkdown>
                </div>
              </div>

              {/* EN — Secondary (English, ucapkan ke interviewer) */}
              <div style={{ background: "#1e293b", borderRadius: 16, padding: "16px 18px", border: "1px solid #334155" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
                  <span style={{ fontSize: 16 }}>🇺🇸</span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.08em" }}>English — ucapkan ke interviewer</span>
                </div>
                <div className="md-content" style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.7 }}>
                  <ReactMarkdown>{suggestion.answer_en}</ReactMarkdown>
                </div>
              </div>

              {/* Done button */}
              <motion.button onClick={handleDone} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
                style={{ padding: "14px", borderRadius: 14, border: "none", background: "linear-gradient(135deg, #6366f1, #4f46e5)", color: "white", cursor: "pointer", fontSize: 15, fontWeight: 700, marginTop: "auto" }}>
                ✓ Selesai Jawab — Siap Berikutnya
              </motion.button>
            </motion.div>
          ) : (
            <motion.div key="waiting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
              <motion.div animate={{ scale: [1, 1.1, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 2 }}>
                <Zap size={48} color="#334155" />
              </motion.div>
              <p style={{ color: "#475569", fontSize: 14, fontWeight: 600, textAlign: "center" }}>
                Menunggu pertanyaan interviewer...
              </p>
              <p style={{ color: "#334155", fontSize: 12, textAlign: "center" }}>
                Suggestion akan muncul otomatis setelah AI selesai memproses
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .md-content h1, .md-content h2, .md-content h3 {
          font-size: 12px; font-weight: 800; margin-top: 16px; margin-bottom: 6px;
          color: #fbbf24; text-transform: uppercase; letter-spacing: 0.06em;
        }
        .md-content h1:first-child, .md-content h2:first-child, .md-content h3:first-child { margin-top: 0; }
        .md-content p { margin: 6px 0; }
        .md-content ul, .md-content ol { margin: 6px 0; padding-left: 20px; }
        .md-content li { margin: 3px 0; }
        .md-content code { background: rgba(0,0,0,0.35); padding: 2px 6px; border-radius: 4px; font-size: 12px; font-family: 'JetBrains Mono', 'Consolas', monospace; }
        .md-content pre { background: rgba(0,0,0,0.4); padding: 12px; border-radius: 8px; margin: 8px 0; overflow-x: auto; }
        .md-content pre code { background: transparent; padding: 0; font-size: 11px; line-height: 1.5; }
        .md-content strong { color: #fef3c7; font-weight: 700; }
        .md-content hr { border: none; border-top: 1px solid rgba(255,255,255,0.1); margin: 12px 0; }
      `}</style>
    </div>
  );
}

export default function MobileInterviewPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", background: "#0f172a", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Loader2 size={24} color="#6366f1" style={{ animation: "spin 1s linear infinite" }} />
        <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    }>
      <MobileInterviewInner />
    </Suspense>
  );
}
