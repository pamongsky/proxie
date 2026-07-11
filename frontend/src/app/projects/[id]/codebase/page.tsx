"use client";

import { useState, useRef, use, useEffect } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import Link from "next/link";
import {
  ArrowLeft, Loader2, Code2, Search,
  FileCode, ChevronRight, Zap, Trash2, RefreshCw,
  CheckCircle, AlertCircle, X, FolderOpen,
} from "lucide-react";

// Monaco Editor — lazy load untuk performa
const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false, loading: () => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", background: "#1e1e1e" }}>
    <Loader2 size={20} color="#6366f1" style={{ animation: "spin 1s linear infinite" }} />
  </div>
) });

interface CodebaseStatus {
  status: "none" | "indexing" | "ready" | "error";
  file_count: number;
  chunk_count: number;
  file_tree: string[];
}

interface Reference {
  file_path: string;
  start_line: number;
  end_line: number;
}

interface QueryResult {
  answer: string;
  references: Reference[];
}

function getLanguage(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    py: "python", js: "javascript", ts: "typescript", tsx: "typescript",
    jsx: "javascript", html: "html", css: "css", json: "json",
    md: "markdown", sql: "sql", yaml: "yaml", yml: "yaml",
    toml: "ini", sh: "shell", bash: "shell", go: "go",
    rs: "rust", java: "java", php: "php", rb: "ruby",
  };
  return map[ext] || "plaintext";
}

function buildFileTree(paths: string[]): Record<string, unknown> {
  const tree: Record<string, unknown> = {};
  for (const path of paths) {
    const parts = path.split("/");
    let current = tree;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!current[parts[i]]) current[parts[i]] = {};
      current = current[parts[i]] as Record<string, unknown>;
    }
    current[parts[parts.length - 1]] = path; // leaf = full path
  }
  return tree;
}

function FileTreeNode({ name, value, depth, onSelect, selectedFile }: {
  name: string;
  value: unknown;
  depth: number;
  onSelect: (path: string) => void;
  selectedFile: string | null;
}) {
  const [open, setOpen] = useState(depth === 0);
  const isFile = typeof value === "string";

  if (isFile) {
    const path = value as string;
    const isSelected = selectedFile === path;
    return (
      <div
        onClick={() => onSelect(path)}
        style={{
          display: "flex", alignItems: "center", gap: 6,
          padding: "4px 8px 4px " + (depth * 16 + 8) + "px",
          cursor: "pointer", borderRadius: 6,
          background: isSelected ? "rgba(99,102,241,0.15)" : "transparent",
          color: isSelected ? "var(--indigo)" : "var(--text-secondary)",
          fontSize: 12,
          transition: "background 0.1s",
        }}
        onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = "#f1f5f9"; }}
        onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = "transparent"; }}
      >
        <FileCode size={12} style={{ flexShrink: 0 }} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
      </div>
    );
  }

  const children = value as Record<string, unknown>;
  return (
    <div>
      <div
        onClick={() => setOpen(!open)}
        style={{
          display: "flex", alignItems: "center", gap: 6,
          padding: "4px 8px 4px " + (depth * 16 + 8) + "px",
          cursor: "pointer", color: "var(--text-primary)", fontSize: 12, fontWeight: 600,
        }}
      >
        <ChevronRight size={12} style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform 0.15s", flexShrink: 0 }} />
        <span>📁 {name}</span>
      </div>
      {open && Object.entries(children).map(([k, v]) => (
        <FileTreeNode key={k} name={k} value={v} depth={depth + 1} onSelect={onSelect} selectedFile={selectedFile} />
      ))}
    </div>
  );
}

