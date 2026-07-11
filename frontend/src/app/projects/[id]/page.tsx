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
  Trash2, Activity, Target, BookOpen, Sparkles, Timer, Paperclip, Download, File as FileIcon, Pencil, X, Code2,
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

type TabKey = "overview" | "milestones" | "warnings" | "history" | "files" | "import";

const TABS: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: "overview", label: "Overview", icon: Activity },
  { key: "milestones", label: "Milestones", icon: Target },
  { key: "warnings", label: "Warning History", icon: AlertTriangle },
  { key: "history", label: "Call History", icon: Phone },
  { key: "files", label: "Files", icon: Paperclip },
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
  const [fileUploading, setFileUploading] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, string | number | string[] | null>>({});
  const [reAnalyzedFields, setReAnalyzedFields] = useState<string[]>([]);
  const [reAnalyzeSuccess, setReAnalyzeSuccess] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [showStatusDropdown, setShowStatusDropdown] = useState(false);

  const STATUS_OPTIONS = [
    { value: "active", label: "Active", color: "#16a34a", bg: "#dcfce7" },
    { value: "on_hold", label: "On Hold", color: "#d97706", bg: "#fef3c7" },
    { value: "completed", label: "Completed", color: "#6366f1", bg: "#eef2ff" },
    { value: "cancelled", label: "Cancelled", color: "#dc2626", bg: "#fee2e2" },
  ];

  const quickStatusMutation = useMutation({
    mutationFn: (newStatus: string) => api.put(`/projects/${id}`, { status: newStatus }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setShowStatusDropdown(false);
    },
  });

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

  const { data: projectFiles = [], refetch: refetchFiles } = useQuery({
    queryKey: ["files", id],
    queryFn: () => api.get(`/files/${id}`).then((r) => r.data),
    enabled: activeTab === "files" && !!id,
  });

  const reAnalyzeMutation = useMutation({
    mutationFn: (text: string) => api.post("/projects/analyze", { raw_input: text }).then((r) => r.data),
    onSuccess: (data) => {
      const changed: string[] = [];
      setEditForm((prev) => {
        const next = { ...prev };
        const fieldMap: Record<string, unknown> = {
          title: data.title,
          client_name: data.client_name,
          description: data.description,
          tech_stack: data.tech_stack,
          rate: data.rate,
          currency: data.currency,
          deadline: data.deadline ? new Date(data.deadline).toISOString().split("T")[0] : null,
          notes: data.notes,
        };
        for (const [key, val] of Object.entries(fieldMap)) {
          if (val !== null && val !== undefined && val !== "" && JSON.stringify(val) !== JSON.stringify(prev[key])) {
            next[key] = val as string | number | string[];
            changed.push(key);
          }
        }
        return next;
      });
      setReAnalyzedFields(changed);
      setReAnalyzeSuccess(true);
      setTimeout(() => setReAnalyzeSuccess(false), 5000);
    },
  });

  const updateProject = useMutation({
    mutationFn: (data: Record<string, string | number | string[] | null>) => {
      const cleaned: Record<string, string | number | string[] | null> = {};
      for (const [k, v] of Object.entries(data)) {
        if (v === "" || v === null || v === undefined) {
          cleaned[k] = null;
        } else {
          cleaned[k] = v;
        }
      }
      return api.put(`/projects/${id}`, cleaned).then((r) => r.data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setShowEditModal(false);
    },
    onError: () => {
      setUploadError("Gagal menyimpan perubahan project. Coba lagi.");
    },
  });

  const openEditModal = () => {
    setEditForm({
      title: project.title || "",
      client_name: project.client_name || "",
      description: project.description || "",
      tech_stack: project.tech_stack || [],
      rate: project.rate || "",
      currency: project.currency || "USD",
      deadline: project.deadline ? new Date(project.deadline).toISOString().split("T")[0] : "",
      notes: project.notes || "",
      status: project.status || "active",
    });
    setShowEditModal(true);
  };

  const createMilestone = useMutation({
    mutationFn: (data: typeof milestoneForm) =>
      api.post(`/milestones/${id}`, data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["milestones", id] });
      setShowMilestoneForm(false);
      setMilestoneForm({ title: "", description: "", due_date: "" });
    },
    onError: () => setUploadError("Gagal membuat milestone. Coba lagi."),
  });

  const completeMilestone = useMutation({
    mutationFn: (milestoneId: string) =>
      api.put(`/milestones/${milestoneId}`, { status: "completed" }).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["milestones", id] }),
    onError: () => setUploadError("Gagal update milestone. Coba lagi."),
  });

  const deleteMilestone = useMutation({
    mutationFn: (milestoneId: string) =>
      api.delete(`/milestones/${milestoneId}`).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["milestones", id] }),
    onError: () => setUploadError("Gagal hapus milestone. Coba lagi."),
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Client-side validation sebelum kirim ke backend
    const ALLOWED = ["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","text/plain","text/csv","image/png","image/jpeg","image/webp","application/zip"];
    if (!ALLOWED.includes(file.type)) {
      setUploadError(`Tipe file tidak didukung: ${file.type || "unknown"}. Gunakan PDF, Word, Excel, TXT, CSV, gambar, atau ZIP.`);
      e.target.value = "";
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setUploadError(`File terlalu besar (${(file.size / 1024 / 1024).toFixed(1)} MB). Maksimal 20 MB.`);
      e.target.value = "";
      return;
    }

    setUploadError(null);
    setFileUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      await api.post(`/files/${id}`, formData, { headers: { "Content-Type": "multipart/form-data" } });
      refetchFiles();
    } catch (err: unknown) {
      const msg = (err as {response?: {data?: {detail?: string}}})?.response?.data?.detail || "Gagal upload file. Coba lagi.";
      setUploadError(msg);
    } finally {
      setFileUploading(false);
      e.target.value = "";
    }
  };

  const handleFileDelete = async (fileId: string) => {
    try {
      await api.delete(`/files/${id}/${fileId}`);
      refetchFiles();
    } catch {
      setUploadError("Gagal menghapus file. Coba lagi.");
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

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
              <Link href={`/projects/${id}/codebase`}>
                <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  <Code2 size={13} /> Codebase
                </motion.button>
              </Link>
              <Link href={`/projects/${id}/deadline`}>
                <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  <Timer size={13} /> Deadline Simulator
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
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {/* Quick status dropdown */}
                  <div style={{ position: "relative" }}>
                    {(() => {
                      const s = STATUS_OPTIONS.find(o => o.value === project.status) || STATUS_OPTIONS[0];
                      return (
                        <button
                          onClick={() => setShowStatusDropdown(!showStatusDropdown)}
                          style={{
                            fontSize: 11, fontWeight: 700,
                            background: s.bg, color: s.color,
                            padding: "4px 10px 4px 12px", borderRadius: 99,
                            border: "none", cursor: "pointer",
                            display: "flex", alignItems: "center", gap: 4,
                            transition: "opacity 0.15s",
                          }}
                        >
                          {s.label}
                          <span style={{ fontSize: 9 }}>▼</span>
                        </button>
                      );
                    })()}
                    <AnimatePresence>
                      {showStatusDropdown && (
                        <motion.div
                          initial={{ opacity: 0, y: -6, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -6, scale: 0.95 }}
                          transition={{ duration: 0.12 }}
                          style={{
                            position: "absolute", top: "calc(100% + 6px)", left: 0,
                            background: "white", borderRadius: 12, padding: 6,
                            border: "1px solid var(--border)", zIndex: 100,
                            boxShadow: "0 8px 24px rgba(0,0,0,0.12)", minWidth: 140,
                          }}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              onClick={() => quickStatusMutation.mutate(opt.value)}
                              disabled={opt.value === project.status || quickStatusMutation.isPending}
                              style={{
                                width: "100%", display: "flex", alignItems: "center", gap: 8,
                                padding: "7px 10px", borderRadius: 8, border: "none",
                                background: opt.value === project.status ? opt.bg : "transparent",
                                cursor: opt.value === project.status ? "default" : "pointer",
                                fontSize: 12, fontWeight: 600, color: opt.color,
                                transition: "background 0.1s",
                                opacity: opt.value === project.status ? 0.7 : 1,
                              }}
                              onMouseEnter={(e) => { if (opt.value !== project.status) e.currentTarget.style.background = opt.bg; }}
                              onMouseLeave={(e) => { if (opt.value !== project.status) e.currentTarget.style.background = "transparent"; }}
                            >
                              {quickStatusMutation.isPending && opt.value !== project.status ? (
                                <Loader2 size={11} style={{ animation: "spin 1s linear infinite" }} />
                              ) : (
                                <span style={{ width: 8, height: 8, borderRadius: "50%", background: opt.color, flexShrink: 0, display: "inline-block" }} />
                              )}
                              {opt.label}
                              {opt.value === project.status && <span style={{ marginLeft: "auto", fontSize: 10 }}>✓</span>}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                    {/* Click outside handler */}
                    {showStatusDropdown && (
                      <div
                        style={{ position: "fixed", inset: 0, zIndex: 99 }}
                        onClick={() => setShowStatusDropdown(false)}
                      />
                    )}
                  </div>
                  <button onClick={openEditModal} style={{ border: "none", background: "#f1f5f9", borderRadius: 8, cursor: "pointer", padding: "6px 8px", display: "flex", alignItems: "center" }}>
                    <Pencil size={13} color="var(--text-secondary)" />
                  </button>
                </div>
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

                {activeTab === "files" && (
                  <div className="card" style={{ padding: 24 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                      <h3 style={{ fontSize: 14, fontWeight: 700 }}>Files</h3>
                      <label style={{ cursor: "pointer" }}>
                        <input type="file" style={{ display: "none" }} onChange={handleFileUpload} accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.webp,.zip" />
                        <motion.div
                          whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                          className="btn-primary"
                          style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, padding: "7px 14px", borderRadius: 10, cursor: "pointer" }}
                        >
                          {fileUploading ? <Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> : <Upload size={13} />}
                          {fileUploading ? "Uploading..." : "Upload File"}
                        </motion.div>
                      </label>
                    </div>

                    {/* Error banner */}
                    <AnimatePresence>
                      {uploadError && (
                        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                          style={{ background: "#fff5f5", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 14px", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
                          <AlertTriangle size={14} color="#ef4444" style={{ flexShrink: 0 }} />
                          <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>{uploadError}</span>
                          <button onClick={() => setUploadError(null)} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2 }}>
                            <X size={13} color="#dc2626" />
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div style={{ background: "#f0f4ff", borderRadius: 10, padding: "10px 14px", marginBottom: 16, border: "1px solid #c7d2fe" }}>
                      <p style={{ fontSize: 12, color: "#4338ca" }}>PDF, Word, Excel, TXT, CSV, gambar, ZIP — maks 20 MB</p>
                    </div>

                    {projectFiles.length === 0 ? (
                      <div style={{ textAlign: "center", padding: "32px 0" }}>
                        <Paperclip size={32} color="var(--text-muted)" style={{ opacity: 0.3, display: "block", margin: "0 auto 12px" }} />
                        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Belum ada file yang diupload untuk project ini.</p>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                        {(projectFiles as Record<string, unknown>[]).map((f, i) => (
                          <div
                            key={f.id as string}
                            style={{
                              display: "flex", alignItems: "center", gap: 12, padding: "12px 0",
                              borderBottom: i < projectFiles.length - 1 ? "1px solid #f1f5f9" : "none",
                            }}
                          >
                            <div style={{ width: 36, height: 36, borderRadius: 8, background: "#eef2ff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                              <FileIcon size={16} color="var(--indigo)" />
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {f.name as string}
                              </p>
                              <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                                {formatFileSize(f.file_size as number)}
                              </p>
                            </div>
                            <a href={f.file_url as string} target="_blank" rel="noopener noreferrer">
                              <button style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                <Download size={13} color="var(--text-muted)" />
                              </button>
                            </a>
                            <button
                              onClick={() => handleFileDelete(f.id as string)}
                              style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid #fca5a5", background: "#fff5f5", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                            >
                              <Trash2 size={13} color="#ef4444" />
                            </button>
                          </div>
                        ))}
                      </div>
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
      {/* Edit Project Modal */}
      <AnimatePresence>
        {showEditModal && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 24 }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 20 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              style={{ width: "100%", maxWidth: 560, background: "var(--card-bg)", borderRadius: 20, border: "1px solid var(--border)", boxShadow: "0 24px 64px rgba(0,0,0,0.18)", overflow: "hidden", maxHeight: "90vh", display: "flex", flexDirection: "column" }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
                <div>
                  <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Edit Project</p>
                  <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>Edit manual atau re-analisis AI dari deskripsi</p>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <motion.button
                    onClick={() => reAnalyzeMutation.mutate(editForm.description as string || "")}
                    disabled={reAnalyzeMutation.isPending || !editForm.description}
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, border: "1px solid var(--indigo)", background: "var(--indigo-light)", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--indigo)" }}
                  >
                    {reAnalyzeMutation.isPending ? <><Loader2 size={12} style={{ animation: "spin 1s linear infinite" }} /> Menganalisis...</> : <><Sparkles size={12} /> Re-analisis AI</>}
                  </motion.button>
                  <button onClick={() => { setShowEditModal(false); setReAnalyzedFields([]); setReAnalyzeSuccess(false); }} style={{ border: "none", background: "#f1f5f9", borderRadius: 8, cursor: "pointer", padding: 7, display: "flex" }}>
                    <X size={14} color="var(--text-secondary)" />
                  </button>
                </div>
              </div>
              <div style={{ padding: 24, overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 12 }}>

                {/* Re-analyze success banner */}
                <AnimatePresence>
                  {reAnalyzeSuccess && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                      style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 10, padding: "12px 16px" }}
                    >
                      <p style={{ fontSize: 13, fontWeight: 700, color: "#15803d", marginBottom: 4 }}>✓ AI selesai menganalisis</p>
                      {reAnalyzedFields.length > 0 ? (
                        <p style={{ fontSize: 12, color: "#166534" }}>
                          Field yang diupdate: <strong>{reAnalyzedFields.map(f => ({ title: "Nama Project", client_name: "Nama Client", description: "Deskripsi", tech_stack: "Tech Stack", rate: "Rate", currency: "Mata Uang", deadline: "Deadline", notes: "Notes" }[f] || f)).join(", ")}</strong>. Periksa dan klik Simpan jika sudah sesuai.
                        </p>
                      ) : (
                        <p style={{ fontSize: 12, color: "#166534" }}>Tidak ada perubahan — data sudah akurat.</p>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Re-analyze loading overlay info */}
                {reAnalyzeMutation.isPending && (
                  <div style={{ background: "#eef2ff", border: "1px solid #c7d2fe", borderRadius: 10, padding: "12px 16px", display: "flex", alignItems: "center", gap: 10 }}>
                    <Loader2 size={14} color="var(--indigo)" style={{ animation: "spin 1s linear infinite", flexShrink: 0 }} />
                    <p style={{ fontSize: 12, color: "#4338ca" }}>AI sedang membaca deskripsi dan mengekstrak data project... Harap tunggu.</p>
                  </div>
                )}

                {[
                  { label: "Nama Project", key: "title", type: "text" },
                  { label: "Nama Client", key: "client_name", type: "text" },
                  { label: "Deskripsi", key: "description", type: "textarea" },
                  { label: "Tech Stack (pisah koma)", key: "tech_stack", type: "tech" },
                  { label: "Rate", key: "rate", type: "number" },
                  { label: "Mata Uang", key: "currency", type: "text" },
                  { label: "Deadline", key: "deadline", type: "date" },
                  { label: "Status", key: "status", type: "select" },
                  { label: "Notes", key: "notes", type: "textarea" },
                ].map((field) => {
                  const isChanged = reAnalyzedFields.includes(field.key);
                  const inputStyle = {
                    width: "100%",
                    border: `1px solid ${isChanged ? "#86efac" : "var(--border)"}`,
                    borderRadius: 8, padding: "8px 12px", fontSize: 13,
                    color: "var(--text-primary)",
                    background: isChanged ? "#f0fdf4" : "#f8fafc",
                    outline: "none", fontFamily: "inherit", marginTop: 6,
                    boxSizing: "border-box" as const,
                    transition: "border-color 0.2s, background 0.2s",
                  };
                  return (
                    <div key={field.key}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: isChanged ? "#15803d" : "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{field.label}</label>
                        {isChanged && <span style={{ fontSize: 10, fontWeight: 700, background: "#dcfce7", color: "#15803d", padding: "1px 6px", borderRadius: 99 }}>diupdate AI</span>}
                      </div>
                      {field.type === "textarea" ? (
                        <textarea value={(editForm[field.key] as string) || ""} onChange={(e) => { setEditForm({ ...editForm, [field.key]: e.target.value }); setReAnalyzedFields(prev => prev.filter(f => f !== field.key)); }} style={{ ...inputStyle, minHeight: 80, resize: "vertical", lineHeight: 1.5 }} />
                      ) : field.type === "tech" ? (
                        <input type="text" value={(editForm.tech_stack as string[] || []).join(", ")} onChange={(e) => { setEditForm({ ...editForm, tech_stack: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) }); setReAnalyzedFields(prev => prev.filter(f => f !== field.key)); }} style={inputStyle} />
                      ) : field.type === "select" ? (
                        <select value={(editForm[field.key] as string) || ""} onChange={(e) => { setEditForm({ ...editForm, [field.key]: e.target.value }); setReAnalyzedFields(prev => prev.filter(f => f !== field.key)); }} style={inputStyle}>
                          <option value="active">Active</option>
                          <option value="on_hold">On Hold</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      ) : (
                        <input type={field.type} value={(editForm[field.key] as string | number) || ""} onChange={(e) => { setEditForm({ ...editForm, [field.key]: field.type === "number" ? Number(e.target.value) : e.target.value }); setReAnalyzedFields(prev => prev.filter(f => f !== field.key)); }} style={inputStyle} />
                      )}
                    </div>
                  );
                })}
                <motion.button
                  onClick={() => updateProject.mutate(editForm)}
                  disabled={updateProject.isPending || reAnalyzeMutation.isPending}
                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                  className="btn-primary" style={{ justifyContent: "center", marginTop: 8 }}
                >
                  {updateProject.isPending ? <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> Menyimpan...</> : updateProject.isSuccess ? "✓ Tersimpan!" : "Simpan Perubahan"}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
