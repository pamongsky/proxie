"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import Link from "next/link";
import {
  FolderKanban, Plus, X, Loader2, ChevronRight,
  Activity, AlertTriangle, CheckCircle, PauseCircle, Wand2,
  ArrowLeft, Calendar, Search, TrendingUp,
} from "lucide-react";

interface Project {
  id: string;
  title: string;
  client_name: string;
  status: string;
  health_score: number;
  deadline?: string;
  last_contact_at?: string;
  description: string;
  tech_stack: string[];
  rate?: number;
  currency?: string;
  created_at: string;
  updated_at: string;
}

interface AnalyzedProject {
  title: string;
  client_name: string;
  description: string;
  tech_stack: string[];
  rate?: number;
  currency?: string;
  deadline?: string;
  notes?: string;
}

function HealthBar({ score }: { score: number }) {
  const color = score >= 80 ? "#22c55e" : score >= 50 ? "#f59e0b" : "#ef4444";
  const bg = score >= 80 ? "#dcfce7" : score >= 50 ? "#fef3c7" : "#fee2e2";
  const label = score >= 80 ? "Healthy" : score >= 50 ? "Needs Attention" : "At Risk";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ flex: 1, height: 5, background: "#f1f5f9", borderRadius: 99, overflow: "hidden" }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
          style={{ height: "100%", background: color, borderRadius: 99 }}
        />
      </div>
      <span style={{
        fontSize: 11, fontWeight: 700, color,
        background: bg, padding: "2px 8px", borderRadius: 99, whiteSpace: "nowrap",
      }}>
        {score} · {label}
      </span>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; bg: string; color: string; Icon: React.ElementType }> = {
    active: { label: "Active", bg: "#dcfce7", color: "#16a34a", Icon: Activity },
    completed: { label: "Completed", bg: "#eef2ff", color: "#6366f1", Icon: CheckCircle },
    on_hold: { label: "On Hold", bg: "#fef3c7", color: "#d97706", Icon: PauseCircle },
    cancelled: { label: "Cancelled", bg: "#fee2e2", color: "#dc2626", Icon: AlertTriangle },
  };
  const s = map[status] || map.cancelled;
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      background: s.bg, color: s.color,
      fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 99,
    }}>
      <s.Icon size={10} />
      {s.label}
    </span>
  );
}

