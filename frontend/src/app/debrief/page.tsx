"use client";

import { useState, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import {
  ClipboardList, Wand2, Loader2, Copy, Check, RefreshCw,
  Phone, MessageSquare, FolderKanban, TrendingUp, Brain,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";

interface Project { id: string; title: string; client_name: string; status: string; health_score: number; }
interface Debrief { id: string; project_id: string; lessons_learned: string; created_at: string; updated_at: string; }

function DebriefPageInner() {
  const searchParams = useSearchParams();
  const preselectedProject = searchParams.get("project");

  const [selectedProject, setSelectedProject] = useState<string>(preselectedProject || "");
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generatedDebrief, setGeneratedDebrief] = useState<Debrief | null>(null);

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const { data: debrief, isLoading, refetch } = useQuery<Debrief>({
    queryKey: ["debrief", selectedProject],
    queryFn: () => api.get(`/debrief/${selectedProject}`).then((r) => r.data).catch(() => null),
    enabled: !!selectedProject,
    retry: false,
  });

  const currentDebrief = generatedDebrief || debrief;

  const generateMutation = useMutation({
    mutationFn: () => api.post(`/debrief/generate/${selectedProject}`).then((r) => r.data),
    onSuccess: (data) => {
      setGeneratedDebrief(data);
    },
  });

  const copy = () => {
    if (!currentDebrief) return;
    navigator.clipboard.writeText(currentDebrief.lessons_learned);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const selectedProjectData = projects.find((p: Project) => p.id === selectedProject);
  const completedProjects = projects.filter((p: Project) => p.status === "completed");
  const activeProjects = projects.filter((p: Project) => p.status === "active");

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Debrief" subtitle="Laporan analisis post-project dengan lessons learned" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Stats */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
            {[
              { label: "Total Projects", value: projects.length, icon: FolderKanban, color: "#6366f1", bg: "#eef2ff" },
              { label: "Active Projects", value: activeProjects.length, icon: TrendingUp, color: "#22c55e", bg: "#dcfce7" },
              { label: "Completed Projects", value: completedProjects.length, icon: ClipboardList, color: "#f59e0b", bg: "#fef3c7" },
            ].map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                className="card"
                style={{ padding: "16px 20px", display: "flex", alignItems: "center", gap: 14 }}
              >
                <div style={{ width: 42, height: 42, borderRadius: 12, background: s.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <s.icon size={18} color={s.color} />
                </div>
                <div>
                  <p style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.5px" }}>{s.value}</p>
                  <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}>{s.label}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Project selector + Generate */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="card"
            style={{ padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Project</span>
                <select
                  value={selectedProject}
                  onChange={(e) => { setSelectedProject(e.target.value); setGeneratedDebrief(null); }}
                  style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "7px 12px", fontSize: 13, fontWeight: 600, color: "var(--text-primary)", background: "white", outline: "none", cursor: "pointer", minWidth: 240 }}
                >
                  <option value="">Pilih project...</option>
                  {projects.map((p: Project) => (
                    <option key={p.id} value={p.id}>
                      {p.title} — {p.client_name} ({p.status})
                    </option>
                  ))}
                </select>
              </div>

              {selectedProjectData && (
                <div style={{ display: "flex", alignItems: "center", gap: 10, paddingLeft: 14, borderLeft: "1px solid var(--border)" }}>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: "var(--indigo)" }}>
                    {selectedProjectData.title.charAt(0)}
                  </div>
                  <div>
                    <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{selectedProjectData.title}</p>
                    <p style={{ fontSize: 11, color: "var(--text-muted)" }}>{selectedProjectData.client_name} · Health: {selectedProjectData.health_score}</p>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              {currentDebrief && (
                <motion.button
                  onClick={copy}
                  whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--border)", borderRadius: 10, padding: "8px 14px", background: copied ? "#dcfce7" : "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: copied ? "#16a34a" : "var(--text-secondary)", transition: "all 0.2s" }}
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? "Copied!" : "Copy Debrief"}
                </motion.button>
              )}
              <motion.button
                onClick={() => generateMutation.mutate()}
                disabled={!selectedProject || generateMutation.isPending}
                whileHover={{ scale: selectedProject ? 1.03 : 1 }} whileTap={{ scale: selectedProject ? 0.97 : 1 }}
                className="btn-primary"
                style={{ opacity: selectedProject ? 1 : 0.5 }}
              >
                {generateMutation.isPending ? (
                  <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Generating...</>
                ) : currentDebrief ? (
                  <><RefreshCw size={13} /> Regenerate</>
                ) : (
                  <><Wand2 size={13} /> Generate Debrief</>
                )}
              </motion.button>
            </div>
          </motion.div>

          {/* Loading state */}
          {generateMutation.isPending && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="card"
              style={{ padding: "28px 24px" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Brain size={20} color="var(--indigo)" style={{ animation: "pulse 2s infinite" }} />
                </div>
                <div>
                  <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>AI sedang menganalisis...</p>
                  <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Membaca semua call summaries, warnings, milestones, dan notes project ini. Butuh 15-30 detik.</p>
                </div>
                <Loader2 size={20} color="var(--indigo)" style={{ animation: "spin 1s linear infinite", marginLeft: "auto", flexShrink: 0 }} />
              </div>
            </motion.div>
          )}

          {/* Debrief content */}
          {!selectedProject ? (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="card"
              style={{ padding: "60px 24px", textAlign: "center" }}
            >
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "#fef3c7", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                <ClipboardList size={24} color="#f59e0b" />
              </div>
              <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>Pilih Project</p>
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Pilih project di atas untuk melihat atau generate debrief-nya.</p>
            </motion.div>
          ) : isLoading ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 60 }}>
              <Loader2 size={22} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
            </div>
          ) : currentDebrief ? (
            <motion.div
              key={currentDebrief.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="card"
              style={{ overflow: "hidden" }}
            >
              {/* Debrief header */}
              <div style={{ padding: "16px 24px", borderBottom: "1px solid var(--border)", background: "linear-gradient(135deg, #f0f4ff, #eef2ff)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: "var(--indigo)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <ClipboardList size={17} color="white" />
                  </div>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Post-Project Debrief</p>
                    <p style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {selectedProjectData?.title} · {currentDebrief.updated_at ? `Updated ${formatDate(currentDebrief.updated_at)}` : formatDate(currentDebrief.created_at)}
                    </p>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <a href={`/call?project=${selectedProject}`} style={{ textDecoration: "none" }}>
                    <button style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", background: "white", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)" }}>
                      <Phone size={12} /> Buka Call
                    </button>
                  </a>
                  <a href={`/assistant?project=${selectedProject}`} style={{ textDecoration: "none" }}>
                    <button style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", background: "white", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)" }}>
                      <MessageSquare size={12} /> Diskusi dengan AI
                    </button>
                  </a>
                </div>
              </div>

              {/* Debrief body */}
              <div style={{ padding: 28 }}>
                <div
                  className="debrief-content"
                  style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.9 }}
                >
                  <ReactMarkdown>{currentDebrief.lessons_learned}</ReactMarkdown>
                </div>
              </div>
            </motion.div>
          ) : !generateMutation.isPending && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="card"
              style={{ padding: "52px 24px", textAlign: "center" }}
            >
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                <Brain size={24} color="var(--indigo)" />
              </div>
              <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>
                Belum ada debrief
              </p>
              <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 20, maxWidth: 380, margin: "4px auto 20px" }}>
                Generate debrief untuk <strong>{selectedProjectData?.title}</strong>. AI akan menganalisis semua call sessions dan membuat laporan lessons learned yang komprehensif.
              </p>
              <motion.button
                onClick={() => generateMutation.mutate()}
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                className="btn-primary"
              >
                <Wand2 size={14} /> Generate Debrief Sekarang
              </motion.button>
            </motion.div>
          )}
        </div>
      </main>
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
        .debrief-content h1, .debrief-content h2 { font-size: 16px; font-weight: 800; color: var(--text-primary); margin: 20px 0 8px; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
        .debrief-content h3 { font-size: 14px; font-weight: 700; color: var(--text-primary); margin: 16px 0 6px; }
        .debrief-content p { margin: 0 0 12px; }
        .debrief-content ul, .debrief-content ol { padding-left: 20px; margin: 8px 0 14px; }
        .debrief-content li { margin-bottom: 6px; line-height: 1.6; }
        .debrief-content strong { font-weight: 700; color: var(--text-primary); }
        .debrief-content blockquote { border-left: 4px solid var(--indigo); padding: 8px 16px; background: var(--indigo-light); border-radius: 0 8px 8px 0; margin: 12px 0; font-style: italic; }
        .debrief-content code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 12px; font-family: monospace; }
        .debrief-content hr { border: none; border-top: 1px solid var(--border); margin: 20px 0; }
      `}</style>
    </div>
  );
}

export default function DebriefPage() {
  return (
    <Suspense fallback={null}>
      <DebriefPageInner />
    </Suspense>
  );
}

