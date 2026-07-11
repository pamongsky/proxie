"use client";

import { useState, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/utils";
import {
  Loader2, CheckCircle, ArrowRight, Plus, History, Brain, Upload,
} from "lucide-react";

interface Project { id: string; title: string; client_name: string; }
interface ImportHistory { id: string; total_extracted: number; source?: string; created_at: string; }

function ImportPageInner() {
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [rawConversation, setRawConversation] = useState("");
  const [source, setSource] = useState("chatgpt");
  const [step, setStep] = useState<"paste" | "done">("paste");
  const [savedCount, setSavedCount] = useState(0);
  const [showHistory, setShowHistory] = useState(false);

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const { data: importHistory = [], refetch: refetchHistory } = useQuery<ImportHistory[]>({
    queryKey: ["importHistory", selectedProject],
    queryFn: () => api.get(`/import/history/${selectedProject}`).then((r) => r.data),
    enabled: !!selectedProject && showHistory,
    retry: false,
    staleTime: 0,
  });

  const importMutation = useMutation({
    mutationFn: () =>
      api.post(`/import/full/${selectedProject}`, {
        raw_conversation: rawConversation,
        source,
      }).then((r) => r.data),
    onSuccess: (data) => {
      setSavedCount(data.saved);
      setStep("done");
    },
  });

  const reset = () => {
    setStep("paste");
    setRawConversation("");
    setSavedCount(0);
  };

  const selectedProjectData = projects.find((p: Project) => p.id === selectedProject);

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Import Conversation" subtitle="Simpan percakapan langsung ke memory Proxie" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* How it works */}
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
                { num: "1", text: "Paste conversation dari Upwork, WhatsApp, dll" },
                { num: "2", text: "Proxie simpan seluruh isi percakapan" },
                { num: "3", text: "AI cari bagian relevan saat dibutuhkan" },
                { num: "4", text: "Briefing & assistant jadi lebih akurat" },
              ].map((s, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0 }}>
                      {s.num}
                    </div>
                    <p style={{ fontSize: 12, color: "rgba(255,255,255,0.9)", lineHeight: 1.4, maxWidth: 140 }}>{s.text}</p>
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
                <option value="upwork">Upwork</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="other">Lainnya</option>
              </select>
            </div>

            {selectedProject && (
              <button
                onClick={() => { const next = !showHistory; setShowHistory(next); if (next) setTimeout(() => refetchHistory(), 50); }}
                style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}
              >
                <History size={13} />
                {showHistory ? "Tutup History" : "Lihat History"}
              </button>
            )}
          </motion.div>

          {/* Import history */}
          <AnimatePresence>
            {showHistory && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                style={{ overflow: "hidden" }}
              >
                <div className="card" style={{ padding: 20 }}>
                  <p style={{ fontSize: 13, fontWeight: 700, marginBottom: 14 }}>Import History</p>
                  {importHistory.length === 0 ? (
                    <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Belum ada history import untuk project ini.</p>
                  ) : (
                    importHistory.map((h: ImportHistory, i: number) => (
                      <div key={h.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: i < importHistory.length - 1 ? "1px solid #f1f5f9" : "none" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ width: 32, height: 32, borderRadius: 8, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <Brain size={14} color="var(--indigo)" />
                          </div>
                          <div>
                            <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>
                              {h.total_extracted} segmen tersimpan
                            </p>
                            <p style={{ fontSize: 10, color: "var(--text-muted)" }}>
                              {h.source || "—"} · {formatDate(h.created_at)}, {formatTime(h.created_at)}
                            </p>
                          </div>
                        </div>
                        <span style={{ fontSize: 11, fontWeight: 700, color: "#22c55e", background: "#dcfce7", padding: "2px 10px", borderRadius: 99 }}>
                          ✓ Imported
                        </span>
                      </div>
                    ))
                  )}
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
                    Copy seluruh percakapan dari Upwork, WhatsApp, ChatGPT, dll dan paste di sini. Semua isi akan tersimpan — tidak ada yang dibuang.
                  </p>
                </div>
                <textarea
                  value={rawConversation}
                  onChange={(e) => setRawConversation(e.target.value)}
                  placeholder={"Paste conversation di sini...\n\nContoh:\nClient: Hi, I need a full stack developer for my project...\nMe: Hi! I'd love to help. Can you tell me more about the requirements?\nClient: We need React frontend and Node.js backend..."}
                  style={{
                    width: "100%", minHeight: 300, resize: "vertical",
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
                    {rawConversation.length > 500 && <span style={{ color: "#22c55e", marginLeft: 6 }}>✓ Siap diimport</span>}
                  </span>
                  <motion.button
                    onClick={() => importMutation.mutate()}
                    disabled={!selectedProject || !rawConversation.trim() || importMutation.isPending}
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    className="btn-primary"
                    style={{ opacity: !selectedProject || !rawConversation.trim() ? 0.5 : 1 }}
                  >
                    {importMutation.isPending ? (
                      <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> Menyimpan percakapan...</>
                    ) : (
                      <><Upload size={14} /> Import Sekarang</>
                    )}
                  </motion.button>
                </div>

                {importMutation.isError && (
                  <p style={{ fontSize: 11, color: "#ef4444", marginTop: 10, textAlign: "right" }}>
                    Gagal import. Coba lagi.
                  </p>
                )}
                {!selectedProject && (
                  <p style={{ fontSize: 11, color: "#f97316", marginTop: 10, textAlign: "right" }}>
                    ⚠️ Pilih project terlebih dahulu
                  </p>
                )}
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
                  Percakapan Tersimpan!
                </p>
                <p style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 8 }}>
                  <strong>{savedCount} segmen</strong> tersimpan ke memory project <strong>{selectedProjectData?.title}</strong>.
                </p>
                <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 24 }}>
                  Proxie sekarang tahu seluruh isi percakapan ini. Pre-call briefing dan AI Assistant akan otomatis menggunakannya saat dibutuhkan.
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
                    onClick={() => { setShowHistory(true); setTimeout(() => refetchHistory(), 50); }}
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
