"use client";

import { motion } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import {
  Phone,
  FolderKanban,
  Brain,
  Clock,
  ArrowRight,
  Activity,
  Zap,
  MessageSquare,
} from "lucide-react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

function StatCard({
  label,
  value,
  icon: Icon,
  iconBg,
  iconColor,
  href,
  delay = 0,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  iconBg: string;
  iconColor: string;
  href: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
    >
      <Link href={href} style={{ textDecoration: "none" }}>
        <motion.div
          whileHover={{ y: -3, boxShadow: "var(--shadow-md)" }}
          whileTap={{ scale: 0.98 }}
          className="card card-hover"
          style={{ padding: 20, cursor: "pointer" }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
            <div>
              <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                {label}
              </p>
              <p style={{ fontSize: 26, fontWeight: 700, color: "var(--text-primary)", marginTop: 6, letterSpacing: "-0.5px" }}>
                {value}
              </p>
            </div>
            <div style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: iconBg,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}>
              <Icon size={18} color={iconColor} />
            </div>
          </div>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            marginTop: 14,
            fontSize: 12,
            color: "var(--indigo)",
            fontWeight: 600,
          }}>
            <span>Lihat detail</span>
            <ArrowRight size={12} />
          </div>
        </motion.div>
      </Link>
    </motion.div>
  );
}

