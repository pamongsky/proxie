"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  Brain, Save, Plus, Trash2, Loader2, CheckCircle,
  User, Shield, XOctagon, MessageCircle,
  Wand2,
} from "lucide-react";

type BrainTab = "identity" | "rules" | "donts" | "style" | "personal" | "sensitive" | "summary";

const TABS: { key: BrainTab; label: string; icon: React.ElementType; desc: string }[] = [
  { key: "identity", label: "Identity & CV", icon: User, desc: "Siapa kamu, skill, dan pengalaman" },
  { key: "rules", label: "Persona Rules", icon: Shield, desc: "Cara AI harus berbicara" },
  { key: "donts", label: "Don'ts", icon: XOctagon, desc: "Larangan absolut untuk AI" },
  { key: "style", label: "Communication Style", icon: MessageCircle, desc: "Gaya komunikasi dengan client" },
  { key: "personal", label: "Personal Context", icon: User, desc: "Info pribadi & work style" },
  { key: "sensitive", label: "Sensitive Fields", icon: Shield, desc: "Data yang butuh konfirmasi" },
  { key: "summary", label: "CV Summary", icon: Wand2, desc: "Preview spoken introduction" },
];

interface BrainData {
  id?: string;
  identity_text: string;
  persona_rules: string[];
  donts: DontRule[];
  communication_style: string;
  personal_context: string;
  work_style: string;
  availability: string;
  sensitive_fields: SensitiveField[];
}

interface DontRule {
  rule: string;
  type: "never_answer" | "ask_first";
}

interface SensitiveField {
  field: string;
  description: string;
}

function ListEditor({ items, onChange, placeholder }: {
  items: string[];
  onChange: (newItems: string[]) => void;
  placeholder: string;
}) {
  const [newItem, setNewItem] = useState("");

  const add = () => {
    if (!newItem.trim()) return;
    onChange([...items, newItem.trim()]);
    setNewItem("");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {items.map((item, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          style={{
            display: "flex", alignItems: "center", gap: 10,
            background: "#f8fafc", borderRadius: 10, padding: "10px 14px",
            border: "1px solid var(--border)",
          }}
        >
          <div style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--indigo)", flexShrink: 0 }} />
          <p style={{ flex: 1, fontSize: 13, color: "var(--text-primary)", lineHeight: 1.5 }}>{item}</p>
          <motion.button
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            whileHover={{ scale: 1.1 }}
            style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, opacity: 0.5, transition: "opacity 0.15s" }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.5")}
          >
            <Trash2 size={13} color="#ef4444" />
          </motion.button>
        </motion.div>
      ))}

      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder={placeholder}
          style={{
            flex: 1, border: "1px solid var(--border)", borderRadius: 10,
            padding: "9px 14px", fontSize: 13, outline: "none", background: "white",
            color: "var(--text-primary)",
          }}
          onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")}
          onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
        />
        <motion.button
          onClick={add}
          disabled={!newItem.trim()}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          style={{
            width: 38, height: 38, borderRadius: 10, border: "none",
            background: newItem.trim() ? "var(--indigo)" : "#e2e8f0",
            cursor: newItem.trim() ? "pointer" : "default",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            transition: "background 0.15s",
          }}
        >
          <Plus size={16} color={newItem.trim() ? "white" : "#94a3b8"} />
        </motion.button>
      </div>
    </div>
  );
}

