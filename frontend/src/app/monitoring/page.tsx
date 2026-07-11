"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  Activity, DollarSign, AlertTriangle, TrendingDown,
  Zap, Brain, RefreshCw, Loader2, CheckCircle, Save,
} from "lucide-react";

interface UsageSummary {
  period_days: number;
  total_cost_usd: number;
  total_requests: number;
  failed_requests: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_cached_tokens: number;
  by_feature: Record<string, { requests: number; cost_usd: number; input_tokens: number; output_tokens: number }>;
  by_model: Record<string, { requests: number; cost_usd: number }>;
  daily: Record<string, { requests: number; cost_usd: number }>;
}

interface BudgetStatus {
  alert: boolean;
  alerts: { type: string; message: string; exceeded: boolean }[];
  today_cost: number;
  month_cost: number;
  daily_limit: number;
  monthly_limit: number;
}

interface WasteReport {
  period_days: number;
  total_cost_usd: number;
  waste_patterns: { type: string; severity: string; message: string; impact_usd: number }[];
  recommendations: string[];
  potential_savings_usd: number;
}

const FEATURE_LABELS: Record<string, string> = {
  call_suggestion: "Call Suggestion",
  pre_call_briefing: "Pre-call Briefing",
  memory_extraction: "Memory Extraction",
  post_call_summary: "Post-call Summary",
  follow_up_email: "Follow-up Email",
  proposal: "Proposal",
  debrief: "Debrief",
  assistant_chat: "AI Assistant Chat",
  knowledge_process: "Knowledge Base Process",
  interview_answer: "Interview Answer",
  codebase_query: "Codebase Query",
  unknown: "Lainnya",
};

