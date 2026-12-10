import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Plus, Trash2, Zap } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "../lib/api";
import { toast } from "../components/ui/toast";
import { PageHeader, StatusDot } from "../components/ui/status";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { Input, Select } from "../components/ui/input";
import type { AlertRule, Asset, Notification, Page } from "../types";

const METRICS = ["cpu", "memory", "disk", "latency", "service_down"];
const CHANNELS = ["none", "webhook", "email", "telegram"];

const empty = {
  name: "",
  metric: "cpu",
  threshold: 85,
  comparison: "gt",
  window_minutes: 5,
  channel: "none",
  target: "",
  severity: "medium",
  resolve_after: 2,
  asset_id: null as number | null,
  enabled: true,
};

function RuleRow({ rule, onToggle, onRemove }: { rule: AlertRule; onToggle: (r: AlertRule) => void; onRemove: (id: number) => void }) {
  const [report, setReport] = useState<string | null>(null);
  const states = useQuery({
    queryKey: ["alert-states", rule.id],
    queryFn: () => apiGet<{ subject: string; active: boolean; incident_id: number | null }[]>(`/alerts/${rule.id}/states`),
  });
  const test = useMutation({
    mutationFn: () => apiPost<{ subject: string; value: number | null; breached: boolean }[]>(`/alerts/${rule.id}/test`, {}),
    onSuccess: (rows) =>
      setReport(rows.map((r) => `${r.subject}: ${r.value ?? "n/a"} ${r.breached ? "BREACH" : "ok"}`).join(", ") || "no subjects"),
  });
  const active = (states.data ?? []).filter((s) => s.active);

  return (
    <tr className="border-b border-[hsl(var(--border))] last:border-0">
      <td className="px-3 py-2 font-medium">{rule.name}</td>
      <td className="px-3 py-2 text-xs">
        {rule.metric} {rule.comparison} {rule.threshold} over {rule.window_minutes}m
        {rule.asset_id ? ` · asset #${rule.asset_id}` : ""}
      </td>
      <td className="px-3 py-2 text-xs">{rule.channel}{rule.target ? ` → ${rule.target}` : ""}</td>
      <td className="px-3 py-2"><Badge tone={rule.severity === "critical" ? "destructive" : "info"}>{rule.severity}</Badge></td>
      <td className="px-3 py-2 text-xs">
        {active.length ? (
          active.map((s) => (
            <Link key={s.subject} to={`/incidents/${s.incident_id}`} className="text-[hsl(var(--destructive))]">
              {s.subject}
            </Link>
          ))
        ) : (
          <span className="text-[hsl(var(--muted-foreground))]">idle</span>
        )}
      </td>
      <td className="px-3 py-2">
        <button onClick={() => onToggle(rule)} className="text-xs text-[hsl(var(--primary))]">
          {rule.enabled ? "on" : "off"}
        </button>
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        <button onClick={() => test.mutate()} aria-label={`Test ${rule.name}`} className="mr-2">
          <Zap size={14} className="text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))]" />
        </button>
        <button onClick={() => onRemove(rule.id)} aria-label={`Delete ${rule.name}`}>
          <Trash2 size={14} className="text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--destructive))]" />
        </button>
        {report && <p className="mt-1 text-[10px] text-[hsl(var(--muted-foreground))]">{report}</p>}
      </td>
    </tr>
  );
}