function DontsEditor({ items, onChange }: {
  items: DontRule[];
  onChange: (newItems: DontRule[]) => void;
}) {
  const [newRule, setNewRule] = useState("");
  const [newType, setNewType] = useState<"never_answer" | "ask_first">("never_answer");

  const add = () => {
    if (!newRule.trim()) return;
    onChange([...items, { rule: newRule.trim(), type: newType }]);
    setNewRule("");
  };

  const toggleType = (i: number) => {
    const updated = [...items];
    updated[i] = { ...updated[i], type: updated[i].type === "never_answer" ? "ask_first" : "never_answer" };
    onChange(updated);
  };

  const remove = (i: number) => onChange(items.filter((_, j) => j !== i));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", gap: 12, marginBottom: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: "#fee2e2", border: "1px solid #fca5a5", display: "inline-block" }} />
          <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}>Never Answer — AI tidak pernah jawab</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: "#fef3c7", border: "1px solid #fde68a", display: "inline-block" }} />
          <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}>Ask First — AI tanya kamu dulu</span>
        </div>
      </div>

      {items.map((item, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          style={{
            display: "flex", alignItems: "center", gap: 10,
            background: item.type === "never_answer" ? "#fff5f5" : "#fffbeb",
            borderRadius: 10, padding: "10px 14px",
            border: `1px solid ${item.type === "never_answer" ? "#fca5a5" : "#fde68a"}`,
          }}
        >
          <button
            onClick={() => toggleType(i)}
            title="Klik untuk ganti tipe"
            style={{
              flexShrink: 0, border: "none", borderRadius: 6, cursor: "pointer",
              padding: "3px 8px", fontSize: 10, fontWeight: 700,
              background: item.type === "never_answer" ? "#fee2e2" : "#fef3c7",
              color: item.type === "never_answer" ? "#dc2626" : "#d97706",
              transition: "all 0.15s", whiteSpace: "nowrap",
            }}
          >
            {item.type === "never_answer" ? "Never" : "Ask First"}
          </button>
          <p style={{ flex: 1, fontSize: 13, color: "var(--text-primary)", lineHeight: 1.5 }}>{item.rule}</p>
          <motion.button
            onClick={() => remove(i)}
            whileHover={{ scale: 1.1 }}
            style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, opacity: 0.5 }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.5")}
          >
            <Trash2 size={13} color="#ef4444" />
          </motion.button>
        </motion.div>
      ))}

      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
        <select
          value={newType}
          onChange={(e) => setNewType(e.target.value as "never_answer" | "ask_first")}
          style={{
            border: "1px solid var(--border)", borderRadius: 10, padding: "9px 12px",
            fontSize: 12, fontWeight: 600, outline: "none", background: "white",
            color: "var(--text-primary)", cursor: "pointer", flexShrink: 0,
          }}
        >
          <option value="never_answer">Never Answer</option>
          <option value="ask_first">Ask First</option>
        </select>
        <input
          value={newRule}
          onChange={(e) => setNewRule(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="Tambah larangan baru..."
          style={{
            flex: 1, border: "1px solid var(--border)", borderRadius: 10,
            padding: "9px 14px", fontSize: 13, outline: "none", background: "white",
            color: "var(--text-primary)",
          }}
          onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")}
          onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
        />
        <motion.button
          onClick={add}
          disabled={!newRule.trim()}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          style={{
            width: 38, height: 38, borderRadius: 10, border: "none",
            background: newRule.trim() ? "var(--indigo)" : "#e2e8f0",
            cursor: newRule.trim() ? "pointer" : "default",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
          }}
        >
          <Plus size={16} color={newRule.trim() ? "white" : "#94a3b8"} />
        </motion.button>
      </div>
    </div>
  );
}

