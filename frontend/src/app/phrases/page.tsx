"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  BookOpen, Plus, Trash2, Edit2, Save, X, Loader2, Search,
  Check, Copy, ChevronDown, ChevronUp, Globe2, MessageCircle,
} from "lucide-react";

interface Phrase {
  id: string;
  label: string;
  content_en: string;
  content_id: string;
  context?: string;
  display_order: number;
}

interface PhraseForm {
  label: string;
  content_en: string;
  content_id: string;
  context: string;
}

const defaultForm: PhraseForm = { label: "", content_en: "", content_id: "", context: "" };

const CONTEXT_COLORS: Record<string, { color: string; bg: string }> = {
  pricing: { color: "#f59e0b", bg: "#fef3c7" },
  timeline: { color: "#6366f1", bg: "#eef2ff" },
  objection: { color: "#ef4444", bg: "#fee2e2" },
  closing: { color: "#22c55e", bg: "#dcfce7" },
  technical: { color: "#8b5cf6", bg: "#f3e8ff" },
  greeting: { color: "#0ea5e9", bg: "#e0f2fe" },
  followup: { color: "#f97316", bg: "#fff7ed" },
};

function PhraseCard({ phrase, onEdit, onDelete }: {
  phrase: Phrase;
  onEdit: (p: Phrase) => void;
  onDelete: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copiedEn, setCopiedEn] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const ctx = phrase.context ? CONTEXT_COLORS[phrase.context] : undefined;

  const copyEn = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(phrase.content_en);
    setCopiedEn(true);
    setTimeout(() => setCopiedEn(false), 1800);
  };
  const copyId = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(phrase.content_id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      style={{
        background: "white", borderRadius: 14, border: "1px solid var(--border)",
        boxShadow: "var(--shadow-sm)", marginBottom: 10, overflow: "hidden",
      }}
    >
      {/* Header row */}
      <div
        onClick={() => setExpanded(!expanded)}
        style={{
          display: "flex", alignItems: "center", gap: 12,
          padding: "14px 18px", cursor: "pointer", transition: "background 0.12s",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = "#fafafa")}
        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
      >
        <div style={{
          width: 36, height: 36, borderRadius: 10, flexShrink: 0,
          background: ctx ? ctx.bg : "var(--indigo-light)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 15,
        }}>
          💬
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{phrase.label}</p>
            {phrase.context && ctx && (
              <span style={{ fontSize: 10, fontWeight: 700, color: ctx.color, background: ctx.bg, padding: "2px 8px", borderRadius: 99 }}>
                {phrase.context}
              </span>
            )}
          </div>
          {!expanded && (
            <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 500 }}>
              {phrase.content_en}
            </p>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <motion.button
            onClick={(e) => { e.stopPropagation(); onEdit(phrase); }}
            whileHover={{ scale: 1.05 }}
            style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "5px 8px", background: "white", cursor: "pointer", display: "flex", alignItems: "center" }}
          >
            <Edit2 size={13} color="var(--text-muted)" />
          </motion.button>
          <motion.button
            onClick={(e) => { e.stopPropagation(); onDelete(phrase.id); }}
            whileHover={{ scale: 1.05 }}
            style={{ border: "1px solid #fca5a5", borderRadius: 8, padding: "5px 8px", background: "#fff5f5", cursor: "pointer", display: "flex", alignItems: "center" }}
          >
            <Trash2 size={13} color="#ef4444" />
          </motion.button>
          {expanded ? <ChevronUp size={14} color="var(--text-muted)" /> : <ChevronDown size={14} color="var(--text-muted)" />}
        </div>
      </div>

      {/* Expanded content */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: "hidden" }}
          >
            <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
              {/* English */}
              <div style={{ background: "#f8fafc", borderRadius: 10, padding: "12px 14px", border: "1px solid var(--border)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Globe2 size={13} color="var(--text-muted)" />
                    <span style={{ fontSize: 10, fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>🇺🇸 English</span>
                  </div>
                  <button onClick={copyEn} style={{ border: "none", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: copiedEn ? "#22c55e" : "var(--text-muted)" }}>
                    {copiedEn ? <Check size={12} /> : <Copy size={12} />}
                    {copiedEn ? "Copied!" : "Copy"}
                  </button>
                </div>
                <p style={{ fontSize: 13, color: "var(--text-primary)", lineHeight: 1.6 }}>{phrase.content_en}</p>
              </div>

              {/* Indonesian */}
              <div style={{ background: "#f0f4ff", borderRadius: 10, padding: "12px 14px", border: "1px solid #c7d2fe" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <MessageCircle size={13} color="var(--indigo)" />
                    <span style={{ fontSize: 10, fontWeight: 800, color: "var(--indigo)", textTransform: "uppercase", letterSpacing: "0.06em" }}>🇮🇩 Bahasa Indonesia</span>
                  </div>
                  <button onClick={copyId} style={{ border: "none", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: copiedId ? "#22c55e" : "var(--indigo)" }}>
                    {copiedId ? <Check size={12} /> : <Copy size={12} />}
                    {copiedId ? "Copied!" : "Copy"}
                  </button>
                </div>
                <p style={{ fontSize: 13, color: "#1e1b4b", lineHeight: 1.6, fontWeight: 600 }}>{phrase.content_id}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function PhraseFormModal({ initialData, phraseId, onClose }: {
  initialData?: PhraseForm;
  phraseId?: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<PhraseForm>(initialData || defaultForm);

  const saveMutation = useMutation({
    mutationFn: () =>
      phraseId
        ? api.put(`/phrases/${phraseId}`, form).then((r) => r.data)
        : api.post("/phrases", form).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["phrases"] });
      onClose();
    },
  });

  const inputStyle = {
    width: "100%", border: "1px solid var(--border)", borderRadius: 8,
    padding: "8px 12px", fontSize: 13, color: "var(--text-primary)",
    background: "#f8fafc", outline: "none", fontFamily: "inherit",
    marginTop: 6, transition: "border-color 0.15s, background 0.15s",
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 24 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        transition={{ type: "spring", stiffness: 400, damping: 30 }}
        style={{ width: "100%", maxWidth: 520, background: "white", borderRadius: 20, border: "1px solid var(--border)", boxShadow: "0 24px 64px rgba(0,0,0,0.18)", overflow: "hidden" }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 24px", borderBottom: "1px solid var(--border)" }}>
          <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>
            {phraseId ? "Edit Phrase" : "Tambah Phrase Baru"}
          </p>
          <button onClick={onClose} style={{ border: "none", background: "#f1f5f9", borderRadius: 8, cursor: "pointer", padding: 7, display: "flex" }}>
            <X size={14} color="var(--text-secondary)" />
          </button>
        </div>

        <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
          {[
            { label: "Label / Nama", key: "label", placeholder: "Contoh: Tolak scope creep dengan sopan" },
            { label: "Context (opsional)", key: "context", placeholder: "pricing, timeline, objection, closing..." },
          ].map((f) => (
            <div key={f.key}>
              <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{f.label}</label>
              <input
                type="text"
                value={form[f.key as keyof PhraseForm]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                placeholder={f.placeholder}
                style={inputStyle}
                onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
              />
            </div>
          ))}

          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>🇺🇸 English Version</label>
            <textarea
              value={form.content_en}
              onChange={(e) => setForm({ ...form, content_en: e.target.value })}
              placeholder="I understand your concern, but this falls outside the original scope we agreed upon..."
              style={{ ...inputStyle, minHeight: 90, resize: "vertical", lineHeight: 1.6 }}
              onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
              onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
            />
          </div>

          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#4338ca", textTransform: "uppercase", letterSpacing: "0.06em" }}>🇮🇩 Bahasa Indonesia</label>
            <textarea
              value={form.content_id}
              onChange={(e) => setForm({ ...form, content_id: e.target.value })}
              placeholder="Saya mengerti kekhawatiran Anda, tapi ini di luar scope awal yang kita sepakati..."
              style={{ ...inputStyle, minHeight: 90, resize: "vertical", lineHeight: 1.6, borderColor: "#c7d2fe", background: "#f0f4ff" }}
              onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
              onBlur={(e) => { e.target.style.borderColor = "#c7d2fe"; e.target.style.background = "#f0f4ff"; }}
            />
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
            <motion.button
              onClick={() => saveMutation.mutate()}
              disabled={!form.label || !form.content_en || !form.content_id || saveMutation.isPending}
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
              className="btn-primary"
              style={{ opacity: !form.label || !form.content_en || !form.content_id ? 0.5 : 1 }}
            >
              {saveMutation.isPending
                ? <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Menyimpan...</>
                : <><Save size={13} /> Simpan Phrase</>
              }
            </motion.button>
            <button onClick={onClose} style={{ padding: "8px 16px", borderRadius: 10, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 13, color: "var(--text-secondary)", fontWeight: 600 }}>
              Batal
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function PhrasesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editPhrase, setEditPhrase] = useState<Phrase | null>(null);
  const [filterCtx, setFilterCtx] = useState("all");

  const { data: phrases = [], isLoading } = useQuery<Phrase[]>({
    queryKey: ["phrases"],
    queryFn: () => api.get("/phrases").then((r) => r.data),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/phrases/${id}`).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["phrases"] }),
  });

  const filtered = phrases.filter((p: Phrase) => {
    const matchSearch = !search ||
      p.label.toLowerCase().includes(search.toLowerCase()) ||
      p.content_en.toLowerCase().includes(search.toLowerCase()) ||
      p.content_id.toLowerCase().includes(search.toLowerCase());
    const matchCtx = filterCtx === "all" || p.context === filterCtx;
    return matchSearch && matchCtx;
  });

  const contexts = [...new Set(phrases.map((p: Phrase) => p.context).filter(Boolean))];

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Phrase Bank" subtitle="Kumpulan kalimat siap pakai untuk situasi apapun" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Stats + toolbar */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="card"
            style={{ padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {/* Search */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 10, padding: "7px 12px", width: 220 }}>
                <Search size={13} color="var(--text-muted)" />
                <input
                  placeholder="Cari phrase..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ border: "none", background: "transparent", fontSize: 13, outline: "none", color: "var(--text-primary)", width: "100%" }}
                />
              </div>

              {/* Context filter */}
              <div style={{ display: "flex", gap: 4, background: "#f8fafc", borderRadius: 10, padding: 4, border: "1px solid var(--border)" }}>
                <button
                  onClick={() => setFilterCtx("all")}
                  style={{ padding: "4px 12px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 600, background: filterCtx === "all" ? "var(--indigo)" : "transparent", color: filterCtx === "all" ? "white" : "var(--text-secondary)", transition: "all 0.15s" }}
                >
                  All ({phrases.length})
                </button>
                {contexts.map((ctx) => {
                  const cfg = ctx ? CONTEXT_COLORS[ctx] : undefined;
                  return (
                    <button
                      key={ctx}
                      onClick={() => setFilterCtx(ctx || "all")}
                      style={{ padding: "4px 10px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 600, background: filterCtx === ctx ? (cfg?.bg || "var(--indigo-light)") : "transparent", color: filterCtx === ctx ? (cfg?.color || "var(--indigo)") : "var(--text-secondary)", transition: "all 0.15s" }}
                    >
                      {ctx}
                    </button>
                  );
                })}
              </div>
            </div>

            <motion.button
              onClick={() => { setEditPhrase(null); setShowForm(true); }}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
              className="btn-primary"
            >
              <Plus size={14} /> Tambah Phrase
            </motion.button>
          </motion.div>

          {/* Contoh phrase — referensi, bukan data nyata */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <div style={{ width: 3, height: 14, borderRadius: 99, background: "var(--indigo)" }} />
              <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Contoh Phrase</p>
              <span style={{ fontSize: 10, color: "var(--text-muted)", background: "#f1f5f9", padding: "2px 8px", borderRadius: 99 }}>referensi saja</span>
            </div>
            <div style={{ border: "1.5px dashed var(--border)", borderRadius: 14, padding: 18, background: "#fafbff", display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: "#fee2e2", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <MessageCircle size={14} color="#ef4444" />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Tolak Scope Creep</p>
                    <span style={{ fontSize: 10, fontWeight: 700, color: "#ef4444", background: "#fee2e2", padding: "2px 8px", borderRadius: 99 }}>objection</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <div style={{ background: "white", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px" }}>
                      <p style={{ fontSize: 10, fontWeight: 700, color: "#0ea5e9", marginBottom: 4 }}>🇺🇸 ENGLISH</p>
                      <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.6 }}>That&apos;s actually outside the scope we initially agreed on. I&apos;d be happy to discuss it as an additional feature with a separate quote.</p>
                    </div>
                    <div style={{ background: "white", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px" }}>
                      <p style={{ fontSize: 10, fontWeight: 700, color: "#6366f1", marginBottom: 4 }}>🇮🇩 BAHASA INDONESIA</p>
                      <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.6 }}>Itu sebenarnya di luar scope yang sudah kita sepakati. Saya senang mendiskusikannya sebagai fitur tambahan dengan penawaran terpisah.</p>
                    </div>
                  </div>
                </div>
              </div>
              <p style={{ fontSize: 11, color: "var(--text-muted)", textAlign: "center" }}>↑ Buat phrase seperti ini — label + konteks + dua bahasa. Saat call, tinggal klik Copy.</p>
            </div>
          </motion.div>

          {/* Phrase list */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            {isLoading ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 60 }}>
                <Loader2 size={22} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
              </div>
            ) : filtered.length === 0 ? (
              <div className="card" style={{ padding: "60px 24px", textAlign: "center" }}>
                <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                  <BookOpen size={24} color="var(--indigo)" />
                </div>
                <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>
                  {search ? "Tidak ada hasil" : "Phrase bank masih kosong"}
                </p>
                <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16 }}>
                  {search ? `Tidak ada phrase yang cocok dengan "${search}"` : "Tambahkan phrase pertama yang sering kamu pakai saat call."}
                </p>
                {!search && (
                  <motion.button
                    onClick={() => { setEditPhrase(null); setShowForm(true); }}
                    whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                    className="btn-primary"
                  >
                    <Plus size={13} /> Tambah Phrase Pertama
                  </motion.button>
                )}
              </div>
            ) : (
              <div>
                <p style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600, marginBottom: 12 }}>
                  {filtered.length} phrases{search ? ` untuk "${search}"` : ""}
                </p>
                <AnimatePresence>
                  {filtered.map((p: Phrase) => (
                    <PhraseCard
                      key={p.id}
                      phrase={p}
                      onEdit={(ph) => { setEditPhrase(ph); setShowForm(true); }}
                      onDelete={(id) => deleteMutation.mutate(id)}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </motion.div>
        </div>
      </main>

      {/* Form modal */}
      <AnimatePresence>
        {showForm && (
          <PhraseFormModal
            initialData={editPhrase ? { label: editPhrase.label, content_en: editPhrase.content_en, content_id: editPhrase.content_id, context: editPhrase.context || "" } : undefined}
            phraseId={editPhrase?.id}
            onClose={() => { setShowForm(false); setEditPhrase(null); }}
          />
        )}
      </AnimatePresence>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
