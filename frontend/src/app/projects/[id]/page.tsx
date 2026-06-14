"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import Link from "next/link";
import { use } from "react";
import {
  ArrowLeft, Phone, MessageSquare, FileText, AlertTriangle, Upload,
  CheckCircle, Calendar, Loader2, Plus,
  Trash2, Activity, Target, BookOpen, Sparkles,
} from "lucide-react";

interface Milestone {
  id: string;
  project_id: string;
  title: string;
  description: string;
  due_date: string;
  status: string;
  completed_at?: string;
}

interface Warning {
  id: string;
  warning_type: string;
  message: string;
  strategy: string;
  transcript_snippet?: string;
  created_at: string;
}

type TabKey = "overview" | "milestones" | "warnings" | "history" | "import";

const TABS: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: "overview", label: "Overview", icon: Activity },
  { key: "milestones", label: "Milestones", icon: Target },
  { key: "warnings", label: "Warning History", icon: AlertTriangle },
  { key: "history", label: "Call History", icon: Phone },
  { key: "import", label: "Import Chat", icon: Upload },
];

function HealthArc({ score }: { score: number }) {
  const color = score >= 80 ? "#22c55e" : score >= 50 ? "#f59e0b" : "#ef4444";
  const label = score >= 80 ? "Healthy" : score >= 50 ? "Needs Attention" : "At Risk";
  return (
    <div style={{ textAlign: "center", padding: "8px 0" }}>
      <div style={{ position: "relative", width: 80, height: 80, margin: "0 auto" }}>
        <svg width={80} height={80} viewBox="0 0 80 80">
          <circle cx={40} cy={40} r={32} fill="none" stroke="#f1f5f9" strokeWidth={8} />
          <circle
            cx={40} cy={40} r={32}
            fill="none" stroke={color} strokeWidth={8}
            strokeDasharray={`${(score / 100) * 201} 201`}
            strokeLinecap="round"
            transform="rotate(-90 40 40)"
            style={{ transition: "stroke-dasharray 0.8s ease" }}
          />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <p style={{ fontSize: 16, fontWeight: 800, color, letterSpacing: "-0.5px" }}>{score}</p>
        </div>
      </div>
      <p style={{ fontSize: 11, fontWeight: 700, color, marginTop: 6 }}>{label}</p>
    </div>
  );
}

function MilestoneRow({ milestone, onComplete, onDelete }: {
  milestone: Milestone;
  onComplete: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const isPast = new Date(milestone.due_date) < new Date() && milestone.status === "pending";
  const statusColor = milestone.status === "completed" ? "#22c55e" : isPast ? "#ef4444" : "#6366f1";
  const statusBg = milestone.status === "completed" ? "#dcfce7" : isPast ? "#fee2e2" : "#eef2ff";
  const statusLabel = milestone.status === "completed" ? "Selesai" : isPast ? "Overdue" : "Pending";

  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 14, padding: "14px 0",
      borderBottom: "1px solid #f1f5f9",
    }}>
      <button
        onClick={() => milestone.status !== "completed" && onComplete(milestone.id)}
        style={{
          width: 22, height: 22, borderRadius: "50%", flexShrink: 0,
          border: `2px solid ${statusColor}`, background: milestone.status === "completed" ? statusColor : "transparent",
          cursor: milestone.status === "completed" ? "default" : "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
          transition: "all 0.15s",
        }}
      >
        {milestone.status === "completed" && <CheckCircle size={12} color="white" fill="white" />}
      </button>
      <div style={{ flex: 1 }}>
        <p style={{
          fontSize: 13, fontWeight: 600, color: "var(--text-primary)",
          textDecoration: milestone.status === "completed" ? "line-through" : "none",
          opacity: milestone.status === "completed" ? 0.6 : 1,
        }}>
          {milestone.title}
        </p>
        {milestone.description && (
          <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{milestone.description}</p>
        )}
      </div>
      <span style={{ fontSize: 11, fontWeight: 700, color: statusColor, background: statusBg, padding: "2px 10px", borderRadius: 99 }}>
        {statusLabel}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Calendar size={12} color="var(--text-muted)" />
        <span style={{ fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
          {formatDate(milestone.due_date)}
        </span>
      </div>
      <button
        onClick={() => onDelete(milestone.id)}
        style={{ border: "none", background: "transparent", cursor: "pointer", padding: 4, opacity: 0.5, transition: "opacity 0.15s" }}
        onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
        onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.5")}
      >
        <Trash2 size={13} color="#ef4444" />
      </button>
    </div>
  );
}

