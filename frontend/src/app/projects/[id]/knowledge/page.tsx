"use client";

import { useState, useRef, useCallback, useMemo, use } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  ArrowLeft, Upload, Image as ImageIcon, Trash2, Loader2,
  CheckCircle, Sparkles, Database, X, Code2, TestTube,
  Server, Wrench, GitCommit,
} from "lucide-react";

const AUTH_TOKEN = process.env.NEXT_PUBLIC_AUTH_TOKEN || "proxie-secret-token-ganti-ini";
const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const TABS = [
  { key: "development", label: "Development", icon: Code2, color: "#6366f1", bg: "#eef2ff" },
  { key: "testing", label: "Testing", icon: TestTube, color: "#22c55e", bg: "#dcfce7" },
  { key: "deployment", label: "Deployment", icon: Server, color: "#f59e0b", bg: "#fef3c7" },
  { key: "maintenance", label: "Maintenance", icon: Wrench, color: "#f97316", bg: "#fff7ed" },
  { key: "changelog", label: "Changelog", icon: GitCommit, color: "#8b5cf6", bg: "#f3e8ff" },
] as const;

type TabKey = typeof TABS[number]["key"];

interface KBImage {
  id: string;
  tab: string;
  image_url: string;
  filename: string;
  ai_description: string;
  is_processed: boolean;
  display_order: number;
}

interface KBTab {
  tab: TabKey;
  content: string;
  is_processed: boolean;
  images: KBImage[];
}

interface KBData {
  [key: string]: KBTab;
}

function authHeaders() {
  return { Authorization: `Bearer ${AUTH_TOKEN}` };
}

// Modal for image preview
function ImageModal({
  image,
  onClose,
}: {
  image: KBImage;
  onClose: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.72)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 1000, padding: 24,
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.92 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "white", borderRadius: 16,
          maxWidth: 800, width: "100%", overflow: "hidden",
          boxShadow: "0 24px 64px rgba(0,0,0,0.3)",
        }}
      >
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{image.filename}</p>
          <button onClick={onClose} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 4, display: "flex", alignItems: "center" }}>
            <X size={18} color="var(--text-muted)" />
          </button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.image_url}
          alt={image.filename}
          style={{ width: "100%", maxHeight: 480, objectFit: "contain", background: "#f8fafc" }}
        />
        {image.ai_description && (
          <div style={{ padding: "16px 20px", borderTop: "1px solid #f1f5f9" }}>
            <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
              AI Description
            </p>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
              {image.ai_description}
            </p>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

// ─── Tab-specific structured sections ───────────────────────────────────────

function TestingSection() {
  const [bugs, setBugs] = useState<{ id: number; text: string; severity: "high" | "medium" | "low"; fixed: boolean }[]>([]);
  const [newBug, setNewBug] = useState("");
  const [severity, setSeverity] = useState<"high" | "medium" | "low">("medium");

  const addBug = () => {
    if (!newBug.trim()) return;
    setBugs((prev) => [...prev, { id: Date.now(), text: newBug.trim(), severity, fixed: false }]);
    setNewBug("");
  };

  const severityConfig = {
    high: { label: "High", color: "#ef4444", bg: "#fee2e2" },
    medium: { label: "Medium", color: "#f59e0b", bg: "#fef3c7" },
    low: { label: "Low", color: "#22c55e", bg: "#dcfce7" },
  };

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <TestTube size={15} color="#22c55e" />
        <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Known Bugs & Issues</p>
        <span style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: "auto" }}>
          {bugs.filter(b => !b.fixed).length} open · {bugs.filter(b => b.fixed).length} fixed
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
        {bugs.map((bug) => (
          <div key={bug.id} style={{
            display: "flex", alignItems: "center", gap: 10,
            padding: "8px 12px", borderRadius: 8,
            background: bug.fixed ? "#f8fafc" : severityConfig[bug.severity].bg,
            border: `1px solid ${bug.fixed ? "var(--border)" : severityConfig[bug.severity].color}30`,
            opacity: bug.fixed ? 0.6 : 1,
          }}>
            <input type="checkbox" checked={bug.fixed} onChange={() => setBugs(prev => prev.map(b => b.id === bug.id ? { ...b, fixed: !b.fixed } : b))} style={{ cursor: "pointer" }} />
            <span style={{ fontSize: 11, fontWeight: 700, color: severityConfig[bug.severity].color, background: severityConfig[bug.severity].bg, padding: "1px 6px", borderRadius: 99, flexShrink: 0 }}>
              {severityConfig[bug.severity].label}
            </span>
            <p style={{ flex: 1, fontSize: 12, color: "var(--text-primary)", textDecoration: bug.fixed ? "line-through" : "none" }}>{bug.text}</p>
            <button onClick={() => setBugs(prev => prev.filter(b => b.id !== bug.id))} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, opacity: 0.5 }}>
              <X size={12} color="#ef4444" />
            </button>
          </div>
        ))}
        {bugs.length === 0 && <p style={{ fontSize: 12, color: "var(--text-muted)", padding: "8px 0" }}>Belum ada bug yang dicatat.</p>}
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        <select value={severity} onChange={(e) => setSeverity(e.target.value as "high" | "medium" | "low")} style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "7px 10px", fontSize: 12, fontWeight: 600, outline: "none", background: "white", color: "var(--text-primary)", flexShrink: 0 }}>
          <option value="high">🔴 High</option>
          <option value="medium">🟡 Medium</option>
          <option value="low">🟢 Low</option>
        </select>
        <input value={newBug} onChange={(e) => setNewBug(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addBug()} placeholder="Describe bug atau issue..." style={{ flex: 1, border: "1px solid var(--border)", borderRadius: 8, padding: "7px 12px", fontSize: 12, outline: "none", background: "white", color: "var(--text-primary)" }} onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")} onBlur={(e) => (e.target.style.borderColor = "var(--border)")} />
        <motion.button onClick={addBug} disabled={!newBug.trim()} whileHover={{ scale: 1.03 }} style={{ padding: "7px 14px", borderRadius: 8, border: "none", background: newBug.trim() ? "var(--indigo)" : "#e2e8f0", color: newBug.trim() ? "white" : "#94a3b8", cursor: newBug.trim() ? "pointer" : "default", fontSize: 12, fontWeight: 600 }}>
          + Tambah
        </motion.button>
      </div>
    </div>
  );
}