export default function CodebasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [folderPath, setFolderPath] = useState("");
  const [indexSuccess, setIndexSuccess] = useState(false);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [highlightLine, setHighlightLine] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [querying, setQuerying] = useState(false);
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  const { data: status, refetch: refetchStatus } = useQuery<CodebaseStatus>({
    queryKey: ["codebase_status", id],
    queryFn: () => api.get(`/codebase/status/${id}`).then((r) => r.data),
    refetchInterval: (query) => {
      const currentStatus = query.state.data?.status;
      return currentStatus === "indexing" ? 3000 : false;
    },
  });

  const fileTree = status?.file_tree ? buildFileTree(status.file_tree) : {};

  const handleIndexFolder = async () => {
    const path = folderPath.trim();
    if (!path) {
      setError("Masukkan path folder dulu.");
      return;
    }
    setUploading(true);
    setError(null);
    setIndexSuccess(false);
    try {
      await api.post(`/codebase/index/${id}`, { folder_path: path });
      setIndexSuccess(true);
      refetchStatus();
    } catch (err: unknown) {
      const msg = (err as {response?: {data?: {detail?: string}}})?.response?.data?.detail
        || "Gagal index folder. Pastikan path benar dan backend bisa mengaksesnya.";
      setError(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleSelectFile = async (path: string) => {
    setSelectedFile(path);
    setFileLoading(true);
    setHighlightLine(null);
    try {
      const res = await api.get(`/codebase/file/${id}`, { params: { path } });
      setFileContent(res.data.content);
    } catch {
      setFileContent("// Gagal memuat file");
    } finally {
      setFileLoading(false);
    }
  };

  const handleSelectReference = async (ref: Reference) => {
    await handleSelectFile(ref.file_path);
    setHighlightLine(ref.start_line);
  };

  const handleQuery = async () => {
    if (!question.trim() || querying) return;
    setQuerying(true);
    setError(null);
    setQueryResult(null);
    try {
      const res = await api.post("/codebase/query", {
        question: question.trim(),
        project_id: id,
      });
      setQueryResult(res.data);
    } catch {
      setError("Gagal query. Pastikan codebase sudah di-index.");
    } finally {
      setQuerying(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Hapus semua codebase index untuk project ini?")) return;
    try {
      await api.delete(`/codebase/${id}`);
      queryClient.invalidateQueries({ queryKey: ["codebase_status", id] });
      setSelectedFile(null);
      setFileContent(null);
      setQueryResult(null);
    } catch {
      setError("Gagal menghapus index.");
    }
  };

  const isReady = status?.status === "ready";
  const isIndexing = status?.status === "indexing";

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Codebase Intelligence" subtitle="Upload project ZIP — AI navigasi dan jawab pertanyaan tentang kode" />

        <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column", padding: "16px 24px", gap: 16 }}>

          {/* Top bar */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
            <Link href={`/projects/${id}`} style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>
              <ArrowLeft size={14} /> Kembali ke Project
            </Link>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {isReady && (
                <>
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {status.file_count} files · {status.chunk_count} chunks indexed
                  </span>
                  <motion.button onClick={handleDelete} whileHover={{ scale: 1.03 }} style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: 8, border: "1px solid #fca5a5", background: "#fff5f5", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#dc2626" }}>
                    <Trash2 size={12} /> Hapus Index
                  </motion.button>
                </>
              )}
            </div>
          </div>

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                style={{ background: "#fff5f5", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 16px", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                <AlertCircle size={14} color="#ef4444" />
                <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>{error}</span>
                <button onClick={() => setError(null)} style={{ border: "none", background: "transparent", cursor: "pointer" }}><X size={13} color="#dc2626" /></button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Status indexing */}
          {isIndexing && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ background: "#eef2ff", border: "1px solid #c7d2fe", borderRadius: 10, padding: "12px 16px", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
              <Loader2 size={16} color="var(--indigo)" style={{ animation: "spin 1s linear infinite", flexShrink: 0 }} />
              <div>
                <p style={{ fontSize: 13, fontWeight: 700, color: "var(--indigo)" }}>Sedang mengindex codebase...</p>
                <p style={{ fontSize: 11, color: "#4338ca" }}>AI membaca dan mengembedding semua file. Biasanya 1-3 menit tergantung ukuran project.</p>
              </div>
            </motion.div>
          )}

          {/* Empty state — tampil jika status none, error, atau belum ada data */}
          {(!status || status.status === "none" || status.status === "error") && !isIndexing && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
              <div style={{ width: 64, height: 64, borderRadius: 20, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px", border: "1px solid #c7d2fe" }}>
                <Code2 size={28} color="var(--indigo)" />
              </div>
              <p style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)", marginBottom: 6 }}>Index Codebase Lokal</p>
              <p style={{ fontSize: 13, color: "var(--text-muted)", maxWidth: 400, lineHeight: 1.6, marginBottom: 24 }}>
                Masukkan path folder project kamu. Backend akan membaca langsung dari disk — tidak ada batas ukuran.
              </p>

              <div style={{ width: "100%", maxWidth: 480, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", gap: 8 }}>
                  <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8, border: "1px solid var(--border)", borderRadius: 10, padding: "10px 14px", background: "white" }}>
                    <FolderOpen size={16} color="var(--indigo)" style={{ flexShrink: 0 }} />
                    <input
                      value={folderPath}
                      onChange={(e) => setFolderPath(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleIndexFolder()}
                      placeholder="D:\Projects\my-app  atau  /home/user/projects/my-app"
                      suppressHydrationWarning
                      style={{ flex: 1, border: "none", outline: "none", fontSize: 13, color: "var(--text-primary)", background: "transparent", fontFamily: "monospace" }}
                    />
                  </div>
                  <motion.button
                    onClick={handleIndexFolder}
                    disabled={uploading || isIndexing || !folderPath.trim()}
                    whileHover={{ scale: uploading || isIndexing ? 1 : 1.03 }}
                    whileTap={{ scale: uploading || isIndexing ? 1 : 0.97 }}
                    className="btn-primary"
                  >
                    {uploading || isIndexing
                      ? <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> Indexing...</>
                      : <><Zap size={14} /> Index</>}
                  </motion.button>
                </div>
                <p style={{ fontSize: 11, color: "var(--text-muted)", textAlign: "left" }}>
                  💡 Backend membaca folder langsung dari disk lokal. Tidak ada upload, tidak ada batas ukuran.
                  <br />Node_modules, .git, dist, dan build folder otomatis di-skip.
                </p>
                {indexSuccess && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ background: "#dcfce7", border: "1px solid #86efac", borderRadius: 8, padding: "8px 12px", display: "flex", alignItems: "center", gap: 8 }}>
                    <CheckCircle size={14} color="#16a34a" />
                    <span style={{ fontSize: 12, color: "#16a34a", fontWeight: 600 }}>Indexing dimulai! Tunggu beberapa menit...</span>
                  </motion.div>
                )}
              </div>
            </div>
          )}

          {/* Main interface — ready */}
          {isReady && (
            <div style={{ flex: 1, display: "grid", gridTemplateColumns: "220px 1fr 360px", gap: 12, overflow: "hidden" }}>

              {/* File tree */}
              <div className="card" style={{ overflow: "hidden", display: "flex", flexDirection: "column" }}>
                <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Files</p>
                </div>
                <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
                  {Object.entries(fileTree).map(([k, v]) => (
                    <FileTreeNode key={k} name={k} value={v} depth={0} onSelect={handleSelectFile} selectedFile={selectedFile} />
                  ))}
                </div>
              </div>

              {/* Monaco Editor */}
              <div className="card" style={{ overflow: "hidden", display: "flex", flexDirection: "column" }}>
                <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)", flexShrink: 0, display: "flex", alignItems: "center", gap: 8 }}>
                  {selectedFile ? (
                    <>
                      <FileCode size={13} color="var(--indigo)" />
                      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{selectedFile}</span>
                      {highlightLine && (
                        <span style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: "auto", flexShrink: 0 }}>Line {highlightLine}</span>
                      )}
                    </>
                  ) : (
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Klik file di sidebar atau klik referensi dari AI</span>
                  )}
                </div>
                <div style={{ flex: 1, overflow: "hidden" }}>
                  {fileLoading ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", background: "#1e1e1e" }}>
                      <Loader2 size={20} color="#6366f1" style={{ animation: "spin 1s linear infinite" }} />
                    </div>
                  ) : fileContent !== null ? (
                    <MonacoEditor
                      height="100%"
                      language={selectedFile ? getLanguage(selectedFile) : "plaintext"}
                      value={fileContent}
                      theme="vs-dark"
                      options={{
                        readOnly: true,
                        minimap: { enabled: false },
                        fontSize: 13,
                        lineNumbers: "on",
                        scrollBeyondLastLine: false,
                        wordWrap: "on",
                      }}
                      onMount={(editor) => {
                        if (highlightLine) {
                          editor.revealLineInCenter(highlightLine);
                          editor.setPosition({ lineNumber: highlightLine, column: 1 });
                        }
                      }}
                    />
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", background: "#1e1e1e", flexDirection: "column", gap: 8 }}>
                      <Code2 size={32} color="#4a5568" />
                      <p style={{ fontSize: 13, color: "#718096" }}>Pilih file dari sidebar</p>
                    </div>
                  )}
                </div>
              </div>

              {/* AI Query panel */}
              <div style={{ display: "flex", flexDirection: "column", gap: 12, overflow: "hidden" }}>
                {/* Query input */}
                <div className="card" style={{ padding: 16, flexShrink: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                    <Zap size={15} color="var(--indigo)" />
                    <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Tanya tentang Kode</p>
                  </div>
                  <textarea
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleQuery(); } }}
                    placeholder="Contoh: Bagaimana auth bekerja? File mana yang handle WebSocket?"
                    style={{
                      width: "100%", minHeight: 80, resize: "vertical",
                      border: "1px solid var(--border)", borderRadius: 8,
                      padding: "10px 12px", fontSize: 12, outline: "none",
                      background: "#f8fafc", color: "var(--text-primary)",
                      lineHeight: 1.5, fontFamily: "inherit",
                    }}
                    onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                    onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                  />
                  <motion.button
                    onClick={handleQuery}
                    disabled={!question.trim() || querying}
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    className="btn-primary"
                    style={{ width: "100%", marginTop: 10, justifyContent: "center", fontSize: 12 }}
                  >
                    {querying ? <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Mencari...</>
                      : <><Search size={13} /> Cari & Jawab</>}
                  </motion.button>
                </div>

                {/* Query result */}
                {queryResult && (
                  <div className="card" style={{ padding: 16, flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
                    <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>Jawaban AI</p>
                    <div style={{ flex: 1, overflowY: "auto" }}>
                      <p style={{ fontSize: 12, color: "var(--text-primary)", lineHeight: 1.7, marginBottom: 16 }}>
                        {queryResult.answer}
                      </p>

                      {queryResult.references.length > 0 && (
                        <div>
                          <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>References</p>
                          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                            {queryResult.references.map((ref, i) => (
                              <motion.button
                                key={i}
                                onClick={() => handleSelectReference(ref)}
                                whileHover={{ scale: 1.02 }}
                                style={{
                                  display: "flex", alignItems: "center", gap: 8,
                                  padding: "6px 10px", borderRadius: 8,
                                  border: "1px solid var(--border)", background: "white",
                                  cursor: "pointer", textAlign: "left",
                                }}
                              >
                                <FileCode size={11} color="var(--indigo)" style={{ flexShrink: 0 }} />
                                <div style={{ flex: 1, overflow: "hidden" }}>
                                  <p style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {ref.file_path.split("/").pop()}
                                  </p>
                                  <p style={{ fontSize: 10, color: "var(--text-muted)" }}>
                                    {ref.file_path} · lines {ref.start_line}-{ref.end_line}
                                  </p>
                                </div>
                                <ChevronRight size={11} color="var(--text-muted)" />
                              </motion.button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