export default function MonitoringPage() {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState(30);
  const [budgetForm, setBudgetForm] = useState({ daily_limit_usd: 5, monthly_limit_usd: 50, alert_threshold_percent: 80 });
  const [savedBudget, setSavedBudget] = useState(false);

  const { data: usage, isLoading: usageLoading, refetch: refetchUsage } = useQuery<UsageSummary>({
    queryKey: ["usage", period],
    queryFn: () => api.get(`/monitoring/usage?days=${period}`).then((r) => r.data),
  });

  const { data: budget } = useQuery<BudgetStatus>({
    queryKey: ["budget"],
    queryFn: () => api.get("/monitoring/budget").then((r) => r.data),
  });

  // Sync budget form ketika data berhasil diload — pakai useEffect agar tidak infinite loop
  useEffect(() => {
    if (budget && budget.daily_limit) {
      setBudgetForm({
        daily_limit_usd: budget.daily_limit,
        monthly_limit_usd: budget.monthly_limit || 50,
        alert_threshold_percent: 80,
      });
    }
  }, [budget]);

  const { data: waste } = useQuery<WasteReport>({
    queryKey: ["waste", period],
    queryFn: () => api.get(`/monitoring/waste?days=${period}`).then((r) => r.data),
  });

  const updateBudgetMutation = useMutation({
    mutationFn: (data: typeof budgetForm) => api.put("/monitoring/budget", data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budget"] });
      setSavedBudget(true);
      setTimeout(() => setSavedBudget(false), 2500);
    },
  });

  const featuresWithCost = Object.entries(usage?.by_feature || {})
    .sort((a, b) => b[1].cost_usd - a[1].cost_usd);

  const totalCost = usage?.total_cost_usd || 0;

  return (
    <div style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      <Sidebar />
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <Header title="AI Monitoring" subtitle="Usage tracking, cost breakdown, dan waste detection" />

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Budget alerts */}
          {budget?.alert && budget.alerts.map((alert, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
              style={{ background: alert.exceeded ? "#fff5f5" : "#fef3c7", border: `1px solid ${alert.exceeded ? "#fca5a5" : "#fde68a"}`, borderRadius: 10, padding: "12px 16px", display: "flex", alignItems: "center", gap: 10 }}>
              <AlertTriangle size={16} color={alert.exceeded ? "#ef4444" : "#f59e0b"} />
              <span style={{ fontSize: 13, fontWeight: 600, color: alert.exceeded ? "#dc2626" : "#d97706" }}>{alert.message}</span>
            </motion.div>
          ))}

          {/* Period selector */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 6 }}>
              {[7, 30, 90].map((d) => (
                <button key={d} onClick={() => setPeriod(d)} style={{
                  padding: "6px 14px", borderRadius: 8, cursor: "pointer", fontSize: 12, fontWeight: 600,
                  background: period === d ? "var(--indigo)" : "var(--card-bg)",
                  color: period === d ? "white" : "var(--text-secondary)",
                  border: period === d ? "none" : "1px solid var(--border)",
                }}>
                  {d} hari
                </button>
              ))}
            </div>
            <motion.button onClick={() => { refetchUsage(); }} whileHover={{ scale: 1.03 }} style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "white", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
              <RefreshCw size={12} /> Refresh
            </motion.button>
          </div>

          {/* Stats row */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
            {[
              { label: "Total Cost", value: `$${totalCost.toFixed(4)}`, icon: DollarSign, color: "#6366f1", bg: "#eef2ff" },
              { label: "Total Requests", value: usage?.total_requests || 0, icon: Activity, color: "#22c55e", bg: "#dcfce7" },
              { label: "Failed Requests", value: usage?.failed_requests || 0, icon: AlertTriangle, color: "#ef4444", bg: "#fee2e2" },
              { label: "Cached Tokens", value: (usage?.total_cached_tokens || 0).toLocaleString(), icon: Zap, color: "#f59e0b", bg: "#fef3c7" },
            ].map((s, i) => (
              <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="card" style={{ padding: "16px 20px", display: "flex", alignItems: "center", gap: 14 }}>
                <div style={{ width: 42, height: 42, borderRadius: 12, background: s.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <s.icon size={18} color={s.color} />
                </div>
                <div>
                  <p style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</p>
                  <p style={{ fontSize: 20, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>{usageLoading ? "..." : s.value}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Cost breakdown by feature */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div className="card" style={{ padding: 20 }}>
              <p style={{ fontSize: 13, fontWeight: 700, marginBottom: 16 }}>Cost by Feature</p>
              {usageLoading ? (
                <div style={{ display: "flex", justifyContent: "center", padding: 20 }}>
                  <Loader2 size={20} color="var(--indigo)" style={{ animation: "spin 1s linear infinite" }} />
                </div>
              ) : featuresWithCost.length === 0 ? (
                <p style={{ fontSize: 12, color: "var(--text-muted)", padding: "8px 0" }}>Belum ada data usage.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {featuresWithCost.slice(0, 8).map(([feature, data]) => {
                    const pct = totalCost > 0 ? (data.cost_usd / totalCost) * 100 : 0;
                    return (
                      <div key={feature}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>
                            {FEATURE_LABELS[feature] || feature}
                          </span>
                          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{data.requests} req</span>
                            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--indigo)" }}>${data.cost_usd.toFixed(4)}</span>
                          </div>
                        </div>
                        <div style={{ height: 5, background: "#f1f5f9", borderRadius: 99, overflow: "hidden" }}>
                          <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6 }} style={{ height: "100%", background: "var(--indigo)", borderRadius: 99 }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Model breakdown */}
            <div className="card" style={{ padding: 20 }}>
              <p style={{ fontSize: 13, fontWeight: 700, marginBottom: 16 }}>Cost by Model</p>
              {Object.entries(usage?.by_model || {}).map(([model, data]) => (
                <div key={model} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #f1f5f9" }}>
                  <div>
                    <p style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>
                      {model.includes("claude") ? "🤖 Claude" : model.includes("llama") ? "⚡ Groq Llama" : model.includes("whisper") ? "🎙️ Groq Whisper" : model}
                    </p>
                    <p style={{ fontSize: 11, color: "var(--text-muted)" }}>{data.requests} requests</p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <p style={{ fontSize: 13, fontWeight: 700, color: data.cost_usd === 0 ? "#22c55e" : "var(--indigo)" }}>
                      {data.cost_usd === 0 ? "FREE" : `$${data.cost_usd.toFixed(4)}`}
                    </p>
                  </div>
                </div>
              ))}
              {Object.keys(usage?.by_model || {}).length === 0 && (
                <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Belum ada data.</p>
              )}
            </div>
          </div>

          {/* Waste detector */}
          {waste && (
            <div className="card" style={{ padding: 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                <TrendingDown size={16} color="#f59e0b" />
                <p style={{ fontSize: 13, fontWeight: 700 }}>Waste Detector</p>
                {waste.potential_savings_usd > 0 && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#22c55e", background: "#dcfce7", padding: "2px 8px", borderRadius: 99, marginLeft: "auto" }}>
                    Potensi hemat ${waste.potential_savings_usd.toFixed(4)}
                  </span>
                )}
              </div>

              {waste.waste_patterns.length === 0 ? (
                <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 0" }}>
                  <CheckCircle size={16} color="#22c55e" />
                  <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>Tidak ada pattern pemborosan terdeteksi.</p>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {waste.waste_patterns.map((p, i) => (
                    <div key={i} style={{ background: p.severity === "high" ? "#fff5f5" : "#fffbeb", borderRadius: 10, padding: "12px 16px", border: `1px solid ${p.severity === "high" ? "#fca5a5" : "#fde68a"}` }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: p.severity === "high" ? "#dc2626" : "#d97706", background: p.severity === "high" ? "#fee2e2" : "#fef3c7", padding: "2px 8px", borderRadius: 99, textTransform: "uppercase" }}>{p.severity}</span>
                        {p.impact_usd > 0 && <span style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: "auto" }}>~${p.impact_usd.toFixed(4)} bisa dihemat</span>}
                      </div>
                      <p style={{ fontSize: 13, color: "var(--text-primary)" }}>{p.message}</p>
                    </div>
                  ))}
                </div>
              )}

              {waste.recommendations.length > 0 && (
                <div style={{ marginTop: 16, borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em" }}>Rekomendasi</p>
                  {waste.recommendations.map((r, i) => (
                    <div key={i} style={{ display: "flex", gap: 8, marginBottom: 6 }}>
                      <span style={{ color: "#6366f1", fontSize: 12, flexShrink: 0 }}>→</span>
                      <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>{r}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Budget settings */}
          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
              <DollarSign size={15} color="var(--indigo)" />
              <p style={{ fontSize: 13, fontWeight: 700 }}>Budget Settings</p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>Daily Limit (USD)</label>
                <input type="number" value={budgetForm.daily_limit_usd} onChange={(e) => setBudgetForm(p => ({ ...p, daily_limit_usd: parseFloat(e.target.value) }))} style={{ width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", background: "white" }} onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")} onBlur={(e) => (e.target.style.borderColor = "var(--border)")} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>Monthly Limit (USD)</label>
                <input type="number" value={budgetForm.monthly_limit_usd} onChange={(e) => setBudgetForm(p => ({ ...p, monthly_limit_usd: parseFloat(e.target.value) }))} style={{ width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", background: "white" }} onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")} onBlur={(e) => (e.target.style.borderColor = "var(--border)")} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>Alert Threshold (%)</label>
                <input type="number" value={budgetForm.alert_threshold_percent} onChange={(e) => setBudgetForm(p => ({ ...p, alert_threshold_percent: parseInt(e.target.value) }))} style={{ width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", background: "white" }} onFocus={(e) => (e.target.style.borderColor = "var(--indigo)")} onBlur={(e) => (e.target.style.borderColor = "var(--border)")} />
              </div>
            </div>
            <div style={{ marginTop: 14, display: "flex", justifyContent: "flex-end" }}>
              <motion.button onClick={() => updateBudgetMutation.mutate(budgetForm)} disabled={updateBudgetMutation.isPending} whileHover={{ scale: 1.03 }} className="btn-primary" style={{ fontSize: 12 }}>
                {updateBudgetMutation.isPending ? <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Menyimpan...</>
                  : savedBudget ? <><CheckCircle size={13} /> Tersimpan!</>
                  : <><Save size={13} /> Simpan Budget</>}
              </motion.button>
            </div>
          </div>

        </div>
      </main>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
