"use client";

import { motion } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import {
  Phone, FolderKanban, Brain, Clock, ArrowRight, Activity,
  Zap, MessageSquare, AlertTriangle, Calendar, CheckCircle,
} from "lucide-react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";

interface Project {
  id: string;
  title: string;
  client_name: string;
  status: string;
  health_score: number;
  deadline?: string;
  updated_at: string;
}

interface CallSession {
  id: string;
  project_id: string;
  status: string;
  started_at: string;
}

interface BrainData {
  identity_text?: string;
  persona_rules?: string[];
  donts?: string[];
  communication_style?: string;
}

function StatCard({
  label, value, icon: Icon, iconBg, iconColor, href, delay = 0, loading = false,
}: {
  label: string; value: string | number; icon: React.ElementType;
  iconBg: string; iconColor: string; href: string; delay?: number; loading?: boolean;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35 }}>
      <Link href={href} style={{ textDecoration: "none" }}>
        <motion.div whileHover={{ y: -3, boxShadow: "var(--shadow-md)" }} whileTap={{ scale: 0.98 }} className="card card-hover" style={{ padding: 20, cursor: "pointer" }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
            <div>
              <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</p>
              <p style={{ fontSize: 26, fontWeight: 700, color: "var(--text-primary)", marginTop: 6, letterSpacing: "-0.5px" }}>
                {loading ? <span style={{ color: "var(--text-muted)", fontSize: 20 }}>...</span> : value}
              </p>
            </div>
            <div style={{ width: 42, height: 42, borderRadius: 12, background: iconBg, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon size={18} color={iconColor} />
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 14, fontSize: 12, color: "var(--indigo)", fontWeight: 600 }}>
            <span>Lihat detail</span>
            <ArrowRight size={12} />
          </div>
        </motion.div>
      </Link>
    </motion.div>
  );
}

