"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/utils";
import {
  AlertTriangle, X, ChevronDown, ChevronUp, FolderKanban,
  Shield, Loader2, TrendingUp, Eye,
} from "lucide-react";

interface Project { id: string; title: string; client_name: string; }
interface Warning {
  id: string;
  warning_type: string;
  message: string;
  strategy: string;
  transcript_snippet?: string;
  session_id: string;
  project_id: string;
  created_at: string;
}

const WARNING_CONFIG: Record<string, { label: string; color: string; bg: string; border: string; emoji: string }> = {
  scope_creep: { label: "Scope Creep", color: "#f59e0b", bg: "#fffbeb", border: "#fde68a", emoji: "⚠️" },
  red_flag: { label: "Red Flag", color: "#ef4444", bg: "#fff5f5", border: "#fca5a5", emoji: "🚨" },
  rate_negotiation: { label: "Rate Negotiation", color: "#8b5cf6", bg: "#faf5ff", border: "#c4b5fd", emoji: "💬" },
  objection: { label: "Objection", color: "#f97316", bg: "#fff7ed", border: "#fed7aa", emoji: "🛡️" },
  behavior: { label: "Behavior Alert", color: "#6366f1", bg: "#eef2ff", border: "#a5b4fc", emoji: "👁️" },
};