function DeploymentSection() {
  const [envVars, setEnvVars] = useState<{ key: string; status: "set" | "missing" | "insecure" }[]>([]);
  const [newKey, setNewKey] = useState("");
  const [newStatus, setNewStatus] = useState<"set" | "missing" | "insecure">("set");

  const statusConfig = {
    set: { label: "✅ Set", color: "#16a34a", bg: "#dcfce7" },
    missing: { label: "❌ Missing", color: "#dc2626", bg: "#fee2e2" },
    insecure: { label: "⚠️ Insecure", color: "#d97706", bg: "#fef3c7" },
  };

  const addVar = () => {
    if (!newKey.trim()) return;
    setEnvVars(prev => [...prev, { key: newKey.trim().toUpperCase(), status: newStatus }]);
    setNewKey("");
  };

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <Server size={15} color="#f59e0b" />
        <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Environment Variables</p>
        {envVars.filter(v => v.status === "missing").length > 0 && (
          <span style={{ fontSize: 11, fontWeight: 700, color: "#dc2626", background: "#fee2e2", padding: "2px 8px", borderRadius: 99 }}>
            {envVars.filter(v => v.status === "missing").length} missing
          </span>
        )}
        {envVars.filter(v => v.status === "insecure").length > 0 && (
          <span style={{ fontSize: 11, fontWeight: 700, color: "#d97706", background: "#fef3c7", padding: "2px 8px", borderRadius: 99 }}>
            {envVars.filter(v => v.status === "insecure").length} insecure
          </span>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
        {envVars.map((v, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 12px", borderRadius: 8, background: statusConfig[v.status].bg, border: `1px solid ${statusConfig[v.status].color}30` }}>
            <code style={{ flex: 1, fontSize: 12, fontWeight: 700, color: "var(--text-primary)", fontFamily: "monospace" }}>{v.key}</code>
            <button onClick={() => setEnvVars(prev => prev.map((item, j) => j === i ? { ...item, status: item.status === "set" ? "missing" : item.status === "missing" ? "insecure" : "set" } : item))} style={{ fontSize: 11, fontWeight: 700, color: statusConfig[v.status].color, border: "none", background: "transparent", cursor: "pointer", padding: "2px 6px" }}>
              {statusConfig[v.status].label}
            </button>
            <button onClick={() => setEnvVars(prev => prev.filter((_, j) => j !== i))} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, opacity: 0.5 }}>
              <X size={12} color="#ef4444" />
            </button>
          </div>
        ))}
        {envVars.length === 0 && <p style={{ fontSize: 12, color: "var(--text-muted)", padding: "8px 0" }}>Belum ada env vars yang dicatat.</p>}
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        <select value={newStatus} onChange={(e) => setNewStatus(e.target.value as "set" | "missing" | "insecure")} style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "7px 10px", fontSize: 12, fontWeight: 600, outline: "none", background: "white", color: "var(--text-primary)", flexShrink: 0 }}>
          <option value="set">✅ Set</option>
          <option value="missing">❌ Missing</option>
          <option value="insecure">⚠️ Insecure</option>
        </select>
        <input value={newKey} onChange={(e) => setNewKey(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addVar()} placeholder="VARIABLE_NAME" style={{ flex: 1, border: "1px solid var(--border)", borderRadius: 8, padding: "7px 12px", fontSize: 12, fontFamily: "monospace", outline: "none", background: "white", color: "var(--text-primary)" }} onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")} onBlur={(e) => (e.target.style.borderColor = "var(--border)")} />
        <motion.button onClick={addVar} disabled={!newKey.trim()} whileHover={{ scale: 1.03 }} style={{ padding: "7px 14px", borderRadius: 8, border: "none", background: newKey.trim() ? "var(--indigo)" : "#e2e8f0", color: newKey.trim() ? "white" : "#94a3b8", cursor: newKey.trim() ? "pointer" : "default", fontSize: 12, fontWeight: 600 }}>
          + Tambah
        </motion.button>
      </div>
    </div>
  );
}

