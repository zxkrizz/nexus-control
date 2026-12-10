import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { apiGet, apiPut } from "../lib/api";
import type { Asset, IncidentDetail, IncidentStatus, Page } from "../types";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select, Textarea } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { Skeleton } from "../components/ui/skeleton";
import { PageHeader, statusTone } from "../components/ui/status";
import { formatDate } from "../lib/utils";

const FLOW: IncidentStatus[] = ["open", "investigating", "monitoring", "resolved"];

function SlaTimer({ since, active }: { since: string; active: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => tick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, [active]);
  const mins = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 60_000));
  const label = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
  return (
    <span className="rounded-sm border border-[hsl(var(--border))] px-2 py-0.5 text-xs text-[hsl(var(--muted-foreground))]">
      SLA {label}
    </span>
  );
}

export function IncidentDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const { data: inc, isLoading } = useQuery({
    queryKey: ["incident", id],
    queryFn: () => apiGet<IncidentDetail>(`/incidents/${id}`),
    enabled: !!id,
  });
  const { data: assets } = useQuery({
    queryKey: ["assets", "incident-detail"],
    queryFn: () => apiGet<Page<Asset>>("/assets?page_size=200").then((p) => p.items),
  });

  const [message, setMessage] = useState("");
  const [rootCause, setRootCause] = useState("");
  const [notes, setNotes] = useState("");
  const [assetIds, setAssetIds] = useState<number[] | null>(null);

  const updateMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) => apiPut(`/incidents/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["incident", id] });
      setMessage("");
    },
  });

  if (isLoading) return <div className="p-6"><Skeleton className="h-64" /></div>;
  if (!inc) return <div className="p-6 text-sm">Incident not found.</div>;

  const idx = FLOW.indexOf(inc.status);
  const assetName = (aid: number) => assets?.find((a) => a.id === aid)?.name ?? `#${aid}`;

  return (
    <div className="p-6">
      <Link to="/incidents" className="mb-3 inline-flex items-center gap-1 text-xs text-[hsl(var(--muted-foreground))] hover:text-foreground">
        <ArrowLeft size={12} /> All incidents
      </Link>
      <PageHeader
        title={inc.title}
        description={inc.description || undefined}
        crumbs={[
          { label: "Console Home", to: "/" },
          { label: "Incidents", to: "/incidents" },
          { label: inc.title },
        ]}
        actions={
          <span className="flex items-center gap-2">
            <SlaTimer since={inc.created_at} active={inc.status !== "resolved"} />
            <Badge tone={statusTone[inc.status]}>{inc.status}</Badge>
          </span>
        }
      />

      <div className="mb-4 flex items-center gap-1">
        {FLOW.map((s, i) => (
          <div key={s} className="flex items-center gap-1">
            <div
              className={`rounded-full px-3 py-1 text-xs ${
                i <= idx ? "bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))]" : "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
              }`}
            >
              {s}
            </div>
            {i < FLOW.length - 1 && <span className="text-xs text-[hsl(var(--muted-foreground))]">→</span>}
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader><CardTitle>Timeline</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {inc.updates.map((u) => (
                <div key={u.id} className="rounded-md bg-[hsl(var(--surface))] px-3 py-2">
                  <p className="text-sm">{u.message}</p>
                  <p className="mt-0.5 text-[10px] text-[hsl(var(--muted-foreground))]">
                    {formatDate(u.created_at)}{u.status ? ` · ${u.status}` : ""}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Update incident</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Status</label>
                  <Select
                    className="w-full"
                    value={inc.status}
                    onChange={(e) =>
                      updateMut.mutate({
                        status: e.target.value,
                        update_message: message || undefined,
                        root_cause: rootCause || inc.root_cause || undefined,
                        resolution_notes: notes || inc.resolution_notes || undefined,
                      })
                    }
                  >
                    {FLOW.map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Add timeline note</label>
                  <Input className="h-9" value={message} onChange={(e) => setMessage(e.target.value)}
                    placeholder="What changed?" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Root cause</label>
                <Textarea rows={2} value={rootCause || inc.root_cause || ""} onChange={(e) => setRootCause(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Resolution notes</label>
                <Textarea rows={2} value={notes || inc.resolution_notes || ""} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div className="flex justify-end">
                <Button size="sm" disabled={updateMut.isPending}
                  onClick={() =>
                    updateMut.mutate({
                      root_cause: rootCause || undefined,
                      resolution_notes: notes || undefined,
                      update_message: message || "Notes updated",
                    })
                  }>
                  Save notes
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><span className="text-xs text-[hsl(var(--muted-foreground))]">Severity: </span>
                <Badge tone={inc.severity === "critical" || inc.severity === "high" ? "destructive" : "warning"}>{inc.severity}</Badge></p>
              <p><span className="text-xs text-[hsl(var(--muted-foreground))]">Started: </span>{formatDate(inc.started_at)}</p>
              {inc.resolved_at && (
                <p><span className="text-xs text-[hsl(var(--muted-foreground))]">Resolved: </span>{formatDate(inc.resolved_at)}</p>
              )}
              <div>
                <p className="mb-1 text-xs text-[hsl(var(--muted-foreground))]">Affected assets</p>
                <Select
                  className="mb-1 w-full"
                  multiple
                  size={4}
                  value={(assetIds ?? inc.asset_ids ?? []).map(String)}
                  onChange={(e) =>
                    setAssetIds([...e.target.selectedOptions].map((o) => Number(o.value)))
                  }
                >
                  {(assets ?? []).map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </Select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={updateMut.isPending || assetIds === null}
                  onClick={() => updateMut.mutate({ asset_ids: assetIds!, update_message: "Affected assets updated" })}
                >
                  Save assets
                </Button>
                <div className="mt-2 flex flex-wrap gap-1">
                  {(inc.asset_ids ?? []).length === 0 && <span className="text-xs">—</span>}
                  {(inc.asset_ids ?? []).map((aid) => (
                    <Link key={aid} to={`/assets/${aid}`}>
                      <Badge tone="info">{assetName(aid)}</Badge>
                    </Link>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
