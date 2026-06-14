"use client";

import { useState, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/utils";
import {
  Wand2, Loader2, Check,
  History, Brain, CheckCircle, ArrowRight, Plus,
} from "lucide-react";

interface Project { id: string; title: string; client_name: string; }
interface Insight { content: string; importance_score: number; context_type?: string; }
interface ImportHistory { id: string; total_extracted: number; source?: string; imported_at: string; }

function ImportanceBar({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const color = pct >= 80 ? "#22c55e" : pct >= 60 ? "#6366f1" : pct >= 40 ? "#f59e0b" : "#94a3b8";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <div style={{ flex: 1, height: 4, background: "#f1f5f9", borderRadius: 99, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 99 }} />
      </div>
      <span style={{ fontSize: 10, fontWeight: 700, color, width: 30 }}>{pct}%</span>
    </div>
  );
}

function ImportPageInner() {
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [rawConversation, setRawConversation] = useState("");
  const [source, setSource] = useState("chatgpt");
  const [step, setStep] = useState<"paste" | "review" | "done">("paste");
  const [tempKey, setTempKey] = useState<string | null>(null);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [selectedInsights, setSelectedInsights] = useState<Set<number>>(new Set());
  const [savedCount, setSavedCount] = useState(0);
  const [showHistory, setShowHistory] = useState(false);

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const { data: importHistory = [] } = useQuery<ImportHistory[]>({
    queryKey: ["importHistory", selectedProject],
    queryFn: () => api.get(`/import/history/${selectedProject}`).then((r) => r.data),
    enabled: !!selectedProject && showHistory,
  });

  const analyzeMutation = useMutation({
    mutationFn: () =>
      api.post(`/import/analyze/${selectedProject}`, { raw_conversation: rawConversation }).then((r) => r.data),
    onSuccess: (data) => {
      setInsights(data.insights || []);
      setTempKey(data.temp_key);
      setSelectedInsights(new Set(data.insights.map((_: Insight, i: number) => i)));
      setStep("review");
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => {
      const approved = insights.filter((_, i) => selectedInsights.has(i));
      return api.post(`/import/confirm/${selectedProject}`, {
        temp_key: tempKey,
        approved_insights: approved,
        source,
      }).then((r) => r.data);
    },
    onSuccess: (data) => {
      setSavedCount(data.saved);
      setStep("done");
    },
  });

  const reset = () => {
    setStep("paste");
    setRawConversation("");
    setInsights([]);
    setSelectedInsights(new Set());
    setTempKey(null);
    setSavedCount(0);
  };

  const toggleInsight = (i: number) => {
    const next = new Set(selectedInsights);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setSelectedInsights(next);
  };

  const selectedProjectData = projects.find((p: Project) => p.id === selectedProject);

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Import Conversation" subtitle="Ekstrak insight dari AI lain ke dalam memory Proxie" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* How it works banner */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              background: "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)",
              borderRadius: 16, padding: "20px 24px", color: "white",
              display: "flex", alignItems: "center", gap: 20,
            }}
          >
            <div style={{ display: "flex", gap: 0 }}>
              {[
                { num: "1", text: "Paste conversation dari ChatGPT, Claude, dll" },
                { num: "2", text: "AI ekstrak insight penting" },
                { num: "3", text: "Review & pilih yang mau disimpan" },
                { num: "4", text: "Tersimpan sebagai memory Proxie" },
              ].map((step, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0 }}>
                      {step.num}
                    </div>
                    <p style={{ fontSize: 12, color: "rgba(255,255,255,0.9)", lineHeight: 1.4, maxWidth: 140 }}>{step.text}</p>
                  </div>
                  {i < 3 && <ArrowRight size={16} color="rgba(255,255,255,0.4)" style={{ margin: "0 12px", flexShrink: 0 }} />}
                </div>
              ))}
            </div>
          </motion.div>

          {/* Project selector */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="card"
            style={{ padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Project</span>
              <select
                value={selectedProject}
                onChange={(e) => { setSelectedProject(e.target.value); reset(); }}
                style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", fontSize: 13, fontWeight: 600, color: "var(--text-primary)", background: "white", outline: "none", cursor: "pointer", minWidth: 220 }}
              >
                <option value="">Pilih project...</option>
                {projects.map((p: Project) => (
                  <option key={p.id} value={p.id}>{p.title} — {p.client_name}</option>
                ))}
              </select>

              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Sumber</span>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", fontSize: 13, fontWeight: 600, color: "var(--text-primary)", background: "white", outline: "none", cursor: "pointer" }}
              >
                <option value="chatgpt">ChatGPT</option>
                <option value="claude">Claude</option>
                <option value="gemini">Gemini</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="other">Lainnya</option>
              </select>
            </div>

            {selectedProject && (
              <button
                onClick={() => setShowHistory(!showHistory)}
                style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}
              >
                <History size={13} />
                {showHistory ? "Tutup History" : "Lihat History"}
              </button>
            )}
          </motion.div>

          {/* Import history */}
          <AnimatePresence>
            {showHistory && importHistory.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                style={{ overflow: "hidden" }}
              >
                <div className="card" style={{ padding: 20 }}>
                  <p style={{ fontSize: 13, fontWeight: 700, marginBottom: 14 }}>Import History</p>
                  {importHistory.map((h: ImportHistory, i: number) => (
                    <div key={h.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: i < importHistory.length - 1 ? "1px solid #f1f5f9" : "none" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div style={{ width: 32, height: 32, borderRadius: 8, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <Brain size={14} color="var(--indigo)" />
                        </div>
                        <div>
                          <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>
                            {h.total_extracted} memories tersimpan
                          </p>
                          <p style={{ fontSize: 10, color: "var(--text-muted)" }}>
                            {h.source || "—"} · {formatDate(h.imported_at)}, {formatTime(h.imported_at)}
                          </p>
                        </div>
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#22c55e", background: "#dcfce7", padding: "2px 10px", borderRadius: 99 }}>
                        ✓ Imported
                      </span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main content */}
          <AnimatePresence mode="wait">
            {step === "paste" && (
              <motion.div
                key="paste"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className="card"
                style={{ padding: 24 }}
              >
                <div style={{ marginBottom: 16 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>Paste Conversation</h3>
                  <p style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Copy semua teks dari chat AI-mu (ChatGPT, Claude, dll) dan paste di sini. AI akan memproses dan mengekstrak yang paling relevan.
                  </p>
                </div>
                <textarea
                  value={rawConversation}
                  onChange={(e) => setRawConversation(e.target.value)}
                  placeholder="Paste conversation di sini...&#10;&#10;Contoh:&#10;User: Bagaimana cara terbaik untuk struktur database project ini?&#10;AI: Untuk project seperti ini, saya merekomendasikan...&#10;&#10;User: Dan untuk arsitektur frontend?&#10;AI: ..."
                  style={{
                    width: "100%", minHeight: 280, resize: "vertical",
                    border: "1px solid var(--border)", borderRadius: 12,
                    padding: 16, fontSize: 13, color: "var(--text-primary)",
                    background: "#f8fafc", outline: "none", fontFamily: "inherit", lineHeight: 1.7,
                    transition: "border-color 0.15s, background 0.15s",
                    marginBottom: 16,
                  }}
                  onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                  onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                />

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {rawConversation.length.toLocaleString()} karakter
                    {rawConversation.length > 5000 && <span style={{ color: "#22c55e", marginLeft: 6 }}>✓ Cukup detail</span>}
                  </span>
                  <motion.button
                    onClick={() => analyzeMutation.mutate()}
                    disabled={!selectedProject || !rawConversation.trim() || analyzeMutation.isPending}
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    className="btn-primary"
                    style={{ opacity: !selectedProject || !rawConversation.trim() ? 0.5 : 1 }}
                  >
                    {analyzeMutation.isPending ? (
                      <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> Menganalisis dengan AI...</>
                    ) : (
                      <><Wand2 size={14} /> Ekstrak Insights</>
                    )}
                  </motion.button>
                </div>

                {!selectedProject && (
                  <p style={{ fontSize: 11, color: "#f97316", marginTop: 10, textAlign: "right" }}>
                    ⚠️ Pilih project terlebih dahulu
                  </p>
                )}
              </motion.div>
            )}

            {step === "review" && (
              <motion.div
                key="review"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
              >
                <div className="card" style={{ padding: 24 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>
                        Review Insights — {insights.length} ditemukan
                      </h3>
                      <p style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {selectedInsights.size} dipilih · Uncheck yang tidak relevan sebelum menyimpan
                      </p>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        onClick={() => setSelectedInsights(new Set(insights.map((_, i) => i)))}
                        style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", background: "white", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)" }}
                      >
                        Pilih Semua
                      </button>
                      <button
                        onClick={() => setSelectedInsights(new Set())}
                        style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", background: "white", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)" }}
                      >
                        Hapus Semua
                      </button>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
                    {insights.map((insight, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.04 }}
                        onClick={() => toggleInsight(i)}
                        style={{
                          display: "flex", gap: 12, padding: "14px 16px",
                          borderRadius: 12, cursor: "pointer",
                          border: `1px solid ${selectedInsights.has(i) ? "#a5b4fc" : "var(--border)"}`,
                          background: selectedInsights.has(i) ? "#f0f4ff" : "#f8fafc",
                          transition: "all 0.15s",
                        }}
                      >
                        <div style={{
                          width: 22, height: 22, borderRadius: 6, flexShrink: 0, marginTop: 2,
                          border: `2px solid ${selectedInsights.has(i) ? "var(--indigo)" : "#cbd5e1"}`,
                          background: selectedInsights.has(i) ? "var(--indigo)" : "white",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          transition: "all 0.15s",
                        }}>
                          {selectedInsights.has(i) && <Check size={13} color="white" />}
                        </div>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: 13, color: "var(--text-primary)", lineHeight: 1.6, marginBottom: 8 }}>
                            {insight.content}
                          </p>
                          <ImportanceBar score={insight.importance_score} />
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  <div style={{ display: "flex", gap: 10 }}>
                    <motion.button
                      onClick={() => confirmMutation.mutate()}
                      disabled={selectedInsights.size === 0 || confirmMutation.isPending}
                      whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                      className="btn-primary"
                      style={{ opacity: selectedInsights.size === 0 ? 0.5 : 1 }}
                    >
                      {confirmMutation.isPending ? (
                        <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Menyimpan...</>
                      ) : (
                        <><Brain size={13} /> Simpan {selectedInsights.size} Insights ke Memory</>
                      )}
                    </motion.button>
                    <button
                      onClick={reset}
                      style={{ padding: "8px 16px", borderRadius: 10, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 13, color: "var(--text-secondary)", fontWeight: 600 }}
                    >
                      Mulai Ulang
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {step === "done" && (
              <motion.div
                key="done"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="card"
                style={{ padding: "48px 24px", textAlign: "center" }}
              >
                <div style={{ width: 64, height: 64, borderRadius: 20, background: "#dcfce7", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                  <CheckCircle size={30} color="#16a34a" />
                </div>
                <p style={{ fontSize: 18, fontWeight: 800, color: "var(--text-primary)", marginBottom: 6 }}>
                  {savedCount} Insights Tersimpan! 🎉
                </p>
                <p style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 24 }}>
                  Insights ini akan digunakan oleh Proxie saat call session dan chat assistant untuk project <strong>{selectedProjectData?.title}</strong>.
                </p>
                <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
                  <motion.button
                    onClick={reset}
                    whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 18px", borderRadius: 10, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)" }}
                  >
                    <Plus size={14} /> Import Lagi
                  </motion.button>
                  <motion.button
                    onClick={() => setShowHistory(true)}
                    whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                    className="btn-primary"
                  >
                    <History size={13} /> Lihat History
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default function ImportPage() {
  return (
    <Suspense fallback={null}>
      <ImportPageInner />
    </Suspense>
  );
}