function CVSummaryTab() {
  const [summaries, setSummaries] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});

  const CONTEXTS = [
    { key: "client_call", label: "Client Call", emoji: "📞", desc: "Saat memperkenalkan diri ke client baru", color: "#6366f1", bg: "#eef2ff" },
    { key: "technical_interview", label: "Technical Interview", emoji: "💻", desc: "Untuk technical interview (Micro1, startup, dll)", color: "#0284c7", bg: "#e0f2fe" },
    { key: "culture_interview", label: "Culture Interview", emoji: "🤝", desc: "Untuk HR/culture interview", color: "#16a34a", bg: "#dcfce7" },
  ];

  const generate = async (context: string) => {
    setLoading((prev) => ({ ...prev, [context]: true }));
    try {
      const { api } = await import("@/lib/api");
      const res = await api.post("/brain/summarize", { context });
      setSummaries((prev) => ({ ...prev, [context]: res.data.summary }));
    } catch {
      setSummaries((prev) => ({ ...prev, [context]: "Gagal generate. Pastikan Identity Text sudah diisi." }));
    } finally {
      setLoading((prev) => ({ ...prev, [context]: false }));
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>CV Summary — Spoken Introduction</h3>
        <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
          Preview bagaimana AI akan memperkenalkan kamu dalam 3 konteks berbeda. Ini yang akan diucapkan AI ketika ada yang minta &ldquo;ceritakan tentang dirimu&rdquo;.
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {CONTEXTS.map((ctx) => (
          <div key={ctx.key} style={{ border: "1px solid var(--border)", borderRadius: 14, overflow: "hidden" }}>
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "14px 18px", background: ctx.bg, borderBottom: summaries[ctx.key] ? "1px solid var(--border)" : "none",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 20 }}>{ctx.emoji}</span>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 700, color: ctx.color }}>{ctx.label}</p>
                  <p style={{ fontSize: 11, color: "var(--text-muted)" }}>{ctx.desc}</p>
                </div>
              </div>
              <motion.button
                onClick={() => generate(ctx.key)}
                disabled={loading[ctx.key]}
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "6px 14px", borderRadius: 8, border: "none",
                  background: ctx.color, color: "white",
                  cursor: loading[ctx.key] ? "default" : "pointer",
                  fontSize: 12, fontWeight: 600, opacity: loading[ctx.key] ? 0.7 : 1,
                }}
              >
                {loading[ctx.key] ? (
                  <><Loader2 size={12} style={{ animation: "spin 1s linear infinite" }} /> Generating...</>
                ) : (
                  <><Wand2 size={12} /> {summaries[ctx.key] ? "Regenerate" : "Generate"}</>
                )}
              </motion.button>
            </div>

            {summaries[ctx.key] && (
              <div style={{ padding: "16px 18px", background: "white" }}>
                <p style={{ fontSize: 13, color: "var(--text-primary)", lineHeight: 1.8, fontStyle: "italic" }}>
                  &ldquo;{summaries[ctx.key]}&rdquo;
                </p>
              </div>
            )}

            {!summaries[ctx.key] && !loading[ctx.key] && (
              <div style={{ padding: "20px 18px", textAlign: "center" }}>
                <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Klik Generate untuk melihat preview</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SensitiveFieldForm({ onAdd }: { onAdd: (sf: SensitiveField) => void }) {
  const [field, setField] = useState("");
  const [description, setDescription] = useState("");

  const add = () => {
    if (!field.trim()) return;
    onAdd({ field: field.trim(), description: description.trim() });
    setField("");
    setDescription("");
  };

  return (
    <div style={{ background: "#f8fafc", borderRadius: 12, padding: 16, border: "1px solid var(--border)" }}>
      <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}>Tambah Sensitive Field</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <input
          value={field}
          onChange={(e) => setField(e.target.value)}
          placeholder="Nama field (e.g. Status kuliah, Umur, Rate minimum)"
          style={{
            border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px",
            fontSize: 13, outline: "none", background: "white", color: "var(--text-primary)",
          }}
          onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")}
          onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="Detail yang harus dijaga (e.g. Masih semester 9, terlambat 1 tahun)"
          style={{
            border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px",
            fontSize: 13, outline: "none", background: "white", color: "var(--text-primary)",
          }}
          onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")}
          onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
        />
        <motion.button
          onClick={add}
          disabled={!field.trim()}
          whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
          style={{
            display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            padding: "8px 16px", borderRadius: 8, border: "none",
            background: field.trim() ? "var(--indigo)" : "#e2e8f0",
            color: field.trim() ? "white" : "#94a3b8",
            cursor: field.trim() ? "pointer" : "default",
            fontSize: 13, fontWeight: 600,
          }}
        >
          <Plus size={14} /> Tambah
        </motion.button>
      </div>
    </div>
  );
}

export default function BrainPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<BrainTab>("identity");
  const [saved, setSaved] = useState(false);
  const [localBrain, setLocalBrain] = useState<BrainData | null>(null);

  const { data: brain, isLoading } = useQuery<BrainData>({
    queryKey: ["brain"],
    queryFn: () => api.get("/brain").then((r) => r.data),
  });

  // Initialize localBrain from server data
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (brain && !localBrain) setLocalBrain(brain);
  }, [brain]);

  const updateMutation = useMutation({
    mutationFn: (data: Partial<BrainData>) => api.put("/brain", data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["brain"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const current = localBrain || brain;

  const handleSave = () => {
    if (!current) return;
    updateMutation.mutate({
      identity_text: current.identity_text,
      persona_rules: current.persona_rules,
      donts: current.donts,
      communication_style: current.communication_style,
      personal_context: current.personal_context,
      work_style: current.work_style,
      availability: current.availability,
      sensitive_fields: current.sensitive_fields,
    });
  };

  if (isLoading) return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <Header title="Brain" subtitle="Konfigurasi persona AI kamu" />
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Loader2 size={24} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="Brain" subtitle="Konfigurasi identitas dan persona AI kamu" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Header bar */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 14, flexShrink: 0,
                background: "linear-gradient(135deg, #6366f1, #4f46e5)",
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "0 4px 12px rgba(99,102,241,0.35)",
              }}>
                <Brain size={20} color="white" />
              </div>
              <div>
                <p style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>Brain Configuration</p>
                <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Dibaca oleh semua AI di seluruh sistem sebagai identitas kamu</p>
              </div>
            </div>
            <motion.button
              onClick={handleSave}
              disabled={updateMutation.isPending}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              className="btn-primary"
            >
              {updateMutation.isPending ? (
                <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> Menyimpan...</>
              ) : saved ? (
                <><CheckCircle size={14} /> Tersimpan!</>
              ) : (
                <><Save size={14} /> Simpan Perubahan</>
              )}
            </motion.button>
          </motion.div>

          {/* Info banner */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            style={{
              background: "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)",
              borderRadius: 16, padding: "18px 24px", color: "white",
              display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16,
            }}
          >
            {[
              { label: "Identity Text", value: current?.identity_text ? `${current.identity_text.length} chars` : "Kosong", hint: "CV & Pengalaman" },
              { label: "Persona Rules", value: `${current?.persona_rules?.length || 0} rules`, hint: "Cara berbicara" },
              { label: "Don'ts", value: `${current?.donts?.length || 0} restrictions`, hint: "Larangan absolut" },
              { label: "Comm. Style", value: current?.communication_style ? "Configured" : "Kosong", hint: "Gaya komunikasi" },
            ].map((s) => (
              <div key={s.label} style={{ borderLeft: "1px solid rgba(255,255,255,0.2)", paddingLeft: 16 }}>
                <p style={{ fontSize: 11, color: "rgba(255,255,255,0.65)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</p>
                <p style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>{s.value}</p>
                <p style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", marginTop: 2 }}>{s.hint}</p>
              </div>
            ))}
          </motion.div>

          {/* Main content */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 16 }}
          >
            {/* Tab navigation */}
            <div className="card" style={{ padding: 12, height: "fit-content" }}>
              <p style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", padding: "4px 8px 12px" }}>
                Sections
              </p>
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <motion.button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    whileTap={{ scale: 0.97 }}
                    style={{
                      width: "100%", display: "flex", alignItems: "flex-start", gap: 10,
                      padding: "10px 12px", borderRadius: 10, border: "none", cursor: "pointer",
                      background: isActive ? "var(--indigo-light)" : "transparent",
                      marginBottom: 2, textAlign: "left", transition: "background 0.15s",
                    }}
                  >
                    <div style={{
                      width: 30, height: 30, borderRadius: 8, flexShrink: 0,
                      background: isActive ? "var(--indigo)" : "#f1f5f9",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      <Icon size={14} color={isActive ? "white" : "var(--text-muted)"} />
                    </div>
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 700, color: isActive ? "var(--indigo)" : "var(--text-primary)" }}>{tab.label}</p>
                      <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2, lineHeight: 1.4 }}>{tab.desc}</p>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Tab content */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.2 }}
                className="card"
                style={{ padding: 24 }}
              >
                {activeTab === "identity" && current && (
                  <div>
                    <div style={{ marginBottom: 16 }}>
                      <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Identity & CV</h3>
                      <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                        Tulis tentang dirimu — nama, skill, pengalaman, project yang pernah dikerjakan. AI membaca ini sebagai &ldquo;siapa kamu&rdquo; saat mewakili kamu ke client.
                      </p>
                    </div>
                    <div style={{
                      background: "#f0f4ff", borderRadius: 10, padding: "10px 14px", marginBottom: 16,
                      border: "1px solid #c7d2fe", display: "flex", gap: 8,
                    }}>
                      <Wand2 size={14} color="var(--indigo)" style={{ flexShrink: 0, marginTop: 2 }} />
                      <p style={{ fontSize: 12, color: "#4338ca", lineHeight: 1.5 }}>
                        Semakin detail CV-mu, semakin baik AI memahami expertise-mu dan mewakilimu dengan confident. Paste CV langsung jika perlu.
                      </p>
                    </div>
                    <textarea
                      value={current.identity_text}
                      onChange={(e) => setLocalBrain({ ...current, identity_text: e.target.value })}
                      placeholder="Tulis identitas lengkapmu di sini...&#10;&#10;Contoh:&#10;Nama: Fahmi&#10;Role: Senior Full Stack Developer & AI Engineer&#10;&#10;Skills: React, Next.js, TypeScript, Python, FastAPI, PostgreSQL, Supabase...&#10;&#10;Pengalaman: 3 tahun mengerjakan project SaaS internasional...&#10;&#10;Project yang pernah dikerjakan:&#10;- Platform e-commerce B2B untuk startup fintech di Singapura..."
                      style={{
                        width: "100%", minHeight: 320, resize: "vertical",
                        border: "1px solid var(--border)", borderRadius: 12,
                        padding: 16, fontSize: 13, color: "var(--text-primary)",
                        background: "#f8fafc", outline: "none", fontFamily: "inherit",
                        lineHeight: 1.7, transition: "border-color 0.15s, background 0.15s",
                      }}
                      onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                      onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                    />
                    <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {current.identity_text.length} karakter
                      </span>
                    </div>
                  </div>
                )}

                {activeTab === "rules" && current && (
                  <div>
                    <div style={{ marginBottom: 20 }}>
                      <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Persona Rules</h3>
                      <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                        Daftar aturan tentang bagaimana AI harus berbicara dan bersikap saat mewakili kamu. Setiap rule adalah instruksi spesifik.
                      </p>
                    </div>
                    {current.persona_rules?.length === 0 && (
                      <div style={{ background: "#f8fafc", borderRadius: 10, padding: "16px 20px", marginBottom: 16, border: "1px dashed var(--border)", textAlign: "center" }}>
                        <Shield size={24} color="var(--text-muted)" style={{ opacity: 0.3, display: "block", margin: "0 auto 8px" }} />
                        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Belum ada persona rules. Tambahkan instruksi cara AI harus berbicara.</p>
                      </div>
                    )}
                    <ListEditor
                      items={current.persona_rules || []}
                      onChange={(rules) => setLocalBrain({ ...current, persona_rules: rules })}
                      placeholder="Contoh: Selalu jawab dengan confidence tinggi, tidak ada keraguan..."
                    />
                  </div>
                )}

                {activeTab === "donts" && current && (
                  <div>
                    <div style={{ marginBottom: 20 }}>
                      <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Don&apos;ts — Larangan Absolut</h3>
                      <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                        Hal-hal yang tidak boleh dilakukan AI. <strong>Never Answer</strong> = AI tidak pernah jawab. <strong>Ask First</strong> = AI tanya kamu dulu sebelum menjawab.
                      </p>
                    </div>
                    <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 10, padding: "10px 14px", marginBottom: 16, display: "flex", gap: 8 }}>
                      <XOctagon size={14} color="#f97316" style={{ flexShrink: 0, marginTop: 2 }} />
                      <p style={{ fontSize: 12, color: "#c2410c", lineHeight: 1.5 }}>
                        Klik badge <strong>Never/Ask First</strong> di setiap rule untuk mengganti tipenya. AI akan menyesuaikan behavior-nya berdasarkan tipe yang dipilih.
                      </p>
                    </div>
                    {current.donts?.length === 0 && (
                      <div style={{ background: "#f8fafc", borderRadius: 10, padding: "16px 20px", marginBottom: 16, border: "1px dashed var(--border)", textAlign: "center" }}>
                        <XOctagon size={24} color="var(--text-muted)" style={{ opacity: 0.3, display: "block", margin: "0 auto 8px" }} />
                        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Belum ada larangan. Tambahkan hal-hal yang tidak boleh dikatakan AI.</p>
                      </div>
                    )}
                    <DontsEditor
                      items={current.donts || []}
                      onChange={(donts) => setLocalBrain({ ...current, donts })}
                    />
                  </div>
                )}

                {activeTab === "style" && current && (
                  <div>
                    <div style={{ marginBottom: 16 }}>
                      <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Communication Style</h3>
                      <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                        Definisi lebih spesifik tentang gaya komunikasi yang diinginkan — seberapa teknikal, seberapa formal, cara menyampaikan kabar buruk, dll.
                      </p>
                    </div>
                    <textarea
                      value={current.communication_style}
                      onChange={(e) => setLocalBrain({ ...current, communication_style: e.target.value })}
                      placeholder="Contoh:&#10;- Teknikal tapi tidak terlalu jargon-heavy untuk client non-teknikal&#10;- Langsung to the point, tidak basa-basi&#10;- Ketika ada masalah, langsung sampaikan solusinya&#10;- Tone semi-formal — professional tapi tidak kaku&#10;- Ketika menerima pujian, respond dengan humble tapi confident..."
                      style={{
                        width: "100%", minHeight: 240, resize: "vertical",
                        border: "1px solid var(--border)", borderRadius: 12,
                        padding: 16, fontSize: 13, color: "var(--text-primary)",
                        background: "#f8fafc", outline: "none", fontFamily: "inherit",
                        lineHeight: 1.7, transition: "border-color 0.15s, background 0.15s",
                      }}
                      onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                      onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                    />
                  </div>
                )}

                {activeTab === "personal" && current && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Personal Context</h3>
                      <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                        Info pribadi yang tidak ada di CV tapi relevan untuk jawaban yang lebih natural — asal daerah, latar belakang, dll.
                      </p>
                    </div>
                    <textarea
                      value={current.personal_context || ""}
                      onChange={(e) => setLocalBrain({ ...current, personal_context: e.target.value })}
                      placeholder="Contoh:&#10;Asal daerah: Minang/Padang, tinggal di Jakarta Selatan&#10;SMA: Madrasah Aliyah Pembangunan, jurusan IPA&#10;Status kuliah: Teknik Informatika Undip semester 9&#10;Bahasa: Indonesia native, English fluent&#10;Hobi: Gaming, explore teknologi baru"
                      style={{
                        width: "100%", minHeight: 180, resize: "vertical",
                        border: "1px solid var(--border)", borderRadius: 12,
                        padding: 16, fontSize: 13, color: "var(--text-primary)",
                        background: "#f8fafc", outline: "none", fontFamily: "inherit",
                        lineHeight: 1.7,
                      }}
                      onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                      onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                    />

                    <div>
                      <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>Work Style</p>
                      <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 10 }}>
                        Cara kerja, preferensi komunikasi, timezone, dll.
                      </p>
                      <textarea
                        value={current.work_style || ""}
                        onChange={(e) => setLocalBrain({ ...current, work_style: e.target.value })}
                        placeholder="Contoh:&#10;- Lebih prefer async communication (chat/email) daripada meeting mendadak&#10;- Timezone: WIB (UTC+7)&#10;- Jam kerja aktif: 09.00 - 22.00 WIB&#10;- Prefer feedback langsung dan spesifik&#10;- Biasanya reply dalam 2-4 jam di hari kerja"
                        style={{
                          width: "100%", minHeight: 150, resize: "vertical",
                          border: "1px solid var(--border)", borderRadius: 12,
                          padding: 16, fontSize: 13, color: "var(--text-primary)",
                          background: "#f8fafc", outline: "none", fontFamily: "inherit",
                          lineHeight: 1.7,
                        }}
                        onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                        onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                      />
                    </div>

                    <div>
                      <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>Availability</p>
                      <textarea
                        value={current.availability || ""}
                        onChange={(e) => setLocalBrain({ ...current, availability: e.target.value })}
                        placeholder="Contoh:&#10;Saat ini sedang handle 2 project aktif&#10;Bisa mulai project baru dalam 1-2 minggu&#10;Kapasitas: max 2-3 project bersamaan&#10;Notice period: minimal 2 minggu sebelum deadline"
                        style={{
                          width: "100%", minHeight: 120, resize: "vertical",
                          border: "1px solid var(--border)", borderRadius: 12,
                          padding: 16, fontSize: 13, color: "var(--text-primary)",
                          background: "#f8fafc", outline: "none", fontFamily: "inherit",
                          lineHeight: 1.7,
                        }}
                        onFocus={(e) => { e.target.style.borderColor = "var(--indigo)"; e.target.style.background = "white"; }}
                        onBlur={(e) => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "#f8fafc"; }}
                      />
                    </div>
                  </div>
                )}

                {activeTab === "sensitive" && current && (
                  <div>
                    <div style={{ marginBottom: 16 }}>
                      <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Sensitive Fields</h3>
                      <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                        Data pribadi yang butuh konfirmasi sebelum AI sebut ke client atau interviewer. Jika ditanya, AI akan tanya kamu dulu boleh diungkap atau tidak.
                      </p>
                    </div>
                    <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 10, padding: "10px 14px", marginBottom: 16, display: "flex", gap: 8 }}>
                      <Shield size={14} color="#f97316" style={{ flexShrink: 0, marginTop: 2 }} />
                      <p style={{ fontSize: 12, color: "#c2410c", lineHeight: 1.5 }}>
                        Ketika client/interviewer tanya tentang field ini, AI akan pause dan konfirmasi ke kamu dulu via co-pilot chat sebelum menjawab.
                      </p>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
                      {(current.sensitive_fields || []).map((sf, i) => (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          style={{
                            display: "flex", alignItems: "flex-start", gap: 10,
                            background: "#fff7ed", borderRadius: 10, padding: "12px 14px",
                            border: "1px solid #fed7aa",
                          }}
                        >
                          <div style={{ flex: 1 }}>
                            <p style={{ fontSize: 13, fontWeight: 700, color: "#92400e" }}>{sf.field}</p>
                            <p style={{ fontSize: 12, color: "#b45309", marginTop: 3, lineHeight: 1.4 }}>{sf.description}</p>
                          </div>
                          <motion.button
                            onClick={() => setLocalBrain({ ...current, sensitive_fields: current.sensitive_fields.filter((_, j) => j !== i) })}
                            whileHover={{ scale: 1.1 }}
                            style={{ border: "none", background: "transparent", cursor: "pointer", padding: 2, opacity: 0.5, flexShrink: 0 }}
                            onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
                            onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.5")}
                          >
                            <Trash2 size={13} color="#ef4444" />
                          </motion.button>
                        </motion.div>
                      ))}
                    </div>

                    <SensitiveFieldForm onAdd={(sf) => setLocalBrain({ ...current, sensitive_fields: [...(current.sensitive_fields || []), sf] })} />
                  </div>
                )}
                {activeTab === "summary" && (
                  <CVSummaryTab />
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {/* Save success toast */}
          <AnimatePresence>
            {saved && (
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.95 }}
                style={{
                  position: "fixed", bottom: 24, right: 24,
                  background: "#0f172a", color: "white",
                  padding: "12px 20px", borderRadius: 12,
                  display: "flex", alignItems: "center", gap: 8,
                  fontSize: 13, fontWeight: 600,
                  boxShadow: "0 8px 24px rgba(0,0,0,0.2)",
                  zIndex: 1000,
                }}
              >
                <CheckCircle size={16} color="#22c55e" />
                Brain berhasil disimpan
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