export default function ProjectsPage() {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [step, setStep] = useState<"input" | "review">("input");
  const [rawInput, setRawInput] = useState("");
  const [analyzed, setAnalyzed] = useState<AnalyzedProject | null>(null);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [filterStatus, setFilterStatus] = useState("all");
  const [search, setSearch] = useState("");

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const analyzeMutation = useMutation({
    mutationFn: (raw_input: string) =>
      api.post("/projects/analyze", { raw_input }).then((r) => r.data),
    onSuccess: (data) => { setAnalyzed(data); setStep("review"); setHasAnalyzed(true); },
  });

  const createMutation = useMutation({
    mutationFn: (data: AnalyzedProject) => api.post("/projects", data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      closeModal();
    },
  });

  const closeModal = () => {
    setShowModal(false); setStep("input"); setRawInput(""); setAnalyzed(null); setHasAnalyzed(false);
  };

  const filtered = projects.filter((p: Project) => {
    const matchStatus = filterStatus === "all" || p.status === filterStatus;
    const matchSearch = !search ||
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.client_name.toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  const stats = {
    total: projects.length,
    active: projects.filter((p: Project) => p.status === "active").length,
    completed: projects.filter((p: Project) => p.status === "completed").length,
    avgHealth: projects.length
      ? Math.round(projects.reduce((s: number, p: Project) => s + p.health_score, 0) / projects.length)
      : 0,
  };

  const inputStyle = {
    width: "100%", border: "1px solid var(--border)", borderRadius: 8,
    padding: "8px 12px", fontSize: 13, color: "var(--text-primary)",
    background: "#f8fafc", outline: "none", fontFamily: "inherit",
    marginTop: 6, transition: "border-color 0.15s, background 0.15s",
  };

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Projects" subtitle="Kelola semua project freelance kamu" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Stats row */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
            {[
              { label: "Total Projects", value: stats.total, icon: FolderKanban, color: "#6366f1", bg: "#eef2ff" },
              { label: "Active", value: stats.active, icon: Activity, color: "#22c55e", bg: "#dcfce7" },
              { label: "Completed", value: stats.completed, icon: CheckCircle, color: "#8b5cf6", bg: "#f3e8ff" },
              { label: "Avg Health", value: `${stats.avgHealth}%`, icon: TrendingUp, color: "#f59e0b", bg: "#fef3c7" },
            ].map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                className="card"
                style={{ padding: "16px 20px", display: "flex", alignItems: "center", gap: 14 }}
              >
                <div style={{
                  width: 42, height: 42, borderRadius: 12, background: s.bg,
                  display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                }}>
                  <s.icon size={18} color={s.color} />
                </div>
                <div>
                  <p style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.5px" }}>{s.value}</p>
                  <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}>{s.label}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Toolbar */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {/* Search */}
              <div style={{
                display: "flex", alignItems: "center", gap: 8,
                background: "var(--card-bg)", border: "1px solid var(--border)", borderRadius: 10,
                padding: "8px 14px", width: 240,
              }}>
                <Search size={13} color="var(--text-muted)" />
                <input
                  placeholder="Cari project atau client..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ border: "none", background: "transparent", fontSize: 13, outline: "none", color: "var(--text-primary)", width: "100%" }}
                />
              </div>

              {/* Filter pills */}
              <div style={{ display: "flex", gap: 4, background: "var(--card-bg)", borderRadius: 10, padding: 4, border: "1px solid var(--border)" }}>
                {[
                  { key: "all", label: "Semua" },
                  { key: "active", label: "Active" },
                  { key: "on_hold", label: "On Hold" },
                  { key: "completed", label: "Selesai" },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setFilterStatus(tab.key)}
                    style={{
                      padding: "5px 12px", borderRadius: 7, border: "none", cursor: "pointer",
                      fontSize: 12, fontWeight: 600,
                      background: filterStatus === tab.key ? "var(--indigo)" : "transparent",
                      color: filterStatus === tab.key ? "white" : "var(--text-secondary)",
                      transition: "all 0.15s",
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <motion.button
              onClick={() => setShowModal(true)}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              className="btn-primary"
            >
              <Plus size={14} />
              Buat Project Baru
            </motion.button>
          </motion.div>

          {/* Projects table */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="card"
            style={{ overflow: "hidden" }}
          >
            {/* Table header */}
            <div style={{
              display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr 120px 40px",
              padding: "12px 20px", borderBottom: "1px solid var(--border)",
              background: "#f8fafc",
            }}>
              {["Project", "Client", "Status", "Health Score", "Deadline", ""].map((h) => (
                <span key={h} style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  {h}
                </span>
              ))}
            </div>

            {isLoading ? (
              <div style={{ padding: 48, textAlign: "center" }}>
                <Loader2 size={22} color="var(--indigo)" style={{ animation: "spin 1s linear infinite", display: "inline-block" }} />
              </div>
            ) : filtered.length === 0 ? (
              <div style={{ padding: "48px 24px", textAlign: "center" }}>
                <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                  <FolderKanban size={24} color="var(--indigo)" />
                </div>
                <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>
                  {search ? "Tidak ada hasil" : "Belum ada project"}
                </p>
                <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                  {search ? `Tidak ada project yang cocok dengan "${search}"` : "Paste deskripsi project — AI ekstrak otomatis"}
                </p>
                {!search && (
                  <motion.button
                    onClick={() => setShowModal(true)}
                    whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                    className="btn-primary" style={{ marginTop: 16 }}
                  >
                    <Plus size={13} /> Buat Project Baru
                  </motion.button>
                )}
              </div>
            ) : (
              filtered.map((project: Project, i: number) => (
                <Link key={project.id} href={`/projects/${project.id}`} style={{ textDecoration: "none" }}>
                  <motion.div
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    whileHover={{ background: "#f8fafc" }}
                    style={{
                      display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr 120px 40px",
                      alignItems: "center", padding: "14px 20px",
                      borderBottom: i < filtered.length - 1 ? "1px solid #f1f5f9" : "none",
                      cursor: "pointer", transition: "background 0.12s",
                    }}
                  >
                    {/* Project */}
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{
                        width: 36, height: 36, borderRadius: 10, background: "var(--indigo-light)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 13, fontWeight: 800, color: "var(--indigo)", flexShrink: 0,
                      }}>
                        {project.title.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{project.title}</p>
                        {project.tech_stack?.length > 0 && (
                          <div style={{ display: "flex", gap: 4, marginTop: 4, flexWrap: "wrap" }}>
                            {project.tech_stack.slice(0, 3).map((t) => (
                              <span key={t} style={{ fontSize: 10, background: "#f1f5f9", color: "var(--text-muted)", padding: "1px 6px", borderRadius: 4, fontWeight: 600 }}>{t}</span>
                            ))}
                            {project.tech_stack.length > 3 && (
                              <span style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 600 }}>+{project.tech_stack.length - 3}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    {/* Client */}
                    <p style={{ fontSize: 13, color: "var(--text-secondary)", fontWeight: 500 }}>{project.client_name}</p>
                    {/* Status */}
                    <div><StatusBadge status={project.status} /></div>
                    {/* Health */}
                    <div style={{ paddingRight: 16 }}><HealthBar score={project.health_score} /></div>
                    {/* Deadline */}
                    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      {project.deadline ? (
                        <>
                          <Calendar size={12} color="var(--text-muted)" />
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {formatDate(project.deadline)}
                          </span>
                        </>
                      ) : (
                        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>—</span>
                      )}
                    </div>
                    {/* Arrow */}
                    <ChevronRight size={15} color="var(--text-muted)" />
                  </motion.div>
                </Link>
              ))
            )}
          </motion.div>
        </div>
      </main>

      {/* Create Project Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", backdropFilter: "blur(6px)",
              display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 24,
            }}
            onClick={(e) => e.target === e.currentTarget && step === "input" && closeModal()}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 20 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              style={{
                width: "100%", maxWidth: 560,
                background: "var(--card-bg)", borderRadius: 20,
                border: "1px solid var(--border)", boxShadow: "0 24px 64px rgba(0,0,0,0.18)",
                overflow: "hidden", maxHeight: "90vh", display: "flex", flexDirection: "column",
              }}
            >
              {/* Modal header */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {step === "review" && (
                    <button
                      onClick={() => setStep("input")}
                      style={{ border: "none", background: "#f1f5f9", borderRadius: 8, cursor: "pointer", padding: "6px 8px", display: "flex", alignItems: "center" }}
                    >
                      <ArrowLeft size={14} color="var(--text-secondary)" />
                    </button>
                  )}
                  <div>
                    <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>
                      {step === "input" ? "Buat Project Baru" : "Review Data Project"}
                    </p>
                    <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 1 }}>
                      {step === "input" ? "Paste info — AI ekstrak otomatis" : "Periksa & edit sebelum disimpan"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={closeModal}
                  style={{ border: "none", background: "#f1f5f9", borderRadius: 8, cursor: "pointer", padding: 7, display: "flex", alignItems: "center" }}
                >
                  <X size={14} color="var(--text-secondary)" />
                </button>
              </div>

              <div style={{ padding: 24, overflowY: "auto", flex: 1 }}>
                {step === "input" ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div style={{
                      background: "#f0f4ff", borderRadius: 12, padding: "12px 16px",
                      display: "flex", gap: 10, border: "1px solid #c7d2fe",
                    }}>
                      <Wand2 size={15} color="var(--indigo)" style={{ flexShrink: 0, marginTop: 2 }} />
                      <p style={{ fontSize: 12, color: "#4338ca", lineHeight: 1.6 }}>
                        Paste email dari client, deskripsi dari Upwork/Twine/Freelancer, atau notes berantakan sekalipun. AI akan ekstrak semua data secara otomatis.
                      </p>
                    </div>
                    <textarea
                      value={rawInput}
                      onChange={(e) => setRawInput(e.target.value)}
                      placeholder="Paste semua informasi tentang project ini di sini..."
                      style={{
                        ...inputStyle,
                        minHeight: 200, resize: "vertical", lineHeight: 1.6,
                      }}
                      onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                      onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                    />
                    {analyzeMutation.isError && (
                      <div style={{ background: "#fee2e2", border: "1px solid #fca5a5", borderRadius: 8, padding: "10px 14px" }}>
                        <p style={{ fontSize: 12, color: "#dc2626" }}>Gagal menganalisis. Periksa koneksi backend dan coba lagi.</p>
                      </div>
                    )}
                    {hasAnalyzed && (
                      <div style={{ background: "#fef3c7", border: "1px solid #fcd34d", borderRadius: 8, padding: "10px 14px" }}>
                        <p style={{ fontSize: 12, color: "#92400e" }}>⚠️ Sudah pernah dianalisis. Re-analisis akan pakai token AI lagi. Yakin mau ganti teks dan analisis ulang?</p>
                      </div>
                    )}
                    <motion.button
                      onClick={() => analyzeMutation.mutate(rawInput)}
                      disabled={!rawInput.trim() || analyzeMutation.isPending}
                      whileHover={{ scale: !rawInput.trim() ? 1 : 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className="btn-primary"
                      style={{ justifyContent: "center", opacity: !rawInput.trim() ? 0.5 : 1, background: hasAnalyzed ? "#f59e0b" : undefined }}
                    >
                      {analyzeMutation.isPending ? (
                        <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> AI sedang menganalisis...</>
                      ) : hasAnalyzed ? (
                        <><Wand2 size={14} /> Re-analisis (pakai token)</>
                      ) : (
                        <><Wand2 size={14} /> Analisis dengan AI</>
                      )}
                    </motion.button>
                  </div>
                ) : analyzed ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {[
                      { label: "Nama Project", key: "title", type: "text" },
                      { label: "Nama Client", key: "client_name", type: "text" },
                      { label: "Deskripsi", key: "description", type: "textarea" },
                      { label: "Tech Stack (pisah koma)", key: "tech_stack", type: "tech" },
                      { label: "Rate", key: "rate", type: "number" },
                      { label: "Mata Uang", key: "currency", type: "text" },
                      { label: "Deadline", key: "deadline", type: "date" },
                      { label: "Notes", key: "notes", type: "textarea" },
                    ].map((field) => (
                      <div key={field.key}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                          {field.label}
                        </label>
                        {field.type === "textarea" ? (
                          <textarea
                            value={(analyzed[field.key as keyof AnalyzedProject] as string) || ""}
                            onChange={(e) => setAnalyzed({ ...analyzed, [field.key]: e.target.value })}
                            style={{ ...inputStyle, minHeight: 72, resize: "vertical", lineHeight: 1.5 }}
                          />
                        ) : field.type === "tech" ? (
                          <input
                            type="text"
                            value={(analyzed.tech_stack || []).join(", ")}
                            onChange={(e) => setAnalyzed({ ...analyzed, tech_stack: e.target.value.split(",").map(s => s.trim()).filter(Boolean) })}
                            style={inputStyle}
                          />
                        ) : field.type === "date" ? (
                          <input
                            type="date"
                            value={analyzed.deadline ? new Date(analyzed.deadline).toISOString().split("T")[0] : ""}
                            onChange={(e) => setAnalyzed({ ...analyzed, deadline: e.target.value })}
                            style={inputStyle}
                          />
                        ) : (
                          <input
                            type={field.type}
                            value={(analyzed[field.key as keyof AnalyzedProject] as string | number) || ""}
                            onChange={(e) => setAnalyzed({ ...analyzed, [field.key]: field.type === "number" ? Number(e.target.value) : e.target.value })}
                            style={inputStyle}
                          />
                        )}
                      </div>
                    ))}
                    <motion.button
                      onClick={() => createMutation.mutate(analyzed)}
                      disabled={createMutation.isPending}
                      whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                      className="btn-primary"
                      style={{ justifyContent: "center", marginTop: 8 }}
                    >
                      {createMutation.isPending ? (
                        <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> Menyimpan...</>
                      ) : (
                        <><Plus size={14} /> Simpan Project</>
                      )}
                    </motion.button>
                  </div>
                ) : null}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
