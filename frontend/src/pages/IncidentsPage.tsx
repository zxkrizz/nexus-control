import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Plus, Siren } from "lucide-react";
import { apiGet, apiPost } from "../lib/api";
import type { Asset, Incident, IncidentSeverity, IncidentStatus, Page } from "../types";
import { Button } from "../components/ui/button";
import { toast } from "../components/ui/toast";
import { Card, CardContent } from "../components/ui/card";
import { Input, Select, Textarea } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { Dialog } from "../components/ui/dialog";
import { incidentSchema, zodErrors } from "../lib/validation";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { PageHeader, statusTone } from "../components/ui/status";
import { timeAgo } from "../lib/utils";

const sevTone: Record<IncidentSeverity, "destructive" | "warning" | "info" | "neutral"> = {
  critical: "destructive",
  high: "destructive",
  medium: "warning",
  low: "neutral",
};

export function IncidentsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = () => {
    const parsed = incidentSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error));
      return;
    }
    setErrors({});
    createMut.mutate();
  };
  const [form, setForm] = useState({
    title: "", description: "", severity: "medium" as IncidentSeverity, asset_ids: [] as number[],
  });

  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (severity) params.set("severity", severity);

  const { data: incidents, isLoading } = useQuery({
    queryKey: ["incidents", params.toString()],
    queryFn: () => apiGet<Incident[]>(`/incidents?${params}`),
  });
  const { data: stats } = useQuery({ queryKey: ["incident-stats"], queryFn: () => apiGet<{ open: number; total: number }>("/incidents/stats") });
  const { data: assets } = useQuery({
    queryKey: ["assets", "incident"],
    queryFn: () => apiGet<Page<Asset>>("/assets?page_size=100"),
  });

  const createMut = useMutation({
    mutationFn: () => apiPost<Incident>("/incidents", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["incidents"] });
      qc.invalidateQueries({ queryKey: ["incident-stats"] });
      setCreateOpen(false);
      setForm({ title: "", description: "", severity: "medium", asset_ids: [] });
    },
  });

  const open = (incidents ?? []).filter((i) => i.status !== "resolved");

  return (
    <div className="p-6">
      <PageHeader
        title="Incident Management"
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Incidents" }]}
        description={stats ? `${stats.open} active of ${stats.total} total` : undefined}
        actions={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus size={14} /> New incident</Button>}
      />

      <Card className="mb-4">
        <CardContent className="flex gap-2 p-3">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="monitoring">Monitoring</option>
            <option value="resolved">Resolved</option>
          </Select>
          <Select value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : !incidents?.length ? (
        <Card><CardContent><EmptyState icon={Siren} title="No incidents" description="Everything is quiet." /></CardContent></Card>
      ) : (
        <div className="space-y-2">
          {incidents.map((i) => (
            <Link key={i.id} to={`/incidents/${i.id}`}>
              <Card className="transition-colors hover:bg-[hsl(var(--accent))]/40">
                <CardContent className="flex items-center justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={sevTone[i.severity]}>{i.severity}</Badge>
                      <span className="truncate text-sm font-medium">{i.title}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-[hsl(var(--muted-foreground))]">{i.description}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <Badge tone={statusTone[i.status]}>{i.status}</Badge>
                    <span className="text-xs text-[hsl(var(--muted-foreground))]">{timeAgo(i.started_at)}</span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="New incident">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          {Object.entries(errors).map(([k, v]) => (
            <p key={k} className="text-xs text-[hsl(var(--destructive))]">{v}</p>
          ))}
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Title *</label>
            <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Severity</label>
              <Select className="w-full" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as IncidentSeverity })}>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Affected assets</label>
              <Select
                className="w-full"
                multiple
                size={4}
                value={form.asset_ids.map(String)}
                onChange={(e) =>
                  setForm({ ...form, asset_ids: [...e.target.selectedOptions].map((o) => Number(o.value)) })
                }
              >
                {(assets?.items ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Description</label>
            <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end">
            <Button type="button" disabled={createMut.isPending} onClick={submit}>Open incident</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