export default function DashboardPage() {
  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const activeProjects = projects.filter(
    (p: { status: string }) => p.status === "active"
  );

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Selamat pagi" : hour < 17 ? "Selamat siang" : "Selamat malam";

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />

      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Dashboard" subtitle="Ringkasan aktivitas kamu" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Greeting banner */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            style={{
              background: "linear-gradient(135deg, #6366f1 0%, #4f46e5 50%, #4338ca 100%)",
              borderRadius: "var(--radius-lg)",
              padding: "32px 32px",
              minHeight: 180,
              color: "white",
              position: "relative",
              overflow: "hidden",
              boxShadow: "0 8px 32px rgba(99,102,241,0.35)",
            }}
          >
            {/* Decorative circles */}
            <div style={{
              position: "absolute", right: -20, top: -40,
              width: 200, height: 200,
              background: "rgba(255,255,255,0.06)",
              borderRadius: "50%",
            }} />
            <div style={{
              position: "absolute", right: 80, bottom: -60,
              width: 160, height: 160,
              background: "rgba(255,255,255,0.04)",
              borderRadius: "50%",
            }} />
            <div style={{
              position: "absolute", left: "50%", top: -30,
              width: 100, height: 100,
              background: "rgba(255,255,255,0.03)",
              borderRadius: "50%",
            }} />

            <div style={{ position: "relative" }}>
              <p style={{ fontSize: 13, color: "rgba(255,255,255,0.75)", fontWeight: 500 }}>
                {greeting}, Fahmi 👋
              </p>
              <h2 style={{ fontSize: 24, fontWeight: 700, marginTop: 4, letterSpacing: "-0.5px" }}>
                {activeProjects.length > 0
                  ? `${activeProjects.length} project aktif`
                  : "Belum ada project aktif"}
              </h2>
              <p style={{ fontSize: 13, color: "rgba(255,255,255,0.65)", marginTop: 6 }}>
                Proxie siap membantu call kamu hari ini.
              </p>
              <Link href="/call" style={{ textDecoration: "none" }}>
                <motion.button
                  whileHover={{ scale: 1.04, backgroundColor: "#f0f4ff" }}
                  whileTap={{ scale: 0.97 }}
                  style={{
                    marginTop: 18,
                    background: "white",
                    color: "var(--indigo)",
                    borderRadius: 10,
                    fontSize: 13,
                    fontWeight: 700,
                    padding: "9px 18px",
                    border: "none",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Phone size={14} />
                  Mulai Call Session
                </motion.button>
              </Link>
            </div>
          </motion.div>

          {/* Stats grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
            <StatCard label="Total Projects" value={projects.length} icon={FolderKanban} iconBg="#eef2ff" iconColor="#6366f1" href="/projects" delay={0.05} />
            <StatCard label="Project Aktif" value={activeProjects.length} icon={Activity} iconBg="#d1fae5" iconColor="#10b981" href="/projects" delay={0.1} />
            <StatCard label="Call Sessions" value="—" icon={Phone} iconBg="#f3e8ff" iconColor="#8b5cf6" href="/call" delay={0.15} />
            <StatCard label="Brain Status" value="Ready" icon={Brain} iconBg="#fef3c7" iconColor="#f59e0b" href="/brain" delay={0.2} />
          </div>

          {/* Bottom row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 16 }}>
            {/* Project list */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              className="card"
            >
              <div style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "18px 20px",
                borderBottom: "1px solid var(--border)",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <FolderKanban size={15} color="var(--text-muted)" />
                  <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Project Terbaru</span>
                </div>
                <Link href="/projects" style={{
                  textDecoration: "none",
                  fontSize: 12,
                  color: "var(--indigo)",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                }}>
                  Semua <ArrowRight size={12} />
                </Link>
              </div>

              <div>
                {projects.length === 0 ? (
                  <div style={{ padding: "40px 20px", textAlign: "center" }}>
                    <div style={{
                      width: 48,
                      height: 48,
                      borderRadius: 14,
                      background: "var(--indigo-light)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      margin: "0 auto 12px",
                    }}>
                      <FolderKanban size={22} color="var(--indigo)" />
                    </div>
                    <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>Belum ada project</p>
                    <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>Buat project pertama kamu sekarang</p>
                    <Link href="/projects">
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        className="btn-primary"
                        style={{ marginTop: 16 }}
                      >
                        <Zap size={13} />
                        Buat Project
                      </motion.button>
                    </Link>
                  </div>
                ) : (
                  projects.slice(0, 5).map((project: {
                    id: string; name: string; client_name: string; status: string; updated_at: string;
                  }) => (
                    <Link key={project.id} href={`/projects/${project.id}`} style={{ textDecoration: "none" }}>
                      <motion.div
                        whileHover={{ background: "#f8fafc" }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "14px 20px",
                          borderBottom: "1px solid #f8fafc",
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <div style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            background: "var(--indigo-light)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 14,
                            fontWeight: 700,
                            color: "var(--indigo)",
                            flexShrink: 0,
                          }}>
                            {project.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{project.name}</p>
                            <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{project.client_name}</p>
                          </div>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span className={`badge ${project.status === "active" ? "badge-green" : project.status === "completed" ? "badge-gray" : "badge-amber"}`}>
                            {project.status}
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

            {/* Quick actions */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>Aksi Cepat</p>
              {[
                { href: "/brain", label: "Setup Brain", desc: "Atur persona AI kamu", icon: Brain, bg: "#fef3c7", color: "#f59e0b" },
                { href: "/assistant", label: "AI Assistant", desc: "Chat dengan Proxie", icon: MessageSquare, bg: "#eef2ff", color: "#6366f1" },
                { href: "/proposals", label: "Generate Proposal", desc: "Buat proposal otomatis", icon: Zap, bg: "#d1fae5", color: "#10b981" },
                { href: "/call", label: "Mulai Call", desc: "Realtime AI suggestion", icon: Phone, bg: "#f3e8ff", color: "#8b5cf6" },
              ].map((action, i) => (
                <Link key={action.href} href={action.href} style={{ textDecoration: "none" }}>
                  <motion.div
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3 + i * 0.05 }}
                    whileHover={{ y: -2, boxShadow: "var(--shadow-md)" }}
                    whileTap={{ scale: 0.98 }}
                    className="card"
                    style={{
                      padding: "14px 16px",
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      cursor: "pointer",
                    }}
                  >
                    <div style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      background: action.bg,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}>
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
