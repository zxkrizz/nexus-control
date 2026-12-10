import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Plus, RefreshCw, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "../lib/api";
import type { MonitoringCheck, ServiceRecord } from "../types";
import { Button } from "../components/ui/button";
import { toast } from "../components/ui/toast";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select, Textarea } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { ConfirmDialog, Dialog } from "../components/ui/dialog";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { DemoBadge, PageHeader, StatusDot } from "../components/ui/status";
import { timeAgo } from "../lib/utils";

const empty = {
  name: "",
  url: "",
  description: "",
  interval_seconds: "60",
  expected_status: "200",
  timeout_seconds: "5",
  enabled: true,
};

export function ServicesPage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [deleteSvc, setDeleteSvc] = useState<ServiceRecord | null>(null);
  const [detail, setDetail] = useState<ServiceRecord | null>(null);

  const { data: services, isLoading } = useQuery({
    queryKey: ["services"],
    queryFn: () => apiGet<ServiceRecord[]>("/monitoring/services"),
    refetchInterval: 15000,
  });

  const { data: checks } = useQuery({
    queryKey: ["checks", detail?.id],
    queryFn: () => apiGet<MonitoringCheck[]>(`/monitoring/services/${detail!.id}/checks?limit=30`),
    enabled: !!detail,
    refetchInterval: 15000,
  });

  const createMut = useMutation({
    mutationFn: () =>
      apiPost<ServiceRecord>("/monitoring/services", {
        ...form,
        interval_seconds: Number(form.interval_seconds),
        expected_status: Number(form.expected_status),
        timeout_seconds: Number(form.timeout_seconds),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["services"] });
      setCreateOpen(false);
      setForm(empty);
      setError(null);
    },
    onError: (e: Error) => setError(e.message),
  });

  const checkMut = useMutation({
    mutationFn: (id: number) => apiPost<MonitoringCheck>(`/monitoring/services/${id}/check`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["services"] });
      qc.invalidateQueries({ queryKey: ["checks"] });
    },
  });

  const toggleMut = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      apiPut(`/monitoring/services/${id}`, { enabled }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["services"] });
      toast(vars.enabled ? "Service enabled" : "Service disabled");
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => apiDelete(`/monitoring/services/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["services"] });
      setDeleteSvc(null);
    },
  });

  return (
    <div className="p-6">
      <PageHeader
        title="Service Monitoring"
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Services" }]}
        description="HTTP health checks run by the backend scheduler. Demo services are simulated; real checks hit the configured URL."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus size={14} /> Register service
          </Button>
        }
      />

      {error && (
        <div className="mb-4 rounded-md border border-[hsl(var(--destructive))]/40 bg-[hsl(var(--destructive))]/10 px-3 py-2 text-sm text-[hsl(var(--destructive))]">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-40" />)}
        </div>
      ) : !services?.length ? (
        <Card><CardContent><EmptyState icon={Activity} title="No services registered" /></CardContent></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((s) => (
            <Card key={s.id} className="cursor-pointer" onClick={() => setDetail(s)}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <StatusDot status={s.last_check?.success ? "up" : s.last_check ? "down" : "unknown"} />
                  {s.name}
                  {s.is_demo && <DemoBadge />}
                </CardTitle>
                {!s.enabled && <Badge tone="neutral">disabled</Badge>}
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="truncate font-mono text-xs text-[hsl(var(--muted-foreground))]">{s.url}</p>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[hsl(var(--muted-foreground))]">
                    Uptime 24h:{" "}
                    <span className={s.uptime_pct != null && s.uptime_pct < 99 ? "text-[hsl(var(--warning))]" : "text-[hsl(var(--success))]"}>
                      {s.uptime_pct != null ? `${s.uptime_pct}%` : "no data"}
                    </span>
                  </span>
                  {s.last_check && (
                    <span className="text-[hsl(var(--muted-foreground))]">
                      {s.last_check.response_time_ms != null ? `${Math.round(s.last_check.response_time_ms)}ms` : "—"} · {timeAgo(s.last_check.timestamp)}
                    </span>
                  )}
                </div>
                {s.last_check?.is_simulated && (
                  <p className="text-[10px] text-[hsl(var(--warning))]">simulated result</p>
                )}
                <div className="flex gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                  <Button variant="outline" size="sm" disabled={checkMut.isPending}
                    onClick={() => checkMut.mutate(s.id)}>
                    <RefreshCw size={12} /> Check now
                  </Button>
                  <Button variant="outline" size="sm" disabled={toggleMut.isPending}
                    onClick={() => toggleMut.mutate({ id: s.id, enabled: !s.enabled })}>
                    {s.enabled ? "Disable" : "Enable"}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteSvc(s)}>
                    <Trash2 size={12} className="text-[hsl(var(--destructive))]" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Register service">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }}>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Name *</label>
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">URL *</label>
            <Input required type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="https://status.example.com" />
            <p className="mt-1 text-[10px] text-[hsl(var(--muted-foreground))]">
              Private/loopback targets are blocked unless trusted internal monitoring is enabled in backend config.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Interval (s)</label>
              <Input type="number" value={form.interval_seconds} onChange={(e) => setForm({ ...form, interval_seconds: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Expected status</label>
              <Input type="number" value={form.expected_status} onChange={(e) => setForm({ ...form, expected_status: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Timeout (s)</label>
              <Input type="number" step="0.5" value={form.timeout_seconds} onChange={(e) => setForm({ ...form, timeout_seconds: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Description</label>
            <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={createMut.isPending}>Register</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={!!detail} onClose={() => setDetail(null)} title={detail?.name ?? ""} className="max-w-2xl">
        {detail && (
          <div className="space-y-3">
            <p className="font-mono text-xs text-[hsl(var(--muted-foreground))]">{detail.url}</p>
            <p className="text-sm">{detail.description}</p>
            <h4 className="text-xs font-semibold uppercase text-[hsl(var(--muted-foreground))]">Recent checks</h4>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {(checks ?? []).map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded bg-[hsl(var(--surface))] px-2 py-1 text-xs">
                  <span className={c.success ? "text-[hsl(var(--success))]" : "text-[hsl(var(--destructive))]"}>
                    {c.success ? "OK" : "FAIL"} {c.http_status ?? ""}
                  </span>
                  <span className="text-[hsl(var(--muted-foreground))]">
                    {c.response_time_ms != null ? `${Math.round(c.response_time_ms)}ms` : "—"} · {timeAgo(c.timestamp)}
                    {c.is_simulated && " · simulated"}
                  </span>
                </div>
              ))}
              {checks?.length === 0 && <p className="py-4 text-center text-xs text-[hsl(var(--muted-foreground))]">No checks yet.</p>}
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={!!deleteSvc}
        onClose={() => setDeleteSvc(null)}
        onConfirm={() => deleteSvc && deleteMut.mutate(deleteSvc.id)}
        title="Delete service"
        message={`Remove "${deleteSvc?.name}" and all of its check history?`}
      />
    </div>
  );
}
