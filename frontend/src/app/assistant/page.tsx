"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery } from "@tanstack/react-query";
import { api, WS_URL } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/utils";
import {
  MessageSquare, Send, Loader2, AlertTriangle, X,
  User, Bot, Copy, Check, RefreshCw, ChevronDown,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";

interface Project { id: string; title: string; client_name: string; }
interface ChatMessage { id: string; role: string; content: string; created_at: string; }

function TypingDots() {
  return (
    <div style={{ display: "flex", gap: 4, padding: "10px 14px", alignItems: "center" }}>
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 0.6, delay: i * 0.15, repeat: Infinity }}
          style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--indigo)" }}
        />
      ))}
    </div>
  );
}

function ChatBubble({ msg, isStreaming }: { msg: { role: string; content: string; created_at?: string }; isStreaming?: boolean }) {
  const isUser = msg.role === "user";
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(msg.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        display: "flex",
        flexDirection: isUser ? "row-reverse" : "row",
        alignItems: "flex-end",
        gap: 10,
        marginBottom: 16,
      }}
    >
      {/* Avatar */}
      <div style={{
        width: 32, height: 32, borderRadius: "50%", flexShrink: 0,
        background: isUser ? "linear-gradient(135deg, #6366f1, #4f46e5)" : "#f1f5f9",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {isUser
          ? <User size={14} color="white" />
          : <Bot size={14} color="var(--indigo)" />
        }
      </div>

      {/* Bubble */}
      <div style={{
        maxWidth: "70%",
        position: "relative",
      }}>
        <div style={{
          background: isUser ? "linear-gradient(135deg, #6366f1, #4f46e5)" : "white",
          color: isUser ? "white" : "var(--text-primary)",
          borderRadius: isUser ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
          padding: "12px 16px",
          fontSize: 13,
          lineHeight: 1.7,
          border: isUser ? "none" : "1px solid var(--border)",
          boxShadow: isUser ? "0 4px 12px rgba(99,102,241,0.25)" : "var(--shadow-sm)",
          position: "relative",
        }}>
          {isUser ? (
            <p style={{ margin: 0 }}>{msg.content}</p>
          ) : (
            <div className="markdown-content" style={{ margin: 0 }}>
              <ReactMarkdown>{msg.content}</ReactMarkdown>
            </div>
          )}
          {isStreaming && (
            <motion.span
              animate={{ opacity: [1, 0, 1] }}
              transition={{ duration: 0.8, repeat: Infinity }}
              style={{ display: "inline-block", width: 2, height: 14, background: "var(--indigo)", borderRadius: 1, marginLeft: 2, verticalAlign: "middle" }}
            />
          )}
        </div>

        {/* Timestamp + copy */}
        {!isStreaming && (
          <div style={{
            display: "flex", alignItems: "center", gap: 6, marginTop: 4,
            justifyContent: isUser ? "flex-end" : "flex-start",
          }}>
            {msg.created_at && (
              <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
                {formatTime(msg.created_at)}
              </span>
            )}
            {!isUser && (
              <button
                onClick={copy}
                style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, display: "flex", alignItems: "center" }}
              >
                {copied
                  ? <Check size={11} color="#22c55e" />
                  : <Copy size={11} color="var(--text-muted)" />
                }
              </button>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}

function AssistantPageInner() {
  const searchParams = useSearchParams();
  const preselectedProject = searchParams.get("project");

  const [selectedProject, setSelectedProject] = useState<string>(preselectedProject || "");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<{ role: string; content: string; created_at?: string }[]>([]);
  const [streamingContent, setStreamingContent] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const selectedProjectData = projects.find((p: Project) => p.id === selectedProject);

  // Load history when project changes
  const loadHistory = useCallback(async (pid: string) => {
    try {
      const res = await api.get(`/assistant/messages/${pid}`);
      setMessages(res.data || []);
    } catch { /* ignore */ }
  }, []);

  // Connect WebSocket
  const connect = useCallback((pid: string) => {
    if (wsRef.current) wsRef.current.close();
    const token = process.env.NEXT_PUBLIC_AUTH_TOKEN || "proxie-secret-token-ganti-ini";
    const ws = new WebSocket(`${WS_URL}/assistant/ws/${pid}?token=${token}`);
    wsRef.current = ws;

    ws.onopen = () => { setIsConnected(true); setWsError(null); };
    ws.onclose = () => setIsConnected(false);
    ws.onerror = () => setWsError("Koneksi terputus. Cek backend.");

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "chat_stream") {
          setStreamingContent((prev) => prev + data.delta);
        } else if (data.type === "chat_done") {
          setMessages((prev) => [...prev, { role: "assistant", content: data.full_response, created_at: new Date().toISOString() }]);
          setStreamingContent("");
          setIsStreaming(false);
        } else if (data.type === "error") {
          setWsError(data.message);
          setIsStreaming(false);
        }
      } catch { /* ignore */ }
    };
  }, []);

  useEffect(() => {
    if (selectedProject) {
      setMessages([]);
      setStreamingContent("");
      setIsStreaming(false);
      loadHistory(selectedProject);
      connect(selectedProject);
    }
    return () => wsRef.current?.close();
  }, [selectedProject]);

  // Auto-scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  const sendMessage = () => {
    if (!input.trim() || !isConnected || isStreaming) return;
    const content = input.trim();
    setInput("");
    setIsStreaming(true);
    setStreamingContent("");
    setMessages((prev) => [...prev, { role: "user", content, created_at: new Date().toISOString() }]);

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ content }));
    } else {
      setWsError("Tidak terhubung. Coba ganti project.");
      setIsStreaming(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="AI Assistant" subtitle="Chat dengan AI tentang project kamu" />

        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", padding: 24, gap: 16 }}>

          {/* Project selector */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="card"
            style={{ padding: "12px 18px", display: "flex", alignItems: "center", gap: 14, flexShrink: 0 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Project</span>
              <select
                value={selectedProject}
                onChange={(e) => setSelectedProject(e.target.value)}
                style={{
                  border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px",
                  fontSize: 13, fontWeight: 600, color: "var(--text-primary)",
                  background: "white", outline: "none", cursor: "pointer", minWidth: 220,
                }}
              >
                <option value="">Pilih project...</option>
                {projects.map((p: Project) => (
                  <option key={p.id} value={p.id}>{p.title} — {p.client_name}</option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{
                width: 8, height: 8, borderRadius: "50%",
                background: isConnected ? "#22c55e" : "#e2e8f0",
                transition: "background 0.3s",
              }} />
              <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}>
                {isConnected ? "Terhubung" : selectedProject ? "Menghubungkan..." : "Belum dipilih"}
              </span>
            </div>

            {selectedProjectData && (
              <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 28, height: 28, borderRadius: 8, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, color: "var(--indigo)" }}>
                  {selectedProjectData.title.charAt(0)}
                </div>
                <div>
                  <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{selectedProjectData.title}</p>
                  <p style={{ fontSize: 10, color: "var(--text-muted)" }}>{selectedProjectData.client_name}</p>
                </div>
              </div>
            )}
          </motion.div>

          {/* Error banner */}
          <AnimatePresence>
            {wsError && (
              <motion.div
                initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                style={{ background: "#fff5f5", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 16px", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}
              >
                <AlertTriangle size={14} color="#ef4444" />
                <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>{wsError}</span>
                <button onClick={() => setWsError(null)} style={{ border: "none", background: "transparent", cursor: "pointer" }}>
                  <X size={13} color="#dc2626" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Chat area */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="card"
            style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}
          >
            {/* Chat header */}
            <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: "linear-gradient(135deg, #eef2ff, #f0f4ff)", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid #c7d2fe" }}>
                <Bot size={16} color="var(--indigo)" />
              </div>
              <div>
                <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Proxie AI</p>
                <p style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  {selectedProjectData ? `Konteks: ${selectedProjectData.title}` : "Pilih project untuk memulai"}
                </p>
              </div>
              {messages.length > 0 && (
                <button
                  onClick={() => setMessages([])}
                  style={{ marginLeft: "auto", border: "none", background: "#f1f5f9", borderRadius: 8, padding: "5px 10px", cursor: "pointer", fontSize: 11, color: "var(--text-muted)", fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}
                >
                  <RefreshCw size={11} /> Clear
                </button>
              )}
            </div>

            {/* Messages */}
            <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px" }}>
              {!selectedProject ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", textAlign: "center" }}>
                  <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
                    <MessageSquare size={24} color="var(--indigo)" />
                  </div>
                  <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>Pilih Project</p>
                  <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
                    Pilih project di atas untuk memulai chat.<br />
                    AI akan punya konteks penuh tentang project tersebut.
                  </p>
                </div>
              ) : messages.length === 0 && !isStreaming ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", textAlign: "center" }}>
                  <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
                    <Bot size={24} color="var(--indigo)" />
                  </div>
                  <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>
                    Hai! Saya siap membantu.
                  </p>
                  <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6, maxWidth: 320 }}>
                    Tanya apapun tentang project ini — arsitektur, draft email, review jawaban ke client, atau scenario planning sebelum call.
                  </p>
                  {/* Suggestions */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 20, width: "100%", maxWidth: 360 }}>
                    {[
                      "Bagaimana arsitektur terbaik untuk project ini?",
                      "Draft email follow-up ke client dalam bahasa Inggris",
                      "Kalau client tanya soal timeline, aku harus jawab apa?",
                    ].map((q) => (
                      <button
                        key={q}
                        onClick={() => { setInput(q); inputRef.current?.focus(); }}
                        style={{
                          background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 10,
                          padding: "10px 14px", cursor: "pointer", fontSize: 12, color: "var(--text-secondary)",
                          textAlign: "left", fontWeight: 500, transition: "all 0.15s",
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--indigo-light)"; e.currentTarget.style.borderColor = "#a5b4fc"; e.currentTarget.style.color = "var(--indigo)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "#f8fafc"; e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.color = "var(--text-secondary)"; }}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((msg, i) => (
                    <ChatBubble key={i} msg={msg} />
                  ))}
                  {isStreaming && (
                    <>
                      {streamingContent ? (
                        <ChatBubble
                          msg={{ role: "assistant", content: streamingContent }}
                          isStreaming
                        />
                      ) : (
                        <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
                          <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <Bot size={14} color="var(--indigo)" />
                          </div>
                          <div style={{ background: "white", border: "1px solid var(--border)", borderRadius: "18px 18px 18px 4px" }}>
                            <TypingDots />
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  <div ref={chatEndRef} />
                </>
              )}
            </div>

            {/* Input area */}
            <div style={{ padding: "14px 20px", borderTop: "1px solid var(--border)", flexShrink: 0 }}>
              <div style={{
                display: "flex", gap: 10, alignItems: "flex-end",
                background: "#f8fafc", borderRadius: 14, padding: "10px 14px",
                border: "1px solid var(--border)", transition: "border-color 0.15s",
              }}
                onFocus={() => { }}
              >
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={selectedProject ? "Ketik pesan... (Enter untuk kirim, Shift+Enter untuk baris baru)" : "Pilih project dulu..."}
                  disabled={!selectedProject || !isConnected || isStreaming}
                  rows={1}
                  style={{
                    flex: 1, border: "none", background: "transparent", fontSize: 13,
                    color: "var(--text-primary)", outline: "none", resize: "none",
                    fontFamily: "inherit", lineHeight: 1.6, maxHeight: 120, overflow: "auto",
                  }}
                />
                <motion.button
                  onClick={sendMessage}
                  disabled={!input.trim() || !isConnected || isStreaming || !selectedProject}
                  whileHover={{ scale: input.trim() && isConnected ? 1.05 : 1 }}
                  whileTap={{ scale: 0.95 }}
                  style={{
                    width: 36, height: 36, borderRadius: 10, border: "none", flexShrink: 0,
                    background: input.trim() && isConnected && !isStreaming ? "var(--indigo)" : "#e2e8f0",
                    cursor: input.trim() && isConnected && !isStreaming ? "pointer" : "default",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    transition: "background 0.15s",
                  }}
                >
                  {isStreaming
                    ? <Loader2 size={15} color="#94a3b8" style={{ animation: "spin 1s linear infinite" }} />
                    : <Send size={15} color={input.trim() && isConnected ? "white" : "#94a3b8"} />
                  }
                </motion.button>
              </div>
              <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 6, paddingLeft: 2 }}>
                Streaming response · Memory tersimpan otomatis setelah chat selesai
              </p>
            </div>
          </motion.div>
        </div>
      </main>
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .markdown-content h1, .markdown-content h2, .markdown-content h3 { font-size: 14px; font-weight: 700; margin: 10px 0 6px; color: var(--text-primary); }
        .markdown-content p { margin: 0 0 8px; }
        .markdown-content p:last-child { margin-bottom: 0; }
        .markdown-content ul, .markdown-content ol { padding-left: 18px; margin: 6px 0; }
        .markdown-content li { margin-bottom: 4px; font-size: 13px; }
        .markdown-content code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 12px; font-family: monospace; }
        .markdown-content pre { background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 12px; margin: 8px 0; }
        .markdown-content strong { font-weight: 700; }
        .markdown-content blockquote { border-left: 3px solid var(--indigo); padding-left: 12px; color: var(--text-muted); font-style: italic; margin: 8px 0; }
      `}</style>
    </div>
  );
}

export default function AssistantPage() {
  return (
    <Suspense fallback={null}>
      <AssistantPageInner />
    </Suspense>
  );
}
