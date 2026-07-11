"use client";

import { useState, use } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2, AlertTriangle, CheckCircle, Clock, Calendar } from "lucide-react";

interface Task {
  id: string;
  name: string;
  hours: number;
}

const WORK_HOURS_PER_DAY = 8;

function getWorkingDaysUntil(deadline: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(deadline);
  end.setHours(0, 0, 0, 0);
  if (end <= today) return 0;
  let count = 0;
  const cur = new Date(today);
  while (cur < end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

export default function DeadlineSimulatorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [tasks, setTasks] = useState<Task[]>([
    { id: "1", name: "", hours: 4 },
  ]);
  const [deadline, setDeadline] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split("T")[0];
  });
  const [hoursPerDay, setHoursPerDay] = useState(WORK_HOURS_PER_DAY);

  const totalHours = tasks.reduce((sum, t) => sum + (t.hours || 0), 0);
  const workingDays = getWorkingDaysUntil(deadline);
  const availableHours = workingDays * hoursPerDay;
  const hoursLeft = availableHours - totalHours;
  const percentUsed = availableHours > 0 ? Math.min((totalHours / availableHours) * 100, 100) : 100;
  const isRealistic = hoursLeft >= 0;
  const daysNeeded = Math.ceil(totalHours / hoursPerDay);

  const addTask = () => {
    setTasks((prev) => [...prev, { id: Date.now().toString(), name: "", hours: 4 }]);
  };

  const updateTask = (id: string, field: keyof Task, value: string | number) => {
    setTasks((prev) => prev.map((t) => t.id === id ? { ...t, [field]: value } : t));
  };

  const removeTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const barColor = percentUsed >= 100 ? "#ef4444" : percentUsed >= 80 ? "#f59e0b" : "#22c55e";

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Deadline Simulator" subtitle="Hitung apakah deadline kamu realistis berdasarkan estimasi task" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Back */}
          <Link
            href={`/projects/${id}`}
            style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)", fontWeight: 600, width: "fit-content" }}
          >
            <ArrowLeft size={14} /> Kembali ke Project
          </Link>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 360px", gap: 20, alignItems: "start" }}>

            {/* Left: Task list */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="card" style={{ padding: 20 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                  <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Daftar Task</p>
                  <motion.button
                    onClick={addTask}
                    whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                    className="btn-primary"
                    style={{ fontSize: 12, padding: "6px 14px" }}
                  >
                    <Plus size={13} /> Tambah Task
                  </motion.button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 120px 36px", gap: 10, paddingBottom: 8, borderBottom: "1px solid var(--border)" }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Nama Task</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Estimasi (jam)</span>
                    <span />
                  </div>

                  <AnimatePresence>
                    {tasks.map((task) => (
                      <motion.div
                        key={task.id}
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        style={{ display: "grid", gridTemplateColumns: "1fr 120px 36px", gap: 10, alignItems: "center" }}
                      >
                        <input
                          type="text"
                          value={task.name}
                          onChange={(e) => updateTask(task.id, "name", e.target.value)}
                          placeholder="Nama task..."
                          style={{
                            border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px",
                            fontSize: 13, color: "var(--text-primary)", outline: "none",
                            background: "#f8fafc", fontFamily: "inherit",
                          }}
                          onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                          onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                        />
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <input
                            type="number"
                            min={0.5}
                            step={0.5}
                            value={task.hours}
                            onChange={(e) => updateTask(task.id, "hours", parseFloat(e.target.value) || 0)}
                            style={{
                              border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px",
                              fontSize: 13, color: "var(--text-primary)", outline: "none",
                              background: "#f8fafc", fontFamily: "inherit", width: "100%", textAlign: "center",
                            }}
                            onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                            onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                          />
                          <span style={{ fontSize: 11, color: "var(--text-muted)", whiteSpace: "nowrap" }}>jam</span>
                        </div>
                        <button
                          onClick={() => removeTask(task.id)}
                          disabled={tasks.length === 1}
                          style={{
                            width: 36, height: 36, borderRadius: 8, border: "1px solid #fca5a5",
                            background: tasks.length === 1 ? "#f8fafc" : "#fff5f5",
                            cursor: tasks.length === 1 ? "default" : "pointer",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            opacity: tasks.length === 1 ? 0.4 : 1,
                          }}
                        >
                          <Trash2 size={13} color="#ef4444" />
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>

                <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--border)", display: "flex", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 13, color: "var(--text-muted)" }}>{tasks.length} task</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Total: {totalHours} jam</span>
                </div>
              </div>
            </div>

            {/* Right: Settings + Result */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

              {/* Settings */}
              <div className="card" style={{ padding: 20 }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 16 }}>Pengaturan</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                      <Calendar size={11} style={{ display: "inline", marginRight: 4 }} /> Deadline
                    </label>
                    <input
                      type="date"
                      value={deadline}
                      min={new Date().toISOString().split("T")[0]}
                      onChange={(e) => setDeadline(e.target.value)}
                      style={{
                        width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px",
                        fontSize: 13, color: "var(--text-primary)", outline: "none", background: "#f8fafc",
                        fontFamily: "inherit", boxSizing: "border-box",
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                      <Clock size={11} style={{ display: "inline", marginRight: 4 }} /> Jam kerja per hari
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={hoursPerDay}
                      onChange={(e) => setHoursPerDay(parseInt(e.target.value) || 8)}
                      style={{
                        width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px",
                        fontSize: 13, color: "var(--text-primary)", outline: "none", background: "#f8fafc",
                        fontFamily: "inherit", boxSizing: "border-box",
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Result */}
              <motion.div
                className="card"
                style={{ padding: 20, overflow: "hidden" }}
                animate={{ borderColor: isRealistic ? "#86efac" : "#fca5a5" }}
              >
                <div style={{
                  padding: "14px 18px", margin: "-20px -20px 20px -20px",
                  background: isRealistic ? "linear-gradient(135deg, #dcfce7, #bbf7d0)" : "linear-gradient(135deg, #fee2e2, #fecaca)",
                  display: "flex", alignItems: "center", gap: 10,
                }}>
                  {isRealistic
                    ? <CheckCircle size={18} color="#16a34a" />
                    : <AlertTriangle size={18} color="#dc2626" />
                  }
                  <p style={{ fontSize: 14, fontWeight: 800, color: isRealistic ? "#15803d" : "#dc2626" }}>
                    {isRealistic ? "Deadline Realistis!" : "Deadline Terlalu Ketat!"}
                  </p>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {/* Progress bar */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>Kapasitas terpakai</span>
                      <span style={{ fontSize: 11, fontWeight: 800, color: barColor }}>{Math.round(percentUsed)}%</span>
                    </div>
                    <div style={{ height: 8, background: "#f1f5f9", borderRadius: 99, overflow: "hidden" }}>
                      <motion.div
                        animate={{ width: `${percentUsed}%` }}
                        transition={{ duration: 0.5 }}
                        style={{ height: "100%", background: barColor, borderRadius: 99 }}
                      />
                    </div>
                  </div>

                  {/* Stats */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {[
                      { label: "Hari kerja tersisa", value: `${workingDays} hari` },
                      { label: "Total jam tersedia", value: `${availableHours} jam` },
                      { label: "Total jam dibutuhkan", value: `${totalHours} jam` },
                      { label: isRealistic ? "Sisa buffer" : "Kekurangan", value: isRealistic ? `${hoursLeft} jam` : `${Math.abs(hoursLeft)} jam`, highlight: !isRealistic },
                      { label: "Selesai dalam", value: `${daysNeeded} hari kerja` },
                    ].map(({ label, value, highlight }) => (
                      <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{label}</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: highlight ? "#ef4444" : "var(--text-primary)" }}>{value}</span>
                      </div>
                    ))}
                  </div>

                  {!isRealistic && (
                    <div style={{ background: "#fff5f5", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 14px" }}>
                      <p style={{ fontSize: 12, color: "#dc2626", lineHeight: 1.6 }}>
                        💡 Saran: Perpanjang deadline {Math.ceil(Math.abs(hoursLeft) / hoursPerDay)} hari kerja lagi,
                        atau kurangi scope task sebesar {Math.round((Math.abs(hoursLeft) / totalHours) * 100)}%.
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
