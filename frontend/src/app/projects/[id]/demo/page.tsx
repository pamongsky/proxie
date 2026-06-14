"use client";

import { useState, useRef, use, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import Link from "next/link";
import {
  ArrowLeft, Sparkles, Loader2, ChevronDown, ChevronUp,
  Calendar, Database, RefreshCw, CheckCircle, AlertCircle, Clock,
} from "lucide-react";
import ReactMarkdown from "react-markdown";

const AUTH_TOKEN = process.env.NEXT_PUBLIC_AUTH_TOKEN || "proxie-secret-token-ganti-ini";
const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface DemoPlan {
  id: string;
  project_id: string;
  stage: string;
  content: string;
  readiness_score: number | null;
  recommendation: "ready" | "caution" | "not_ready" | null;
  created_at: string;
}

interface HistoryGroup {
  generated_at: string;
  stages: DemoPlan[];
}

function ReadinessBadge({ score, recommendation }: { score: number | null; recommendation: string | null }) {
  if (score === null) return null;
  const map = {
    ready: { color: "#16a34a", bg: "#dcfce7", label: "Siap Demo" },
    caution: { color: "#d97706", bg: "#fef3c7", label: "Perlu Persiapan" },
    not_ready: { color: "#dc2626", bg: "#fee2e2", label: "Belum Siap" },
  };
  const r = map[recommendation as keyof typeof map] || map.caution;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, background: r.bg, padding: "4px 14px", borderRadius: 99 }}>
        {recommendation === "ready" && <CheckCircle size={13} color={r.color} />}
        {recommendation === "caution" && <Clock size={13} color={r.color} />}
        {recommendation === "not_ready" && <AlertCircle size={13} color={r.color} />}
        <span style={{ fontSize: 12, fontWeight: 700, color: r.color }}>{r.label}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div style={{ width: 80, height: 6, background: "#f1f5f9", borderRadius: 99, overflow: "hidden" }}>
          <div style={{
            height: "100%", borderRadius: 99,
            width: `${score}%`,
            background: recommendation === "ready" ? "#22c55e" : recommendation === "caution" ? "#f59e0b" : "#ef4444",
          }} />
        </div>
        <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>{score}/100</span>
      </div>
    </div>
  );
}

function StageCard({ plan }: { plan: DemoPlan }) {
  const stageColors: Record<string, { color: string; bg: string }> = {
    opening: { color: "#6366f1", bg: "#eef2ff" },
    technical_walkthrough: { color: "#0ea5e9", bg: "#e0f2fe" },
    potential_questions: { color: "#f59e0b", bg: "#fef3c7" },
    objection_handling: { color: "#ef4444", bg: "#fee2e2" },
    closing: { color: "#22c55e", bg: "#dcfce7" },
  };
  const stageKey = plan.stage.toLowerCase().replace(/\s+/g, "_");
  const s = stageColors[stageKey] || { color: "#6366f1", bg: "#eef2ff" };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="card"
      style={{ padding: 0, overflow: "hidden" }}
    >
      <div style={{
        padding: "12px 20px", borderBottom: "1px solid var(--border)",
        background: s.bg, display: "flex", alignItems: "center", gap: 10,
      }}>
        <span style={{ fontSize: 11, fontWeight: 800, color: s.color, textTransform: "uppercase", letterSpacing: "0.08em" }}>
          {plan.stage}
        </span>
        {plan.readiness_score !== null && (
          <div style={{ marginLeft: "auto" }}>
            <ReadinessBadge score={plan.readiness_score} recommendation={plan.recommendation} />
          </div>
        )}
      </div>
      <div
        className="demo-content"
        style={{ padding: "16px 20px", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.8 }}
      >
        <ReactMarkdown>{plan.content}</ReactMarkdown>
      </div>
    </motion.div>
  );
}