export default function DashboardPage() {
  const { data: projects = [], isLoading: projectsLoading } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const { data: brain, isLoading: brainLoading } = useQuery<BrainData>({
    queryKey: ["brain"],
    queryFn: () => api.get("/brain").then((r) => r.data).catch(() => null),
  });

  // Fetch total call sessions — ambil dari semua project aktif
  const { data: recentSessions = [], isLoading: sessionsLoading } = useQuery<CallSession[]>({
    queryKey: ["recentCallSessions"],
    queryFn: async () => {
      const activeProjects = projects.filter((p) => p.status === "active").slice(0, 5);
      if (activeProjects.length === 0) return [];
      const results = await Promise.allSettled(
        activeProjects.map((p) => api.get(`/call/sessions/${p.id}`).then((r) => r.data))
      );
      return results.flatMap((r) => r.status === "fulfilled" ? r.value : []);
    },
    enabled: projects.length > 0,
  });

  const activeProjects = projects.filter((p) => p.status === "active");
  const completedProjects = projects.filter((p) => p.status === "completed");

  // Upcoming deadlines — project dengan deadline dalam 7 hari ke depan
  const upcomingDeadlines = projects
    .filter((p) => {
      if (!p.deadline || p.status === "completed" || p.status === "cancelled") return false;
      const days = Math.ceil((new Date(p.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      return days >= 0 && days <= 14;
    })
    .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())
    .slice(0, 3);

  // Brain status
  const brainConfigured = brain && (
    (brain.identity_text && brain.identity_text.length > 10) ||
    (brain.persona_rules && brain.persona_rules.length > 0)
  );

  // Greeting dengan nama dari brain
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Selamat pagi" : hour < 17 ? "Selamat siang" : "Selamat malam";

  // Avg health score
  const avgHealth = projects.length
    ? Math.round(projects.reduce((s, p) => s + (p.health_score || 0), 0) / projects.length)
    : 0;

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Dashboard" subtitle="Ringkasan aktivitas kamu" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Greeting banner */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
            style={{
              background: "linear-gradient(135deg, #6366f1 0%, #4f46e5 50%, #4338ca 100%)",
              borderRadius: "var(--radius-lg)", padding: "32px 32px", minHeight: 180,
              color: "white", position: "relative", overflow: "hidden",
              boxShadow: "0 8px 32px rgba(99,102,241,0.35)",
            }}
          >
            <div style={{ position: "absolute", right: -20, top: -40, width: 200, height: 200, background: "rgba(255,255,255,0.06)", borderRadius: "50%" }} />
            <div style={{ position: "absolute", right: 80, bottom: -60, width: 160, height: 160, background: "rgba(255,255,255,0.04)", borderRadius: "50%" }} />
            <div style={{ position: "relative" }}>
              <p style={{ fontSize: 13, color: "rgba(255,255,255,0.75)", fontWeight: 500 }}>
                {greeting} 👋
              </p>
              <h2 style={{ fontSize: 24, fontWeight: 700, marginTop: 4, letterSpacing: "-0.5px" }}>
                {activeProjects.length > 0 ? `${activeProjects.length} project aktif` : "Belum ada project aktif"}
              </h2>
              <p style={{ fontSize: 13, color: "rgba(255,255,255,0.65)", marginTop: 6 }}>
                {upcomingDeadlines.length > 0
                  ? `${upcomingDeadlines.length} deadline dalam 14 hari ke depan.`
                  : "Proxie siap membantu call kamu hari ini."}
              </p>
              <Link href="/call" style={{ textDecoration: "none" }}>
                <motion.button
                  whileHover={{ scale: 1.04, backgroundColor: "#f0f4ff" }} whileTap={{ scale: 0.97 }}
                  style={{ marginTop: 18, background: "white", color: "var(--indigo)", borderRadius: 10, fontSize: 13, fontWeight: 700, padding: "9px 18px", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}
                >
                  <Phone size={14} /> Mulai Call Session
                </motion.button>
              </Link>
            </div>
          </motion.div>

          {/* Stats grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
            <StatCard label="Total Projects" value={projects.length} icon={FolderKanban} iconBg="#eef2ff" iconColor="#6366f1" href="/projects" delay={0.05} loading={projectsLoading} />
            <StatCard label="Project Aktif" value={activeProjects.length} icon={Activity} iconBg="#d1fae5" iconColor="#10b981" href="/projects" delay={0.1} loading={projectsLoading} />
            <StatCard label="Call Sessions" value={recentSessions.length} icon={Phone} iconBg="#f3e8ff" iconColor="#8b5cf6" href="/call" delay={0.15} loading={sessionsLoading} />
            <StatCard
              label="Brain Status"
              value={brainLoading ? "..." : brainConfigured ? "Configured" : "Setup Needed"}
              icon={Brain} iconBg="#fef3c7" iconColor="#f59e0b" href="/brain" delay={0.2}
              loading={brainLoading}
            />
          </div>

          {/* Second stats row */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
            {[
              { label: "Selesai", value: completedProjects.length, color: "#8b5cf6", bg: "#f3e8ff", icon: CheckCircle },
              { label: "Avg Health Score", value: `${avgHealth}%`, color: avgHealth >= 70 ? "#22c55e" : avgHealth >= 40 ? "#f59e0b" : "#ef4444", bg: avgHealth >= 70 ? "#dcfce7" : avgHealth >= 40 ? "#fef3c7" : "#fee2e2", icon: Activity },
              { label: "Upcoming Deadlines", value: upcomingDeadlines.length, color: upcomingDeadlines.length > 0 ? "#f59e0b" : "#22c55e", bg: upcomingDeadlines.length > 0 ? "#fef3c7" : "#dcfce7", icon: Calendar },
            ].map((s, i) => (
              <motion.div key={s.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.05 }} className="card" style={{ padding: "14px 18px", display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: s.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <s.icon size={16} color={s.color} />
                </div>
                <div>
                  <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</p>
                  <p style={{ fontSize: 20, fontWeight: 800, color: s.color, marginTop: 2 }}>{s.value}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Bottom row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 16 }}>
            {/* Project list */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {/* Recent projects */}
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="card">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 20px", borderBottom: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <FolderKanban size={15} color="var(--text-muted)" />
                    <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Project Terbaru</span>
                  </div>
                  <Link href="/projects" style={{ textDecoration: "none", fontSize: 12, color: "var(--indigo)", fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
                    Semua <ArrowRight size={12} />
                  </Link>
                </div>
                <div>
                  {projects.length === 0 ? (
                    <div style={{ padding: "40px 20px", textAlign: "center" }}>
                      <FolderKanban size={32} color="var(--indigo)" style={{ opacity: 0.3, display: "block", margin: "0 auto 12px" }} />
                      <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>Belum ada project</p>
                      <Link href="/projects">
                        <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className="btn-primary" style={{ marginTop: 16 }}>
                          <Zap size={13} /> Buat Project
                        </motion.button>
                      </Link>
                    </div>
                  ) : (
                    projects.slice(0, 5).map((project) => (
                      <Link key={project.id} href={`/projects/${project.id}`} style={{ textDecoration: "none" }}>
                        <motion.div
                          whileHover={{ background: "#f8fafc" }}
                          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 20px", borderBottom: "1px solid #f8fafc", cursor: "pointer" }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <div style={{ width: 34, height: 34, borderRadius: 9, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, color: "var(--indigo)", flexShrink: 0 }}>
                              {project.title.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{project.title}</p>
                              <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 1 }}>{project.client_name}</p>
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span style={{
                              fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                              background: project.status === "active" ? "#dcfce7" : project.status === "completed" ? "#eef2ff" : project.status === "on_hold" ? "#fef3c7" : "#fee2e2",
                              color: project.status === "active" ? "#16a34a" : project.status === "completed" ? "#6366f1" : project.status === "on_hold" ? "#d97706" : "#dc2626",
                            }}>
                              {project.status === "active" ? "Active" : project.status === "completed" ? "Done" : project.status === "on_hold" ? "On Hold" : "Cancelled"}
                            </span>
                            <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--text-muted)" }}>
                              <Clock size={11} />
                              {new Date(project.updated_at).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}
                            </div>
                          </div>
                        </motion.div>
                      </Link>
                    ))
                  )}
                </div>
              </motion.div>

              {/* Upcoming deadlines */}
              {upcomingDeadlines.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card">
                  <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
                    <AlertTriangle size={14} color="#f59e0b" />
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Deadline Mendekat</span>
                  </div>
                  {upcomingDeadlines.map((p) => {
                    const days = Math.ceil((new Date(p.deadline!).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                    const urgent = days <= 3;
                    return (
                      <Link key={p.id} href={`/projects/${p.id}`} style={{ textDecoration: "none" }}>
                        <motion.div
                          whileHover={{ background: "#f8fafc" }}
                          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", borderBottom: "1px solid #f8fafc", cursor: "pointer" }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <div style={{ width: 8, height: 8, borderRadius: "50%", background: urgent ? "#ef4444" : "#f59e0b", flexShrink: 0 }} />
                            <div>
                              <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{p.title}</p>
                              <p style={{ fontSize: 11, color: "var(--text-muted)" }}>{p.client_name}</p>
                            </div>
                          </div>
                          <div style={{ textAlign: "right" }}>
                            <p style={{ fontSize: 12, fontWeight: 700, color: urgent ? "#ef4444" : "#f59e0b" }}>
                              {days === 0 ? "Hari ini!" : days === 1 ? "Besok" : `${days} hari lagi`}
                            </p>
                            <p style={{ fontSize: 11, color: "var(--text-muted)" }}>{formatDate(p.deadline!)}</p>
                          </div>
                        </motion.div>
                      </Link>
                    );
                  })}
                </motion.div>
              )}
            </div>

            {/* Quick actions */}
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>Aksi Cepat</p>
              {[
                { href: "/brain", label: "Setup Brain", desc: "Atur persona AI kamu", icon: Brain, bg: "#fef3c7", color: "#f59e0b" },
                { href: "/assistant", label: "AI Assistant", desc: "Chat dengan Proxie", icon: MessageSquare, bg: "#eef2ff", color: "#6366f1" },
                { href: "/proposals", label: "Generate Proposal", desc: "Buat proposal otomatis", icon: Zap, bg: "#d1fae5", color: "#10b981" },
                { href: "/call", label: "Mulai Call", desc: "Realtime AI suggestion", icon: Phone, bg: "#f3e8ff", color: "#8b5cf6" },
              ].map((action, i) => (
                <Link key={action.href} href={action.href} style={{ textDecoration: "none" }}>
                  <motion.div
                    initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.05 }}
                    whileHover={{ y: -2, boxShadow: "var(--shadow-md)" }} whileTap={{ scale: 0.98 }}
                    className="card"
                    style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}
                  >
                    <div style={{ width: 38, height: 38, borderRadius: 10, background: action.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <action.icon size={17} color={action.color} />
                    </div>
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{action.label}</p>
                      <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{action.desc}</p>
                    </div>
                    <ArrowRight size={14} color="var(--text-muted)" style={{ marginLeft: "auto", flexShrink: 0 }} />
                  </motion.div>
                </Link>
              ))}
            </motion.div>
          </div>
        </div>
      </main>
    </div>
  );
}