export function AlertsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);

  const rules = useQuery({ queryKey: ["alerts"], queryFn: () => apiGet<AlertRule[]>("/alerts") });
  const assets = useQuery({ queryKey: ["assets", "alert"], queryFn: () => apiGet<Page<Asset>>("/assets?page_size=100") });
  const notes = useQuery({ queryKey: ["alerts-notes"], queryFn: () => apiGet<Page<Notification>>("/alerts/notifications?page_size=20") });

  const save = useMutation({
    mutationFn: () => apiPost<AlertRule>("/alerts", { ...form, target: form.target || null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["alerts"] });
      setOpen(false);
      setForm(empty);
      toast("Alert rule saved", "success");
    },
    onError: (e: Error) => toast(e.message, "error"),
  });

  const toggle = useMutation({
    mutationFn: (r: AlertRule) => apiPut<AlertRule>(`/alerts/${r.id}`, { ...r, enabled: !r.enabled }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alerts"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiDelete(`/alerts/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["alerts"] });
      toast("Rule deleted", "success");
    },
  });

  const set = (k: keyof typeof form, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="p-6">
      <PageHeader
        title="Alerts"
        description="Threshold rules, notification channels and delivery log."
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Alerts" }]}
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus size={14} /> New rule
          </Button>
        }
      />
      <div className="mb-6 rounded-md border border-[hsl(var(--border))] bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
              <th className="px-3 py-2">Rule</th>
              <th className="px-3 py-2">Condition</th>
              <th className="px-3 py-2">Channel</th>
              <th className="px-3 py-2">Severity</th>
              <th className="px-3 py-2">Active</th>
              <th className="px-3 py-2">Enabled</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {(rules.data ?? []).map((r) => (
              <RuleRow key={r.id} rule={r} onToggle={(x) => toggle.mutate(x)} onRemove={(id) => remove.mutate(id)} />
            ))}
            {!rules.isLoading && !rules.data?.length && (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-xs text-[hsl(var(--muted-foreground))]">No alert rules</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Bell size={14} /> Notification log</h2>
      <div className="rounded-md border border-[hsl(var(--border))] bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Channel</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Detail</th>
            </tr>
          </thead>
          <tbody>
            {(notes.data?.items ?? []).map((n) => (
              <tr key={n.id} className="border-b border-[hsl(var(--border))] last:border-0">
                <td className="px-3 py-2 text-xs">{new Date(n.created_at).toLocaleString()}</td>
                <td className="px-3 py-2 text-xs">{n.channel}</td>
                <td className="px-3 py-2"><StatusDot status={n.status === "sent" ? "online" : n.status === "failed" ? "critical" : "unknown"} /></td>
                <td className="px-3 py-2 text-xs text-[hsl(var(--muted-foreground))]">{n.detail ?? ""}</td>
              </tr>
            ))}
            {!notes.data?.items.length && (
              <tr><td colSpan={4} className="px-3 py-6 text-center text-xs text-[hsl(var(--muted-foreground))]">No notifications yet</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title="New alert rule">
        <div className="grid grid-cols-2 gap-3">
          <Input placeholder="Rule name" value={form.name} onChange={(e) => set("name", e.target.value)} />
          <Select value={form.metric} onChange={(e) => set("metric", e.target.value)}>
            {METRICS.map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
          <Input type="number" value={form.threshold} onChange={(e) => set("threshold", Number(e.target.value))} />
          <Select value={form.comparison} onChange={(e) => set("comparison", e.target.value)}>
            <option value="gt">above</option>
            <option value="lt">below</option>
          </Select>
          <Input type="number" value={form.window_minutes} onChange={(e) => set("window_minutes", Number(e.target.value))} />
          <Input type="number" value={form.resolve_after} onChange={(e) => set("resolve_after", Number(e.target.value))} />
          <Select value={form.channel} onChange={(e) => set("channel", e.target.value)}>
            {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Input placeholder="Target (url / email / chat)" value={form.target} onChange={(e) => set("target", e.target.value)} />
          <Select value={form.severity} onChange={(e) => set("severity", e.target.value)}>
            {["critical", "high", "medium", "low"].map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
          <Select
            value={form.asset_id ? String(form.asset_id) : ""}
            onChange={(e) => set("asset_id", e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">all assets</option>
            {(assets.data?.items ?? []).map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
          <Button size="sm" disabled={!form.name} onClick={() => save.mutate()}>Create rule</Button>
        </div>
      </Dialog>
    </div>
  );
}
