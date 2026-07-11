"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Plus, Trash2, Edit2, Copy, Check, X, FileText, Save } from "lucide-react";

interface Template {
  id: string;
  title: string;
  label: string;
  content: string;
  created_at: string;
}

function TemplateCard({
  template,
  onDelete,
  onEdit,
}: {
  template: Template;
  onDelete: (id: string) => void;
  onEdit: (template: Template) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(template.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="card"
      style={{ padding: 0, overflow: "hidden" }}
    >
      <div style={{ padding: "12px 18px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <FileText size={14} color="var(--indigo)" />
          </div>
          <div>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{template.title}</p>
            <span style={{ fontSize: 10, fontWeight: 700, color: "var(--indigo)", background: "var(--indigo-light)", padding: "2px 8px", borderRadius: 99 }}>
              {template.label}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            onClick={handleCopy}
            style={{
              width: 32, height: 32, borderRadius: 8, border: "1px solid var(--border)",
              background: copied ? "#dcfce7" : "white", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            {copied ? <Check size={13} color="#16a34a" /> : <Copy size={13} color="var(--text-muted)" />}
          </button>
          <button
            onClick={() => onEdit(template)}
            style={{
              width: 32, height: 32, borderRadius: 8, border: "1px solid var(--border)",
              background: "white", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <Edit2 size={13} color="var(--text-muted)" />
          </button>
          <button
            onClick={() => onDelete(template.id)}
            style={{
              width: 32, height: 32, borderRadius: 8, border: "1px solid #fca5a5",
              background: "#fff5f5", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <Trash2 size={13} color="#ef4444" />
          </button>
        </div>
      </div>
      <div style={{ padding: "14px 18px" }}>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>
          {template.content}
        </p>
      </div>
    </motion.div>
  );
}

function TemplateModal({
  initial,
  onClose,
  onSave,
}: {
  initial?: Template;
  onClose: () => void;
  onSave: (data: { title: string; label: string; content: string }) => void;
}) {
  const [title, setTitle] = useState(initial?.title || "");
  const [label, setLabel] = useState(initial?.label || "");
  const [content, setContent] = useState(initial?.content || "");

  const isValid = title.trim() && label.trim() && content.trim();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 1000, padding: 24,
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "white", borderRadius: 16, padding: 24,
          width: "100%", maxWidth: 560,
          boxShadow: "0 24px 64px rgba(0,0,0,0.2)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <p style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>
            {initial ? "Edit Template" : "Template Baru"}
          </p>
          <button onClick={onClose} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 4 }}>
            <X size={18} color="var(--text-muted)" />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
              Judul Template
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Jawaban Scope Creep"
              style={{
                width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "9px 12px",
                fontSize: 13, color: "var(--text-primary)", outline: "none", background: "#f8fafc",
                fontFamily: "inherit", boxSizing: "border-box",
              }}
              onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
              onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
              Label / Kategori
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Contoh: Negosiasi, Teknikal, Follow-up..."
              style={{
                width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "9px 12px",
                fontSize: 13, color: "var(--text-primary)", outline: "none", background: "#f8fafc",
                fontFamily: "inherit", boxSizing: "border-box",
              }}
              onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
              onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
              Isi Template
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Tulis jawaban/template yang sudah terbukti efektif..."
              rows={6}
              style={{
                width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "9px 12px",
                fontSize: 13, color: "var(--text-primary)", outline: "none", background: "#f8fafc",
                fontFamily: "inherit", resize: "vertical", lineHeight: 1.7, boxSizing: "border-box",
              }}
              onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
              onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
            />
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
          <button
            onClick={onClose}
            style={{ padding: "9px 18px", borderRadius: 10, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)" }}
          >
            Batal
          </button>
          <motion.button
            onClick={() => isValid && onSave({ title, label, content })}
            disabled={!isValid}
            whileHover={{ scale: isValid ? 1.03 : 1 }}
            whileTap={{ scale: isValid ? 0.97 : 1 }}
            className="btn-primary"
            style={{ opacity: isValid ? 1 : 0.5 }}
          >
            <Save size={13} /> Simpan Template
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function TemplatesPage() {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | undefined>();
  const [search, setSearch] = useState("");

  const { data: templates = [], isLoading } = useQuery<Template[]>({
    queryKey: ["templates"],
    queryFn: () => api.get("/templates").then((r) => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (data: { title: string; label: string; content: string }) => api.post("/templates", data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["templates"] }); setShowModal(false); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Template> }) => api.put(`/templates/${id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["templates"] }); setEditingTemplate(undefined); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/templates/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["templates"] }),
  });

  const filtered = templates.filter((t) =>
    t.title.toLowerCase().includes(search.toLowerCase()) ||
    t.label.toLowerCase().includes(search.toLowerCase()) ||
    t.content.toLowerCase().includes(search.toLowerCase())
  );

  const labels = [...new Set(templates.map((t) => t.label))];

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Template Library" subtitle="Koleksi jawaban yang sudah terbukti efektif — reuse kapan saja" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Top bar */}
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari template..."
              style={{
                flex: 1, border: "1px solid var(--border)", borderRadius: 10, padding: "9px 14px",
                fontSize: 13, color: "var(--text-primary)", outline: "none", background: "white",
                fontFamily: "inherit",
              }}
              onFocus={(e) => e.target.style.borderColor = "var(--indigo)"}
              onBlur={(e) => e.target.style.borderColor = "var(--border)"}
            />
            <motion.button
              onClick={() => { setEditingTemplate(undefined); setShowModal(true); }}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
              className="btn-primary"
            >
              <Plus size={14} /> Template Baru
            </motion.button>
          </div>

          {/* Label filter pills */}
          {labels.length > 0 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {labels.map((label) => (
                <button
                  key={label}
                  onClick={() => setSearch(label)}
                  style={{
                    padding: "4px 12px", borderRadius: 99, border: "1px solid var(--border)",
                    background: search === label ? "var(--indigo)" : "white",
                    color: search === label ? "white" : "var(--text-secondary)",
                    cursor: "pointer", fontSize: 12, fontWeight: 600, transition: "all 0.15s",
                  }}
                >
                  {label}
                </button>
              ))}
              {search && (
                <button
                  onClick={() => setSearch("")}
                  style={{
                    padding: "4px 12px", borderRadius: 99, border: "1px solid var(--border)",
                    background: "white", color: "var(--text-muted)",
                    cursor: "pointer", fontSize: 12, fontWeight: 600,
                  }}
                >
                  × Reset
                </button>
              )}
            </div>
          )}

          {/* Template list */}
          {isLoading ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 60 }}>
              <div style={{ width: 24, height: 24, border: "2px solid var(--indigo)", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
            </div>
          ) : filtered.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="card"
              style={{ padding: "60px 24px", textAlign: "center" }}
            >
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--indigo-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                <FileText size={24} color="var(--indigo)" />
              </div>
              <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>
                {search ? "Tidak ada template yang cocok" : "Belum ada template"}
              </p>
              <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6, maxWidth: 360, margin: "0 auto 20px" }}>
                Simpan jawaban yang sudah terbukti efektif agar bisa digunakan lagi di project lain.
              </p>
              {!search && (
                <motion.button
                  onClick={() => setShowModal(true)}
                  whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                  className="btn-primary"
                >
                  <Plus size={14} /> Buat Template Pertama
                </motion.button>
              )}
            </motion.div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>{filtered.length} template</p>
              <AnimatePresence>
                {filtered.map((template) => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    onDelete={(id) => deleteMutation.mutate(id)}
                    onEdit={(t) => { setEditingTemplate(t); setShowModal(true); }}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </main>

      {/* Modal */}
      <AnimatePresence>
        {showModal && (
          <TemplateModal
            initial={editingTemplate}
            onClose={() => { setShowModal(false); setEditingTemplate(undefined); }}
            onSave={(data) => {
              if (editingTemplate) {
                updateMutation.mutate({ id: editingTemplate.id, data });
              } else {
                createMutation.mutate(data);
              }
              setShowModal(false);
            }}
          />
        )}
      </AnimatePresence>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