function WarningCard({ warning }: { warning: Warning }) {
  const typeMap: Record<string, { label: string; color: string; bg: string }> = {
    scope_creep: { label: "Scope Creep", color: "#f59e0b", bg: "#fef3c7" },
    red_flag: { label: "Red Flag", color: "#ef4444", bg: "#fee2e2" },
    rate_negotiation: { label: "Rate Negotiation", color: "#8b5cf6", bg: "#f3e8ff" },
    objection: { label: "Objection", color: "#f97316", bg: "#fff7ed" },
    behavior: { label: "Behavior", color: "#6366f1", bg: "#eef2ff" },
  };
  const t = typeMap[warning.warning_type] || { label: warning.warning_type, color: "#64748b", bg: "#f1f5f9" };
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 16, marginBottom: 10 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 10 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: t.color, background: t.bg, padding: "3px 10px", borderRadius: 99 }}>
          {t.label}
        </span>
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{formatDate(warning.created_at)}</span>
      </div>
      <p style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 600, marginBottom: 6 }}>{warning.message}</p>
      <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}><strong>Strategi:</strong> {warning.strategy}</p>
      {warning.transcript_snippet && (
        <div style={{ marginTop: 10, background: "#f8fafc", borderRadius: 8, padding: "8px 12px", borderLeft: `3px solid ${t.color}` }}>
          <p style={{ fontSize: 11, color: "var(--text-muted)", fontStyle: "italic" }}>&ldquo;{warning.transcript_snippet}&rdquo;</p>
        </div>
      )}
    </div>
  );
}

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [showMilestoneForm, setShowMilestoneForm] = useState(false);
  const [milestoneForm, setMilestoneForm] = useState({ title: "", description: "", due_date: "" });

  const { data: project, isLoading: projectLoading } = useQuery({
    queryKey: ["project", id],
    queryFn: () => api.get(`/projects/${id}`).then((r) => r.data),
  });

  const { data: milestones = [] } = useQuery({
    queryKey: ["milestones", id],
    queryFn: () => api.get(`/milestones/${id}`).then((r) => r.data),
    enabled: !!id,
  });

  const { data: warnings = [] } = useQuery({
    queryKey: ["warnings", id],
    queryFn: () => api.get(`/warnings/${id}`).then((r) => r.data),
    enabled: activeTab === "warnings" && !!id,
  });

  const { data: callSessions = [] } = useQuery({
    queryKey: ["callSessions", id],
    queryFn: () => api.get(`/call/sessions/${id}`).then((r) => r.data),
    enabled: activeTab === "history" && !!id,
  });

  const createMilestone = useMutation({
    mutationFn: (data: typeof milestoneForm) =>
      api.post(`/milestones/${id}`, data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["milestones", id] });
      setShowMilestoneForm(false);
      setMilestoneForm({ title: "", description: "", due_date: "" });
    },
  });

  const completeMilestone = useMutation({
    mutationFn: (milestoneId: string) =>
      api.put(`/milestones/${milestoneId}`, { status: "completed" }).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["milestones", id] }),
  });

  const deleteMilestone = useMutation({
    mutationFn: (milestoneId: string) =>
      api.delete(`/milestones/${milestoneId}`).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["milestones", id] }),
  });

  if (projectLoading) return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <Header title="Loading..." />
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Loader2 size={24} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  if (!project) return null;

  const completedMilestones = milestones.filter((m: Milestone) => m.status === "completed").length;
  const milestoneProgress = milestones.length > 0 ? Math.round((completedMilestones / milestones.length) * 100) : 0;

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header
          title={project.title}
          subtitle={`Client: ${project.client_name}`}
        />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Back + actions */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
          >
            <Link href="/projects" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>
              <ArrowLeft size={14} /> Semua Projects
            </Link>
            <div style={{ display: "flex", gap: 8 }}>
              <Link href={`/projects/${id}/knowledge`}>
                <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  <BookOpen size={13} /> Knowledge Base
                </motion.button>
              </Link>
              <Link href={`/projects/${id}/demo`}>
                <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  <Sparkles size={13} /> Demo Planner
                </motion.button>
              </Link>
              <Link href={`/assistant?project=${id}`}>
                <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  <MessageSquare size={13} /> AI Assistant
                </motion.button>
              </Link>
              <Link href={`/proposals?project=${id}`}>
                <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  <FileText size={13} /> Proposal
                </motion.button>
              </Link>
              <Link href={`/call?project=${id}`}>
                <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  className="btn-primary" style={{ fontSize: 12 }}>
                  <Phone size={13} /> Start Call
                </motion.button>
              </Link>
            </div>
          </motion.div>

          {/* Top info row */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            style={{ display: "grid", gridTemplateColumns: "1fr 200px", gap: 16 }}
          >
            {/* Project info card */}
            <div className="card" style={{ padding: 24 }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 16 }}>
                <div>
                  <h2 style={{ fontSize: 20, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.5px" }}>{project.title}</h2>
                  <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>{project.client_name}</p>
                </div>
                <span style={{
                  fontSize: 11, fontWeight: 700,
                  background: project.status === "active" ? "#dcfce7" : "#eef2ff",
                  color: project.status === "active" ? "#16a34a" : "#6366f1",
                  padding: "4px 12px", borderRadius: 99,
                }}>
                  {project.status === "active" ? "Active" : project.status}
                </span>
              </div>

              {project.description && (
                <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 16 }}>
                  {project.description}
                </p>
              )}

              {project.tech_stack?.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
                  {project.tech_stack.map((t: string) => (
                    <span key={t} className="badge badge-indigo">{t}</span>
                  ))}
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                {project.rate && (
                  <div>
                    <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Rate</p>
                    <p style={{ fontSize: 18, fontWeight: 800, color: "var(--text-primary)", marginTop: 4 }}>
                      {project.currency === "USD" ? "$" : ""}{project.rate}
                      <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500 }}> {project.currency}</span>
                    </p>
                  </div>
                )}
                {project.deadline && (
                  <div>
                    <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Deadline</p>
                    <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginTop: 4 }}>{formatDate(project.deadline)}</p>
                  </div>
                )}
                <div>
                  <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Milestone</p>
                  <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginTop: 4 }}>
                    {completedMilestones}/{milestones.length}
                    <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500 }}> selesai</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Health Score card */}
            <div className="card" style={{ padding: 24, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Health Score</p>
              <HealthArc score={project.health_score} />
              <div style={{ width: "100%", borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Progress Milestone</p>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ flex: 1, height: 5, background: "#f1f5f9", borderRadius: 99, overflow: "hidden" }}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${milestoneProgress}%` }}
                      transition={{ duration: 0.8, delay: 0.3 }}
                      style={{ height: "100%", background: "var(--indigo)", borderRadius: 99 }}
                    />
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--indigo)" }}>{milestoneProgress}%</span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Tabs */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <div style={{ display: "flex", gap: 2, background: "var(--card-bg)", borderRadius: 12, padding: 4, border: "1px solid var(--border)", width: "fit-content", marginBottom: 16 }}>
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    style={{
                      display: "flex", alignItems: "center", gap: 6,
                      padding: "7px 16px", borderRadius: 9, border: "none", cursor: "pointer",
                      fontSize: 12, fontWeight: 600,
                      background: isActive ? "var(--indigo)" : "transparent",
                      color: isActive ? "white" : "var(--text-secondary)",
                      transition: "all 0.15s",
                    }}
                  >
                    <Icon size={13} />
                    {tab.label}
                    {tab.key === "warnings" && warnings.length > 0 && (
                      <span style={{ background: isActive ? "rgba(255,255,255,0.25)" : "#fee2e2", color: isActive ? "white" : "#dc2626", fontSize: 10, padding: "0 5px", borderRadius: 99, fontWeight: 700 }}>
                        {warnings.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab content */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                {activeTab === "overview" && (
                  <div className="card" style={{ padding: 24 }}>
                    <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 16 }}>Notes</h3>
                    {project.notes ? (
                      <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>{project.notes}</p>
                    ) : (
                      <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Belum ada notes untuk project ini.</p>
                    )}
                  </div>
                )}

                {activeTab === "milestones" && (
                  <div className="card" style={{ padding: 24 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                      <h3 style={{ fontSize: 14, fontWeight: 700 }}>Milestones</h3>
                      <motion.button
                        onClick={() => setShowMilestoneForm(!showMilestoneForm)}
                        whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                        className="btn-primary" style={{ fontSize: 12 }}
                      >
                        <Plus size={13} /> Tambah Milestone
                      </motion.button>
                    </div>

                    <AnimatePresence>
                      {showMilestoneForm && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          style={{ overflow: "hidden", marginBottom: 16 }}
                        >
                          <div style={{ background: "#f8fafc", borderRadius: 12, padding: 16, border: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 10 }}>
                            <input
                              placeholder="Nama milestone..."
                              value={milestoneForm.title}
                              onChange={(e) => setMilestoneForm({ ...milestoneForm, title: e.target.value })}
                              style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", background: "white" }}
                            />
                            <input
                              placeholder="Deskripsi (opsional)"
                              value={milestoneForm.description}
                              onChange={(e) => setMilestoneForm({ ...milestoneForm, description: e.target.value })}
                              style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", background: "white" }}
                            />
                            <input
                              type="date"
                              value={milestoneForm.due_date}
                              onChange={(e) => setMilestoneForm({ ...milestoneForm, due_date: e.target.value })}
                              style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", background: "white" }}
                            />
                            <div style={{ display: "flex", gap: 8 }}>
                              <motion.button
                                onClick={() => createMilestone.mutate(milestoneForm)}
                                disabled={!milestoneForm.title || !milestoneForm.due_date || createMilestone.isPending}
                                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                className="btn-primary" style={{ fontSize: 12 }}
                              >
                                {createMilestone.isPending ? <Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> : <Plus size={13} />}
                                Simpan
                              </motion.button>
                              <button
                                onClick={() => setShowMilestoneForm(false)}
                                style={{ padding: "7px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, color: "var(--text-secondary)" }}
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {milestones.length === 0 ? (
                      <div style={{ textAlign: "center", padding: "32px 0" }}>
                        <Target size={32} color="var(--text-muted)" style={{ opacity: 0.3, display: "block", margin: "0 auto 12px" }} />
                        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Belum ada milestone. Tambahkan untuk tracking progress.</p>
                      </div>
                    ) : (
                      milestones.map((m: Milestone) => (
                        <MilestoneRow
                          key={m.id}
                          milestone={m}
                          onComplete={(mid) => completeMilestone.mutate(mid)}
                          onDelete={(mid) => deleteMilestone.mutate(mid)}
                        />
                      ))
                    )}
                  </div>
                )}

                {activeTab === "warnings" && (
                  <div className="card" style={{ padding: 24 }}>
                    <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 16 }}>Warning History</h3>
                    {warnings.length === 0 ? (
                      <div style={{ textAlign: "center", padding: "32px 0" }}>
                        <CheckCircle size={32} color="#22c55e" style={{ opacity: 0.4, display: "block", margin: "0 auto 12px" }} />
                        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Tidak ada warning terdeteksi. Project ini berjalan baik!</p>
                      </div>
                    ) : (
                      warnings.map((w: Warning) => <WarningCard key={w.id} warning={w} />)
                    )}
                  </div>
                )}

                {activeTab === "history" && (
                  <div className="card" style={{ padding: 24 }}>
                    <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 16 }}>Call History</h3>
                    {callSessions.length === 0 ? (
                      <div style={{ textAlign: "center", padding: "32px 0" }}>
                        <Phone size={32} color="var(--text-muted)" style={{ opacity: 0.3, display: "block", margin: "0 auto 12px" }} />
                        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Belum ada call session untuk project ini.</p>
                        <Link href={`/call?project=${id}`}>
                          <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className="btn-primary" style={{ marginTop: 16, fontSize: 12 }}>
                            <Phone size={13} /> Mulai Call Pertama
                          </motion.button>
                        </Link>
                      </div>
                    ) : (
                      callSessions.map((s: Record<string, unknown>, i: number) => (
                        <div key={s.id as string} style={{
                          padding: "14px 0", borderBottom: i < callSessions.length - 1 ? "1px solid #f1f5f9" : "none",
                          display: "flex", alignItems: "flex-start", gap: 14,
                        }}>
                          <div style={{ width: 36, height: 36, borderRadius: 10, background: "#eef2ff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                            <Phone size={15} color="var(--indigo)" />
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                              <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>
                                {formatDate(s.started_at as string)}
                              </p>
                              <span style={{
                                fontSize: 10, fontWeight: 700,
                                background: s.status === "completed" ? "#dcfce7" : "#fee2e2",
                                color: s.status === "completed" ? "#16a34a" : "#dc2626",
                                padding: "2px 8px", borderRadius: 99,
                              }}>
                                {s.status as string}
                              </span>
                            </div>
                            {s.summary != null && (
                              <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>{String(s.summary)}</p>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === "import" && (
                  <div className="card" style={{ padding: 24 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
                      <h3 style={{ fontSize: 14, fontWeight: 700 }}>Import Conversation</h3>
                    </div>
                    <div style={{ background: "#f0f4ff", borderRadius: 12, padding: "14px 18px", marginBottom: 16, border: "1px solid #c7d2fe" }}>
                      <p style={{ fontSize: 12, color: "#4338ca", lineHeight: 1.6 }}>
                        Import obrolan dari ChatGPT, Claude, Gemini, atau AI lain yang berkaitan dengan project ini.
                        AI akan mengekstrak insight penting dan menyimpannya sebagai memory.
                      </p>
                    </div>
                    <Link href={`/import?project=${id}`}>
                      <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="btn-primary">
                        <Upload size={14} /> Import Conversation
                      </motion.button>
                    </Link>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