function WarningCard({ warning }: { warning: Warning }) {
  const [expanded, setExpanded] = useState(false);
  const config = WARNING_CONFIG[warning.warning_type] || {
    label: warning.warning_type, color: "#64748b", bg: "#f8fafc", border: "#e2e8f0", emoji: "⚡",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        background: config.bg, border: `1px solid ${config.border}`,
        borderRadius: 14, padding: 16, marginBottom: 10,
        cursor: "pointer",
      }}
      onClick={() => setExpanded(!expanded)}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10, flexShrink: 0,
          background: "white", display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
        }}>
          {config.emoji}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: config.color, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              {config.label}
            </span>
            <span style={{ fontSize: 10, color: "#94a3b8" }}>· {formatDate(warning.created_at)}, {formatTime(warning.created_at)}</span>
          </div>
          <p style={{ fontSize: 13, fontWeight: 600, color: "#0f172a", lineHeight: 1.5 }}>{warning.message}</p>
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
          style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, opacity: 0.5 }}
        >
          {expanded ? <ChevronUp size={15} color="#64748b" /> : <ChevronDown size={15} color="#64748b" />}
        </button>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: "hidden" }}
          >
            <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ background: "rgba(255,255,255,0.7)", borderRadius: 10, padding: "12px 14px", border: "1px solid rgba(255,255,255,0.5)" }}>
                <p style={{ fontSize: 10, fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>
                  💡 Strategi
                </p>
                <p style={{ fontSize: 13, color: "#1e293b", lineHeight: 1.6 }}>{warning.strategy}</p>
              </div>

              {warning.transcript_snippet && (
                <div style={{ background: "rgba(255,255,255,0.5)", borderRadius: 10, padding: "10px 14px", borderLeft: `3px solid ${config.color}` }}>
                  <p style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>
                    🎤 Transcript Snippet
                  </p>
                  <p style={{ fontSize: 12, color: "#475569", fontStyle: "italic", lineHeight: 1.6 }}>
                    "{warning.transcript_snippet}"
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function WarningsPage() {
  const [selectedProject, setSelectedProject] = useState<string>("all");

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const activeProjects = projects.filter((p: Project) => selectedProject === "all" || p.id === selectedProject);
  const firstProject = selectedProject !== "all" ? selectedProject : projects[0]?.id;

  const { data: allWarnings = [], isLoading } = useQuery<Warning[]>({
    queryKey: ["warnings", selectedProject],
    queryFn: async () => {
      if (selectedProject !== "all") {
        return api.get(`/warnings/${selectedProject}`).then((r) => r.data);
      }
      // Fetch all projects' warnings
      const results = await Promise.all(
        projects.map((p: Project) => api.get(`/warnings/${p.id}`).then((r) => r.data).catch(() => []))
      );
      return results.flat();
    },
    enabled: projects.length > 0,
  });

  // Group by type for stats
  const typeCounts = allWarnings.reduce((acc: Record<string, number>, w: Warning) => {
    acc[w.warning_type] = (acc[w.warning_type] || 0) + 1;
    return acc;
  }, {});

  const sortedTypes = Object.entries(typeCounts).sort(([, a], [, b]) => b - a);

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Warning History" subtitle="Deteksi dini potensi masalah dari call sessions" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Stats row */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12 }}>
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card" style={{ padding: "16px 20px" }}>
              <p style={{ fontSize: 22, fontWeight: 800, color: "#0f172a", letterSpacing: "-0.5px" }}>{allWarnings.length}</p>
              <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, marginTop: 2 }}>Total Warnings</p>
            </motion.div>
            {Object.entries(WARNING_CONFIG).slice(0, 4).map(([key, cfg], i) => (
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: (i + 1) * 0.05 }}
                style={{
                  background: cfg.bg, border: `1px solid ${cfg.border}`,
                  borderRadius: "var(--radius-md)", padding: "16px 20px",
                }}
              >
                <p style={{ fontSize: 22, fontWeight: 800, color: cfg.color, letterSpacing: "-0.5px" }}>
                  {typeCounts[key] || 0}
                </p>
                <p style={{ fontSize: 11, fontWeight: 700, color: cfg.color, marginTop: 2 }}>
                  {cfg.emoji} {cfg.label}
                </p>
              </motion.div>
            ))}
          </div>

          {/* Toolbar */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            style={{ display: "flex", alignItems: "center", gap: 10 }}
          >
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Filter Project</span>
            <div style={{ display: "flex", gap: 4, background: "var(--card-bg)", borderRadius: 10, padding: 4, border: "1px solid var(--border)" }}>
              <button
                onClick={() => setSelectedProject("all")}
                style={{
                  padding: "5px 12px", borderRadius: 7, border: "none", cursor: "pointer",
                  fontSize: 12, fontWeight: 600,
                  background: selectedProject === "all" ? "var(--indigo)" : "transparent",
                  color: selectedProject === "all" ? "white" : "var(--text-secondary)",
                  transition: "all 0.15s",
                }}
              >
                Semua
              </button>
              {projects.map((p: Project) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedProject(p.id)}
                  style={{
                    padding: "5px 12px", borderRadius: 7, border: "none", cursor: "pointer",
                    fontSize: 12, fontWeight: 600,
                    background: selectedProject === p.id ? "var(--indigo)" : "transparent",
                    color: selectedProject === p.id ? "white" : "var(--text-secondary)",
                    transition: "all 0.15s",
                  }}
                >
                  {p.title}
                </button>
              ))}
            </div>
          </motion.div>

          {/* Warnings list */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            {isLoading ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 60 }}>
                <Loader2 size={22} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
              </div>
            ) : allWarnings.length === 0 ? (
              <div className="card" style={{ padding: "60px 24px", textAlign: "center" }}>
                <div style={{ width: 56, height: 56, borderRadius: 16, background: "#dcfce7", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                  <Shield size={24} color="#16a34a" />
                </div>
                <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Bersih! Tidak ada warning</p>
                <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                  {projects.length === 0
                    ? "Buat project dan mulai call session untuk memulai."
                    : "Tidak ada warning terdeteksi untuk project ini. Kerja bagus!"}
                </p>
              </div>
            ) : (
              <div>
                <p style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600, marginBottom: 12 }}>
                  {allWarnings.length} warning · Terbaru lebih dulu
                </p>
                {allWarnings.map((w: Warning) => (
                  <WarningCard key={w.id} warning={w} />
                ))}
              </div>
            )}
          </motion.div>
        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