function HistoryItem({ group }: { group: HistoryGroup }) {
  const [expanded, setExpanded] = useState(false);
  const date = new Date(group.generated_at);
  const formattedDate = date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  const formattedTime = date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "12px 18px", background: "white", border: "none", cursor: "pointer",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: "#eef2ff", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Database size={14} color="var(--indigo)" />
          </div>
          <div style={{ textAlign: "left" }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Demo Plan</p>
            <p style={{ fontSize: 11, color: "var(--text-muted)" }}>
              <Calendar size={10} style={{ marginRight: 4 }} />{formattedDate} · {formattedTime} · {group.stages.length} stages
            </p>
          </div>
        </div>
        {expanded ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
      </button>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            style={{ overflow: "hidden", borderTop: "1px solid var(--border)" }}
          >
            <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: 10 }}>
              {group.stages.map((plan) => (
                <StageCard key={plan.id} plan={plan} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function DemoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [latestPlans, setLatestPlans] = useState<DemoPlan[] | null>(null);
  const [history, setHistory] = useState<HistoryGroup[] | null>(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const authHeaders = () => ({ Authorization: `Bearer ${AUTH_TOKEN}` });

  const fetchLatest = async () => {
    setLoadingLatest(true);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/demo/latest/${id}`, { headers: authHeaders() });
      if (!res.ok) throw new Error("Gagal memuat demo plan terbaru");
      const data = await res.json();
      setLatestPlans(data);
    } catch (e: unknown) {
      if (e instanceof Error) setError(e.message);
    } finally {
      setLoadingLatest(false);
    }
  };

  const fetchHistory = async () => {
    setLoadingHistory(true);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/demo/history/${id}`, { headers: authHeaders() });
      if (!res.ok) throw new Error("Gagal memuat history demo plan");
      const data: DemoPlan[] = await res.json();
      // Group by created_at date (rounded to nearest minute to group stages from same generation)
      const groups: Record<string, DemoPlan[]> = {};
      data.forEach((plan) => {
        const key = plan.created_at.substring(0, 16); // YYYY-MM-DDTHH:MM
        if (!groups[key]) groups[key] = [];
        groups[key].push(plan);
      });
      const grouped: HistoryGroup[] = Object.entries(groups)
        .map(([generated_at, stages]) => ({ generated_at, stages }))
        .sort((a, b) => b.generated_at.localeCompare(a.generated_at));
      setHistory(grouped);
    } catch (e: unknown) {
      if (e instanceof Error) setError(e.message);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleGenerate = async () => {
    setStreaming(true);
    setStreamText("");
    setGenerated(false);
    setError(null);
    setLatestPlans(null);

    abortRef.current = new AbortController();

    try {
      const res = await fetch(`${BASE_URL}/demo/generate/${id}`, {
        method: "POST",
        headers: authHeaders(),
        signal: abortRef.current.signal,
      });

      if (!res.ok) throw new Error("Gagal generate demo plan");
      if (!res.body) throw new Error("Tidak ada response body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setStreamText((prev) => prev + chunk);
      }

      setGenerated(true);
      // After streaming done, fetch the saved plan
      await fetchLatest();
    } catch (e: unknown) {
      if (e instanceof Error && e.name !== "AbortError") {
        setError(e.message || "Gagal generate demo plan");
      }
    } finally {
      setStreaming(false);
    }
  };

  // Load latest plan on mount
  useEffect(() => {
    fetchLatest();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleHistory = async () => {
    if (!showHistory && !history) {
      await fetchHistory();
    }
    setShowHistory(!showHistory);
  };

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Demo Planner" subtitle="Generate rencana demo terstruktur berdasarkan Knowledge Base project" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Back nav */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Link
              href={`/projects/${id}`}
              style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}
            >
              <ArrowLeft size={14} /> Kembali ke Project
            </Link>
            <Link href={`/projects/${id}/knowledge`}>
              <button style={{
                display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--border)",
                borderRadius: 8, padding: "7px 14px", background: "white", cursor: "pointer",
                fontSize: 12, fontWeight: 600, color: "var(--text-secondary)",
              }}>
                <Database size={13} /> Knowledge Base
              </button>
            </Link>
          </div>

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                style={{ background: "#fff5f5", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 16px", display: "flex", alignItems: "center", gap: 8 }}
              >
                <AlertCircle size={14} color="#dc2626" />
                <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>{error}</span>
                <button onClick={() => setError(null)} style={{ border: "none", background: "transparent", cursor: "pointer" }}>✕</button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Hero generate card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              background: "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)",
              borderRadius: 20, padding: "32px 32px",
              display: "flex", alignItems: "center", justifyContent: "space-between",
              gap: 24,
            }}
          >
            <div>
              <p style={{ fontSize: 20, fontWeight: 800, color: "white", marginBottom: 8, letterSpacing: "-0.3px" }}>
                Generate Demo Plan
              </p>
              <p style={{ fontSize: 13, color: "rgba(255,255,255,0.8)", lineHeight: 1.6, maxWidth: 440 }}>
                AI akan membaca seluruh Knowledge Base project (Development, Testing, Deployment, Maintenance, Changelog) + client persona, lalu generate rencana demo yang siap pakai secara real-time.
              </p>
            </div>
            <motion.button
              onClick={handleGenerate}
              disabled={streaming}
              whileHover={{ scale: streaming ? 1 : 1.04 }}
              whileTap={{ scale: streaming ? 1 : 0.96 }}
              style={{
                display: "flex", alignItems: "center", gap: 8, padding: "14px 24px",
                borderRadius: 14, border: "none", flexShrink: 0,
                background: streaming ? "rgba(255,255,255,0.2)" : "white",
                color: streaming ? "rgba(255,255,255,0.7)" : "var(--indigo)",
                fontSize: 14, fontWeight: 800, cursor: streaming ? "default" : "pointer",
                boxShadow: streaming ? "none" : "0 4px 16px rgba(0,0,0,0.15)",
              }}
            >
              {streaming
                ? <><Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> Generating...</>
                : latestPlans
                  ? <><RefreshCw size={16} /> Regenerate</>
                  : <><Sparkles size={16} /> Generate Demo Plan</>
              }
            </motion.button>
          </motion.div>

          {/* Streaming output */}
          <AnimatePresence>
            {streaming && streamText && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="card"
                style={{ padding: 24 }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                  <Loader2 size={16} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
                  <p style={{ fontSize: 13, fontWeight: 700, color: "var(--indigo)" }}>AI sedang menulis demo plan...</p>
                </div>
                <div
                  className="demo-content"
                  style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.9, whiteSpace: "pre-wrap", fontFamily: "inherit" }}
                >
                  {streamText}
                  <motion.span
                    animate={{ opacity: [1, 0, 1] }}
                    transition={{ duration: 0.7, repeat: Infinity }}
                    style={{ display: "inline-block", width: 2, height: 14, background: "var(--indigo)", verticalAlign: "middle", borderRadius: 1, marginLeft: 2 }}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Latest plan */}
          {loadingLatest ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 40 }}>
              <Loader2 size={22} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
            </div>
          ) : latestPlans && latestPlans.length > 0 && !streaming ? (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#22c55e" }} />
                  <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Demo Plan Terbaru</p>
                </div>
                {latestPlans[0]?.readiness_score !== null && (
                  <ReadinessBadge
                    score={latestPlans[0].readiness_score}
                    recommendation={latestPlans[0].recommendation}
                  />
                )}
              </div>
              {latestPlans.map((plan) => (
                <StageCard key={plan.id} plan={plan} />
              ))}
            </motion.div>
          ) : !streaming && !loadingLatest && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="card"
              style={{ padding: "48px 24px", textAlign: "center" }}
            >
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                <Sparkles size={24} color="var(--indigo)" />
              </div>
              <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>
                Belum ada Demo Plan
              </p>
              <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 20 }}>
                Pastikan Knowledge Base sudah terisi dan diproses, lalu klik Generate Demo Plan di atas.
              </p>
            </motion.div>
          )}

          {/* History */}
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <button
              onClick={handleToggleHistory}
              style={{
                width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "14px 20px", background: "white", border: "none", cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Calendar size={15} color="var(--text-muted)" />
                <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>History Demo Plans</span>
                {loadingHistory && <Loader2 size={13} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />}
              </div>
              {showHistory ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
            </button>

            <AnimatePresence>
              {showHistory && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  style={{ overflow: "hidden", borderTop: "1px solid var(--border)" }}
                >
                  <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                    {history && history.length > 0 ? (
                      history.map((group, i) => (
                        <HistoryItem key={i} group={group} />
                      ))
                    ) : (
                      <p style={{ fontSize: 12, color: "var(--text-muted)", textAlign: "center", padding: "16px 0" }}>
                        Belum ada history demo plan.
                      </p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .demo-content h1, .demo-content h2 { font-size: 15px; font-weight: 800; color: var(--text-primary); margin: 16px 0 8px; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
        .demo-content h3 { font-size: 13px; font-weight: 700; color: var(--text-primary); margin: 12px 0 6px; }
        .demo-content p { margin: 0 0 10px; }
        .demo-content ul, .demo-content ol { padding-left: 20px; margin: 6px 0 12px; }
        .demo-content li { margin-bottom: 6px; line-height: 1.6; }
        .demo-content strong { font-weight: 700; color: var(--text-primary); }
        .demo-content blockquote { border-left: 3px solid var(--indigo); padding-left: 12px; color: var(--text-muted); margin: 10px 0; font-style: italic; }
        .demo-content code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 12px; font-family: monospace; }
        .demo-content hr { border: none; border-top: 1px solid var(--border); margin: 16px 0; }
      `}</style>
    </div>
  );
}
