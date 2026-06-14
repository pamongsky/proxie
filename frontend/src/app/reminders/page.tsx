"use client";

import { motion } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import Link from "next/link";
import {
  Bell, Phone, Clock, AlertCircle, CheckCircle,
  Calendar, ArrowRight, Loader2, FolderKanban, TrendingDown,
} from "lucide-react";

interface Project {
  id: string;
  title: string;
  client_name: string;
  status: string;
  health_score: number;
  last_contact_at?: string;
  deadline?: string;
}

function daysDiff(dateStr: string | null | undefined): number {
  if (!dateStr) return 999;
  const diff = (Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24);
  return Math.floor(diff);
}

function daysUntil(dateStr: string | null | undefined): number {
  if (!dateStr) return 999;
  const diff = (new Date(dateStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  return Math.floor(diff);
}

function UrgencyBadge({ days }: { days: number }) {
  if (days > 14) return <span style={{ fontSize: 11, fontWeight: 700, color: "#22c55e", background: "#dcfce7", padding: "2px 10px", borderRadius: 99 }}>Low</span>;
  if (days > 7) return <span style={{ fontSize: 11, fontWeight: 700, color: "#f59e0b", background: "#fef3c7", padding: "2px 10px", borderRadius: 99 }}>Medium</span>;
  if (days > 3) return <span style={{ fontSize: 11, fontWeight: 700, color: "#f97316", background: "#fff7ed", padding: "2px 10px", borderRadius: 99 }}>High</span>;
  return <span style={{ fontSize: 11, fontWeight: 700, color: "#ef4444", background: "#fee2e2", padding: "2px 10px", borderRadius: 99 }}>Urgent!</span>;
}

export default function RemindersPage() {
  const { data: projects = [], isLoading } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const activeProjects = projects.filter((p: Project) => p.status === "active");

  // Sort by longest since last contact
  const reminders = activeProjects
    .map((p: Project) => ({
      ...p,
      daysSinceContact: daysDiff(p.last_contact_at),
      daysUntilDeadline: daysUntil(p.deadline),
    }))
    .sort((a, b) => b.daysSinceContact - a.daysSinceContact);

  const overdue = reminders.filter((r) => r.daysSinceContact >= 14);
  const moderate = reminders.filter((r) => r.daysSinceContact >= 7 && r.daysSinceContact < 14);
  const fresh = reminders.filter((r) => r.daysSinceContact < 7);

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Reminders" subtitle="Project yang perlu follow-up berdasarkan kontak terakhir" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Stats */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
            {[
              { label: "Total Active Projects", value: activeProjects.length, color: "#6366f1", bg: "#eef2ff", icon: FolderKanban },
              { label: "Perlu Follow-up Segera", value: overdue.length, color: "#ef4444", bg: "#fee2e2", icon: AlertCircle },
              { label: "Follow-up Moderate", value: moderate.length, color: "#f59e0b", bg: "#fef3c7", icon: Clock },
              { label: "Masih Terhubung", value: fresh.length, color: "#22c55e", bg: "#dcfce7", icon: CheckCircle },
            ].map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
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

          {isLoading ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 60 }}>
              <Loader2 size={22} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
            </div>
          ) : activeProjects.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="card"
              style={{ padding: "60px 24px", textAlign: "center" }}
            >
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "#fef3c7", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                <Bell size={24} color="#f59e0b" />
              </div>
              <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>Belum ada project aktif</p>
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16 }}>Buat project dan set statusnya ke "active" untuk mendapatkan reminder.</p>
              <Link href="/projects">
                <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className="btn-primary">
                  <FolderKanban size={13} /> Buat Project
                </motion.button>
              </Link>
            </motion.div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

              {/* Urgent section */}
              {overdue.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                    <AlertCircle size={16} color="#ef4444" />
                    <p style={{ fontSize: 13, fontWeight: 800, color: "#ef4444" }}>Perlu Follow-up Segera — 14+ hari tidak ada kontak</p>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#ef4444", background: "#fee2e2", padding: "2px 8px", borderRadius: 99 }}>{overdue.length}</span>
                  </div>
                  <div className="card" style={{ overflow: "hidden" }}>
                    {overdue.map((p, i) => (
                      <ReminderRow key={p.id} project={p} index={i} isLast={i === overdue.length - 1} urgency="high" />
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Moderate section */}
              {moderate.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                    <Clock size={16} color="#f59e0b" />
                    <p style={{ fontSize: 13, fontWeight: 800, color: "#f59e0b" }}>Moderate — 7-14 hari tidak ada kontak</p>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#f59e0b", background: "#fef3c7", padding: "2px 8px", borderRadius: 99 }}>{moderate.length}</span>
                  </div>
                  <div className="card" style={{ overflow: "hidden" }}>
                    {moderate.map((p, i) => (
                      <ReminderRow key={p.id} project={p} index={i} isLast={i === moderate.length - 1} urgency="medium" />
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Fresh section */}
              {fresh.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                    <CheckCircle size={16} color="#22c55e" />
                    <p style={{ fontSize: 13, fontWeight: 800, color: "#22c55e" }}>Terkini — kontak dalam 7 hari</p>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#22c55e", background: "#dcfce7", padding: "2px 8px", borderRadius: 99 }}>{fresh.length}</span>
                  </div>
                  <div className="card" style={{ overflow: "hidden" }}>
                    {fresh.map((p, i) => (
                      <ReminderRow key={p.id} project={p} index={i} isLast={i === fresh.length - 1} urgency="low" />
                    ))}
                  </div>
                </motion.div>
              )}
            </div>
          )}
        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function ReminderRow({ project, index, isLast, urgency }: {
  project: Project & { daysSinceContact: number; daysUntilDeadline: number };
  index: number;
  isLast: boolean;
  urgency: "high" | "medium" | "low";
}) {
  const urgencyColors = {
    high: "#ef4444",
    medium: "#f59e0b",
    low: "#22c55e",
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.05 }}
      style={{
        display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr 140px",
        alignItems: "center", padding: "14px 20px",
        borderBottom: isLast ? "none" : "1px solid #f1f5f9",
        transition: "background 0.12s",
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = "#f8fafc")}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      {/* Project */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{
          width: 8, height: 8, borderRadius: "50%",
          background: urgencyColors[urgency], flexShrink: 0,
        }} />
        <div>
          <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{project.title}</p>
          <p style={{ fontSize: 11, color: "var(--text-muted)" }}>{project.client_name}</p>
        </div>
      </div>

      {/* Last contact */}
      <div>
        <p style={{ fontSize: 12, fontWeight: 700, color: project.daysSinceContact > 14 ? "#ef4444" : project.daysSinceContact > 7 ? "#f59e0b" : "var(--text-secondary)" }}>
          {project.daysSinceContact === 999
            ? "Belum pernah"
            : project.daysSinceContact === 0
              ? "Hari ini"
              : `${project.daysSinceContact}h lalu`}
        </p>
        <p style={{ fontSize: 10, color: "var(--text-muted)" }}>Kontak terakhir</p>
      </div>

      {/* Deadline */}
      <div>
        {project.deadline ? (
          <>
            <p style={{ fontSize: 12, fontWeight: 700, color: project.daysUntilDeadline < 7 ? "#ef4444" : "var(--text-secondary)" }}>
              {project.daysUntilDeadline < 0 ? "Overdue!" : `${project.daysUntilDeadline}h lagi`}
            </p>
            <p style={{ fontSize: 10, color: "var(--text-muted)" }}>{formatDate(project.deadline)}</p>
          </>
        ) : (
          <p style={{ fontSize: 12, color: "var(--text-muted)" }}>—</p>
        )}
      </div>

      {/* Health */}
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div style={{ flex: 1, height: 5, background: "#f1f5f9", borderRadius: 99, overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${project.health_score}%`, background: project.health_score >= 80 ? "#22c55e" : project.health_score >= 50 ? "#f59e0b" : "#ef4444", borderRadius: 99 }} />
        </div>
        <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", width: 28 }}>{project.health_score}</span>
      </div>

      {/* Actions */}
      <div style={{ display: "flex", gap: 6 }}>
        <Link href={`/assistant?project=${project.id}`}>
          <motion.button
            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            style={{ display: "flex", alignItems: "center", gap: 5, border: "1px solid var(--border)", borderRadius: 8, padding: "5px 10px", background: "white", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)" }}
          >
            Draft Email
          </motion.button>
        </Link>
        <Link href={`/call?project=${project.id}`}>
          <motion.button
            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            style={{ display: "flex", alignItems: "center", gap: 4, border: "none", borderRadius: 8, padding: "5px 10px", background: urgencyColors[urgency], cursor: "pointer", fontSize: 11, fontWeight: 700, color: "white" }}
          >
            <Phone size={11} /> Call
          </motion.button>
        </Link>
      </div>
    </motion.div>
  );
}