function ChangelogSection() {
  const [entries, setEntries] = useState<{ id: number; version: string; date: string; type: "feat" | "fix" | "improve" | "break"; text: string }[]>([]);
  const [form, setForm] = useState({ version: "", date: new Date().toISOString().split("T")[0], type: "feat" as "feat" | "fix" | "improve" | "break", text: "" });

  const typeConfig = {
    feat: { label: "✨ Feature", color: "#6366f1", bg: "#eef2ff" },
    fix: { label: "🐛 Fix", color: "#ef4444", bg: "#fee2e2" },
    improve: { label: "⚡ Improve", color: "#f59e0b", bg: "#fef3c7" },
    break: { label: "💥 Breaking", color: "#dc2626", bg: "#fee2e2" },
  };

  const add = () => {
    if (!form.text.trim() || !form.version.trim()) return;
    setEntries(prev => [{ id: Date.now(), ...form }, ...prev]);
    setForm(prev => ({ ...prev, text: "" }));
  };

  const grouped = entries.reduce((acc, e) => {
    const key = e.version;
    if (!acc[key]) acc[key] = { version: e.version, date: e.date, items: [] };
    acc[key].items.push(e);
    return acc;
  }, {} as Record<string, { version: string; date: string; items: typeof entries }>);

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <GitCommit size={15} color="#8b5cf6" />
        <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Changelog Entries</p>
      </div>

      {/* Add form */}
      <div style={{ background: "#f8fafc", borderRadius: 10, padding: 14, border: "1px solid var(--border)", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <input value={form.version} onChange={(e) => setForm(p => ({ ...p, version: e.target.value }))} placeholder="v1.0.0" style={{ width: 90, border: "1px solid var(--border)", borderRadius: 8, padding: "6px 10px", fontSize: 12, fontFamily: "monospace", outline: "none", background: "white", color: "var(--text-primary)" }} onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")} onBlur={(e) => (e.target.style.borderColor = "var(--border)")} />
          <input type="date" value={form.date} onChange={(e) => setForm(p => ({ ...p, date: e.target.value }))} style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "6px 10px", fontSize: 12, outline: "none", background: "white", color: "var(--text-primary)" }} />
          <select value={form.type} onChange={(e) => setForm(p => ({ ...p, type: e.target.value as "feat" | "fix" | "improve" | "break" }))} style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "6px 10px", fontSize: 12, outline: "none", background: "white", color: "var(--text-primary)" }}>
            <option value="feat">✨ Feature</option>
            <option value="fix">🐛 Fix</option>
            <option value="improve">⚡ Improve</option>
            <option value="break">💥 Breaking</option>
          </select>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={form.text} onChange={(e) => setForm(p => ({ ...p, text: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Describe perubahan..." style={{ flex: 1, border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", fontSize: 12, outline: "none", background: "white", color: "var(--text-primary)" }} onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")} onBlur={(e) => (e.target.style.borderColor = "var(--border)")} />
          <motion.button onClick={add} disabled={!form.text.trim() || !form.version.trim()} whileHover={{ scale: 1.03 }} style={{ padding: "6px 14px", borderRadius: 8, border: "none", background: form.text.trim() && form.version.trim() ? "var(--indigo)" : "#e2e8f0", color: form.text.trim() && form.version.trim() ? "white" : "#94a3b8", cursor: form.text.trim() && form.version.trim() ? "pointer" : "default", fontSize: 12, fontWeight: 600 }}>
            + Tambah
          </motion.button>
        </div>
      </div>

      {/* Grouped by version */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {Object.values(grouped).map((group) => (
          <div key={group.version} style={{ border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
            <div style={{ padding: "10px 14px", background: "#f8fafc", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 10 }}>
              <code style={{ fontSize: 13, fontWeight: 800, color: "#8b5cf6" }}>{group.version}</code>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{group.date}</span>
            </div>
            <div style={{ padding: "8px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
              {group.items.map((item) => (
                <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: typeConfig[item.type].color, background: typeConfig[item.type].bg, padding: "2px 8px", borderRadius: 99, flexShrink: 0 }}>
                    {typeConfig[item.type].label}
                  </span>
                  <p style={{ flex: 1, fontSize: 12, color: "var(--text-primary)" }}>{item.text}</p>
                  <button onClick={() => setEntries(prev => prev.filter(e => e.id !== item.id))} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, opacity: 0.4 }}>
                    <X size={11} color="#ef4444" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
        {Object.keys(grouped).length === 0 && <p style={{ fontSize: 12, color: "var(--text-muted)", padding: "8px 0" }}>Belum ada changelog entries.</p>}
      </div>
    </div>
  );
}

export default function KnowledgePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>("development");
  const [localContent, setLocalContent] = useState<Record<string, string>>({});
  const [savingTab, setSavingTab] = useState<string | null>(null);
  const [savedTab, setSavedTab] = useState<string | null>(null);
  const [processingTab, setProcessingTab] = useState<string | null>(null);
  const [processedTab, setProcessedTab] = useState<string | null>(null);
  const [uploadingTab, setUploadingTab] = useState<string | null>(null);
  const [analyzingImage, setAnalyzingImage] = useState<string | null>(null);
  const [deletingImage, setDeletingImage] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<KBImage | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  const { data: kbData, isLoading } = useQuery<KBData>({
    queryKey: ["knowledge", id],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/knowledge/${id}`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load knowledge base");
      return res.json();
    },
  });

  // Derive server content as defaults — overridden by localContent once user types
  const serverContent = useMemo(() => {
    if (!kbData) return {} as Record<string, string>;
    return Object.fromEntries(
      TABS.map(({ key }) => [key, kbData[key]?.content || ""])
    );
  }, [kbData]);

  const currentTab = kbData?.[activeTab];
  const images = currentTab?.images || [];
  const imageCount = images.length;
  const tabInfo = TABS.find((t) => t.key === activeTab)!;

  // Auto-save with 2s debounce
  const handleContentChange = useCallback(
    (value: string) => {
      setLocalContent((prev) => ({ ...prev, [activeTab]: value }));
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(async () => {
        setSavingTab(activeTab);
        try {
          const res = await fetch(`${BASE_URL}/knowledge/${id}/${activeTab}`, {
            method: "PUT",
            headers: { ...authHeaders(), "Content-Type": "application/json" },
            body: JSON.stringify({ content: value }),
          });
          if (!res.ok) throw new Error("Save failed");
          setSavedTab(activeTab);
          setTimeout(() => setSavedTab(null), 2000);
          queryClient.invalidateQueries({ queryKey: ["knowledge", id] });
        } catch {
          setError("Gagal menyimpan konten. Coba lagi.");
        } finally {
          setSavingTab(null);
        }
      }, 2000);
    },
    [activeTab, id, queryClient]
  );

  // Upload image
  const handleUpload = useCallback(
    async (file: File) => {
      if (!file) return;
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        setError("Format tidak didukung. Gunakan PNG, JPG, atau WebP.");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError("Ukuran file melebihi 5MB.");
        return;
      }
      if (imageCount >= 20) {
        setError("Maksimal 20 gambar per tab.");
        return;
      }
      setError(null);
      setUploadingTab(activeTab);
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(`${BASE_URL}/knowledge/${id}/${activeTab}/images`, {
          method: "POST",
          headers: authHeaders(),
          body: form,
        });
        if (!res.ok) throw new Error("Upload failed");
        queryClient.invalidateQueries({ queryKey: ["knowledge", id] });
      } catch {
        setError("Gagal mengupload gambar.");
      } finally {
        setUploadingTab(null);
      }
    },
    [activeTab, id, imageCount, queryClient]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleUpload(file);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleUpload(file);
  };

  // Analyze image with AI
  const handleAnalyze = async (imageId: string) => {
    setAnalyzingImage(imageId);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/knowledge/${id}/${activeTab}/analyze-image`, {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ image_id: imageId }),
      });
      if (!res.ok) throw new Error("Analyze failed");
      queryClient.invalidateQueries({ queryKey: ["knowledge", id] });
    } catch {
      setError("Gagal menganalisis gambar.");
    } finally {
      setAnalyzingImage(null);
    }
  };

  // Delete image
  const handleDeleteImage = async (imageId: string) => {
    setDeletingImage(imageId);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/knowledge/images/${imageId}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Delete failed");
      queryClient.invalidateQueries({ queryKey: ["knowledge", id] });
    } catch {
      setError("Gagal menghapus gambar.");
    } finally {
      setDeletingImage(null);
    }
  };

  // Process tab → memories
  const handleProcess = async () => {
    setProcessingTab(activeTab);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/knowledge/${id}/${activeTab}/process`, {
        method: "POST",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Process failed");
      setProcessedTab(activeTab);
      setTimeout(() => setProcessedTab(null), 3000);
      queryClient.invalidateQueries({ queryKey: ["knowledge", id] });
    } catch {
      setError("Gagal memproses tab ke memory.");
    } finally {
      setProcessingTab(null);
    }
  };

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Knowledge Base" subtitle="Dokumentasi teknikal project yang dibaca AI saat call & demo" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Back nav */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Link
              href={`/projects/${id}`}
              style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}
            >
              <ArrowLeft size={14} /> Kembali ke Project
            </Link>
            <Link href={`/projects/${id}/demo`}>
              <motion.button
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                className="btn-primary"
                style={{ fontSize: 12 }}
              >
                <Sparkles size={13} /> Generate Demo Plan
              </motion.button>
            </Link>
          </div>

          {/* Error banner */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                style={{ background: "#fff5f5", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 16px", display: "flex", alignItems: "center", gap: 8 }}
              >
                <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>{error}</span>
                <button onClick={() => setError(null)} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2 }}>
                  <X size={13} color="#dc2626" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {isLoading ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 60 }}>
              <Loader2 size={22} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
            </div>
          ) : (
            <>
              {/* Tab bar */}
              <div style={{
                display: "flex", gap: 2, background: "var(--card-bg)", borderRadius: 12, padding: 4,
                border: "1px solid var(--border)", width: "fit-content",
              }}>
                {TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.key;
                  const tabKB = kbData?.[tab.key];
                  return (
                    <button
                      key={tab.key}
                      onClick={() => setActiveTab(tab.key)}
                      style={{
                        display: "flex", alignItems: "center", gap: 7,
                        padding: "8px 16px", borderRadius: 9, border: "none", cursor: "pointer",
                        fontSize: 13, fontWeight: 600,
                        background: isActive ? "var(--indigo)" : "transparent",
                        color: isActive ? "white" : "var(--text-secondary)",
                        transition: "all 0.15s", position: "relative",
                      }}
                    >
                      <Icon size={14} />
                      {tab.label}
                      {tabKB?.is_processed && (
                        <span style={{
                          width: 6, height: 6, borderRadius: "50%",
                          background: isActive ? "rgba(255,255,255,0.7)" : "#22c55e",
                          flexShrink: 0,
                        }} />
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
                  transition={{ duration: 0.18 }}
                  style={{ display: "flex", flexDirection: "column", gap: 16 }}
                >
                  {/* Tab header */}
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: 12,
                      background: tabInfo.bg, display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      <tabInfo.icon size={18} color={tabInfo.color} />
                    </div>
                    <div>
                      <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>{tabInfo.label}</p>
                      <p style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {activeTab === "development" && "Arsitektur, tech stack, endpoint API, skema database"}
                        {activeTab === "testing" && "Test case, bug yang diketahui, edge case"}
                        {activeTab === "deployment" && "Infrastruktur, env variables, pipeline CI/CD"}
                        {activeTab === "maintenance" && "Troubleshooting, task rutin, monitoring"}
                        {activeTab === "changelog" && "History perubahan, keputusan teknikal"}
                      </p>
                    </div>
                    {/* Save status */}
                    <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}>
                      {savingTab === activeTab && (
                        <span style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>
                          <Loader2 size={11} style={{ animation: "spin 1s linear infinite" }} /> Menyimpan...
                        </span>
                      )}
                      {savedTab === activeTab && (
                        <motion.span
                          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                          style={{ fontSize: 11, color: "#22c55e", display: "flex", alignItems: "center", gap: 4 }}
                        >
                          <CheckCircle size={11} /> Tersimpan
                        </motion.span>
                      )}
                    </div>
                  </div>

                  {/* Tab-specific structured section */}
                  {activeTab === "testing" && <TestingSection />}
                  {activeTab === "deployment" && <DeploymentSection />}
                  {activeTab === "changelog" && <ChangelogSection />}

                  {/* Text editor */}
                  <div className="card" style={{ padding: 20 }}>
                    <textarea
                      value={localContent[activeTab] ?? serverContent[activeTab] ?? ""}
                      onChange={(e) => handleContentChange(e.target.value)}
                      placeholder={`Tulis dokumentasi ${tabInfo.label.toLowerCase()} di sini...\n\nContoh untuk Development:\n- Arsitektur: Next.js frontend + FastAPI backend\n- Database: PostgreSQL + pgvector\n- API endpoints: GET /projects, POST /projects, ...\n- Environment vars: DATABASE_URL, OPENAI_KEY, ...\n\nAuto-save aktif — perubahan disimpan otomatis dalam 2 detik.`}
                      style={{
                        width: "100%", minHeight: 280, resize: "vertical",
                        border: "1px solid var(--border)", borderRadius: 10,
                        padding: "14px 16px", fontSize: 13, color: "var(--text-primary)",
                        background: "#f8fafc", outline: "none", fontFamily: "inherit",
                        lineHeight: 1.8, transition: "border-color 0.15s, background 0.15s",
                        boxSizing: "border-box",
                      }}
                      onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                      onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                    />
                    <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {(localContent[activeTab] ?? serverContent[activeTab] ?? "").length.toLocaleString()} karakter · Auto-save aktif
                      </span>
                    </div>
                  </div>

                  {/* Image section */}
                  <div className="card" style={{ padding: 20 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <ImageIcon size={16} color="var(--text-muted)" />
                        <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Gambar</p>
                      </div>
                      <span style={{
                        fontSize: 12, fontWeight: 700,
                        color: imageCount >= 20 ? "#ef4444" : imageCount >= 15 ? "#f59e0b" : "var(--indigo)",
                        background: imageCount >= 20 ? "#fee2e2" : imageCount >= 15 ? "#fef3c7" : "var(--indigo-light)",
                        padding: "3px 10px", borderRadius: 99,
                      }}>
                        {imageCount}/20 gambar
                      </span>
                    </div>

                    {/* Drop zone */}
                    <div
                      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={handleDrop}
                      onClick={() => imageCount < 20 && fileInputRef.current?.click()}
                      style={{
                        border: `2px dashed ${dragOver ? "var(--indigo)" : "var(--border)"}`,
                        borderRadius: 12, padding: "24px 16px",
                        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8,
                        background: dragOver ? "var(--indigo-light)" : "#f8fafc",
                        cursor: imageCount >= 20 ? "not-allowed" : "pointer",
                        transition: "all 0.15s", marginBottom: 16, opacity: imageCount >= 20 ? 0.5 : 1,
                      }}
                    >
                      {uploadingTab === activeTab ? (
                        <Loader2 size={22} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
                      ) : (
                        <Upload size={22} color={dragOver ? "var(--indigo)" : "var(--text-muted)"} />
                      )}
                      <p style={{ fontSize: 13, fontWeight: 600, color: dragOver ? "var(--indigo)" : "var(--text-secondary)" }}>
                        {uploadingTab === activeTab
                          ? "Mengupload..."
                          : imageCount >= 20
                            ? "Slot gambar penuh (20/20)"
                            : "Drag & drop atau klik untuk upload"}
                      </p>
                      <p style={{ fontSize: 11, color: "var(--text-muted)" }}>PNG, JPG, WebP — Maks 5MB</p>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      style={{ display: "none" }}
                      onChange={handleFileInputChange}
                    />

                    {/* Image grid */}
                    {images.length > 0 && (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 12 }}>
                        {images.map((img) => (
                          <motion.div
                            key={img.id}
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            style={{
                              border: "1px solid var(--border)", borderRadius: 10,
                              overflow: "hidden", background: "#f8fafc",
                              position: "relative",
                            }}
                          >
                            {/* Thumbnail */}
                            <div
                              onClick={() => setSelectedImage(img)}
                              style={{ cursor: "pointer", height: 120, overflow: "hidden", background: "#f1f5f9" }}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.image_url}
                                alt={img.filename}
                                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                              />
                            </div>

                            {/* Image info */}
                            <div style={{ padding: "8px 10px" }}>
                              <p style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {img.filename}
                              </p>
                              {img.is_processed && (
                                <span style={{ fontSize: 10, fontWeight: 700, color: "#22c55e", background: "#dcfce7", padding: "1px 6px", borderRadius: 99, display: "inline-block", marginBottom: 6 }}>
                                  ✓ Analyzed
                                </span>
                              )}
                              {/* Actions */}
                              <div style={{ display: "flex", gap: 4 }}>
                                <button
                                  onClick={() => handleAnalyze(img.id)}
                                  disabled={!!analyzingImage}
                                  style={{
                                    flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 4,
                                    border: "1px solid var(--border)", borderRadius: 6, padding: "4px 6px",
                                    background: "white", cursor: analyzingImage ? "default" : "pointer",
                                    fontSize: 10, fontWeight: 600, color: "var(--indigo)",
                                    opacity: analyzingImage === img.id ? 0.7 : 1,
                                  }}
                                >
                                  {analyzingImage === img.id
                                    ? <Loader2 size={10} style={{ animation: "spin 1s linear infinite" }} />
                                    : <Sparkles size={10} />
                                  }
                                  Analyze
                                </button>
                                <button
                                  onClick={() => handleDeleteImage(img.id)}
                                  disabled={!!deletingImage}
                                  style={{
                                    width: 28, display: "flex", alignItems: "center", justifyContent: "center",
                                    border: "1px solid #fca5a5", borderRadius: 6, padding: "4px",
                                    background: "#fff5f5", cursor: deletingImage ? "default" : "pointer",
                                    opacity: deletingImage === img.id ? 0.7 : 1,
                                  }}
                                >
                                  {deletingImage === img.id
                                    ? <Loader2 size={10} color="#ef4444" style={{ animation: "spin 1s linear infinite" }} />
                                    : <Trash2 size={10} color="#ef4444" />
                                  }
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    )}

                    {images.length === 0 && (
                      <p style={{ fontSize: 12, color: "var(--text-muted)", textAlign: "center", padding: "8px 0" }}>
                        Belum ada gambar di tab ini.
                      </p>
                    )}
                  </div>

                  {/* Process to Memory button */}
                  <div className="card" style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Process to Memory</p>
                      <p style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        Konversi konten tab ini (teks + deskripsi gambar) menjadi AI memories yang bisa digunakan saat call & assistant.
                      </p>
                    </div>
                    <motion.button
                      onClick={handleProcess}
                      disabled={processingTab === activeTab}
                      whileHover={{ scale: processingTab ? 1 : 1.03 }}
                      whileTap={{ scale: processingTab ? 1 : 0.97 }}
                      className="btn-primary"
                    >
                      {processingTab === activeTab ? (
                        <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> Processing...</>
                      ) : processedTab === activeTab ? (
                        <><CheckCircle size={14} /> Berhasil Diproses!</>
                      ) : (
                        <><Database size={14} /> Process to Memory</>
                      )}
                    </motion.button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </>
          )}
        </div>
      </main>

      {/* Image preview modal */}
      <AnimatePresence>
        {selectedImage && (
          <ImageModal image={selectedImage} onClose={() => setSelectedImage(null)} />
        )}
      </AnimatePresence>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
