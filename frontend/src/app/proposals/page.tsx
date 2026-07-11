"use client";

import { useState, Suspense } from "react";
import ReactMarkdown from "react-markdown";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/utils";
import {
  FileText, Wand2, Loader2, Copy, Check, ChevronDown, ChevronUp,
  Plus, Eye, History, FolderKanban,
} from "lucide-react";
import { useSearchParams } from "next/navigation";

interface Project { id: string; title: string; client_name: string; }
interface Proposal {
  id: string;
  project_id: string;
  content: string;
  version: number;
  created_at: string;
}

function ProposalCard({ proposal, isLatest }: { proposal: Proposal; isLatest: boolean }) {
  const [expanded, setExpanded] = useState(isLatest);
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(proposal.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const lines = proposal.content.split("\n").filter(Boolean);
  const preview = lines.slice(0, 3).join("\n");

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="card"
      style={{ overflow: "hidden", marginBottom: 12 }}
    >
      {/* Card header */}
      <div
        onClick={() => setExpanded(!expanded)}
        style={{
          display: "flex", alignItems: "center", gap: 12,
          padding: "14px 20px", cursor: "pointer",
          borderBottom: expanded ? "1px solid var(--border)" : "none",
          transition: "background 0.15s",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = "#f8fafc")}
        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
      >
        <div style={{
          width: 38, height: 38, borderRadius: 10, flexShrink: 0,
          background: isLatest ? "var(--indigo-light)" : "#f1f5f9",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <FileText size={16} color={isLatest ? "var(--indigo)" : "var(--text-muted)"} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>
              Proposal v{proposal.version}
            </p>
            {isLatest && (
              <span style={{ fontSize: 10, fontWeight: 800, color: "var(--indigo)", background: "var(--indigo-light)", padding: "2px 8px", borderRadius: 99 }}>
                LATEST
              </span>
            )}
          </div>
          <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
            {formatDate(proposal.created_at)} · {formatTime(proposal.created_at)}
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <motion.button
            onClick={(e) => { e.stopPropagation(); copy(); }}
            whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
            style={{
              display: "flex", alignItems: "center", gap: 5, border: "1px solid var(--border)",
              borderRadius: 8, padding: "5px 10px", background: copied ? "#dcfce7" : "white",
              cursor: "pointer", fontSize: 11, fontWeight: 600,
              color: copied ? "#16a34a" : "var(--text-secondary)", transition: "all 0.2s",
            }}
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? "Copied!" : "Copy"}
          </motion.button>
          {expanded ? <ChevronUp size={15} color="var(--text-muted)" /> : <ChevronDown size={15} color="var(--text-muted)" />}
        </div>
      </div>

      {/* Content */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: "hidden" }}
          >
            <div style={{ padding: 20 }}>
              <div className="markdown-briefing" style={{
                background: "#f8fafc", borderRadius: 12, padding: 20,
                fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.8,
                maxHeight: 500, overflow: "auto",
                border: "1px solid var(--border)",
              }}>
                <ReactMarkdown>{proposal.content}</ReactMarkdown>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function ProposalsPageInner() {
  const searchParams = useSearchParams();
  const preselectedProject = searchParams.get("project");
  const queryClient = useQueryClient();

  const [selectedProject, setSelectedProject] = useState<string>(preselectedProject || "");
  const [instructions, setInstructions] = useState("");
  const [showGenerator, setShowGenerator] = useState(false);
  const [generated, setGenerated] = useState<Proposal | null>(null);

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects").then((r) => r.data),
  });

  const { data: proposals = [], isLoading } = useQuery<Proposal[]>({
    queryKey: ["proposals", selectedProject],
    queryFn: () => api.get(`/proposals/${selectedProject}`).then((r) => r.data),
    enabled: !!selectedProject,
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      api.post(`/proposals/generate/${selectedProject}`, {
        additional_instructions: instructions,
      }).then((r) => r.data),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["proposals", selectedProject] });
      setGenerated(data);
      setShowGenerator(false);
      setInstructions("");
    },
  });

  const selectedProjectData = projects.find((p: Project) => p.id === selectedProject);

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Proposals" subtitle="Generate dan kelola proposal project dengan AI" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Toolbar */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="card"
            style={{ padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Project</span>
                <select
                  value={selectedProject}
                  onChange={(e) => { setSelectedProject(e.target.value); setGenerated(null); }}
                  style={{
                    border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px",
                    fontSize: 13, fontWeight: 600, color: "var(--text-primary)",
                    background: "white", outline: "none", cursor: "pointer", minWidth: 220,
                  }}
                >
                  <option value="">Pilih project...</option>
                  {projects.map((p: Project) => (
                    <option key={p.id} value={p.id}>{p.title} — {p.client_name}</option>
                  ))}
                </select>
              </div>
              {selectedProject && (
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {proposals.length} proposal tersimpan
                </span>
              )}
            </div>

            <motion.button
              onClick={() => setShowGenerator(!showGenerator)}
              disabled={!selectedProject}
              whileHover={{ scale: selectedProject ? 1.03 : 1 }}
              whileTap={{ scale: selectedProject ? 0.97 : 1 }}
              className="btn-primary"
              style={{ opacity: selectedProject ? 1 : 0.5 }}
            >
              <Wand2 size={14} />
              Generate Proposal
            </motion.button>
          </motion.div>

          {/* Generator panel */}
          <AnimatePresence>
            {showGenerator && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                style={{ overflow: "hidden" }}
              >
                <div className="card" style={{ padding: 24 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Wand2 size={16} color="var(--indigo)" />
                    </div>
                    <div>
                      <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Generate Proposal Baru</p>
                      <p style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        Untuk: {selectedProjectData?.title}
                        {proposals.length > 0 && ` · Akan menjadi v${proposals.length + 1}`}
                      </p>
                    </div>
                  </div>

                  <div style={{ marginBottom: 16 }}>
                    <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 8 }}>
                      Instruksi Tambahan (opsional)
                    </label>
                    <textarea
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Contoh: Tekankan pengalaman di fintech, tambahkan paket maintenance, tulis dalam bahasa formal..."
                      style={{
                        width: "100%", minHeight: 100, resize: "vertical",
                        border: "1px solid var(--border)", borderRadius: 10,
                        padding: 14, fontSize: 13, color: "var(--text-primary)",
                        background: "#f8fafc", outline: "none", fontFamily: "inherit", lineHeight: 1.6,
                      }}
                      onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                      onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                    />
                  </div>

                  <div style={{ display: "flex", gap: 10 }}>
                    <motion.button
                      onClick={() => generateMutation.mutate()}
                      disabled={generateMutation.isPending}
                      whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                      className="btn-primary"
                    >
                      {generateMutation.isPending ? (
                        <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> AI sedang membuat proposal...</>
                      ) : (
                        <><Wand2 size={14} /> Generate Sekarang</>
                      )}
                    </motion.button>
                    <button
                      onClick={() => setShowGenerator(false)}
                      style={{ padding: "8px 16px", borderRadius: 10, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 13, color: "var(--text-secondary)", fontWeight: 600 }}
                    >
                      Batal
                    </button>
                  </div>

                  {generateMutation.isPending && (
                    <div style={{ marginTop: 16, padding: "12px 16px", background: "#f0f4ff", borderRadius: 10, border: "1px solid #c7d2fe" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Loader2 size={14} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
                        <p style={{ fontSize: 12, color: "#4338ca" }}>AI sedang membaca brain + data project + memories... ini butuh 10-30 detik.</p>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Proposals list */}
          {!selectedProject ? (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="card"
              style={{ padding: "60px 24px", textAlign: "center" }}
            >
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                <FileText size={24} color="var(--indigo)" />
              </div>
              <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>Pilih Project</p>
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Pilih project dari dropdown di atas untuk melihat atau generate proposal.</p>
            </motion.div>
          ) : isLoading ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 60 }}>
              <Loader2 size={22} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
            </div>
          ) : proposals.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="card"
              style={{ padding: "60px 24px", textAlign: "center" }}
            >
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                <FileText size={24} color="var(--indigo)" />
              </div>
              <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>Belum ada proposal</p>
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16 }}>Generate proposal pertama untuk {selectedProjectData?.title}.</p>
              <motion.button
                onClick={() => setShowGenerator(true)}
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                className="btn-primary"
              >
                <Wand2 size={14} /> Generate Proposal Pertama
              </motion.button>
            </motion.div>
          ) : (
            <div>
              <p style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600, marginBottom: 12 }}>
                {proposals.length} proposal · Terbaru lebih dulu
              </p>
              {proposals.map((p: Proposal, i: number) => (
                <ProposalCard key={p.id} proposal={p} isLatest={i === 0} />
              ))}
            </div>
          )}
        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default function ProposalsPage() {
  return (
    <Suspense fallback={null}>
      <ProposalsPageInner />
    </Suspense>
  );
}

