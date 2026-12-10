import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Search, Upload } from "lucide-react";
import { apiGet, apiPost } from "../lib/api";
import { toast } from "../components/ui/toast";
import { PageHeader } from "../components/ui/status";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import type { DiscoveryCandidate, DiscoveryScan } from "../types";

export function DiscoveryPage() {
  const qc = useQueryClient();
  const [target, setTarget] = useState("192.168.1.0/24");
  const [scanId, setScanId] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);

  const scans = useQuery({ queryKey: ["scans"], queryFn: () => apiGet<DiscoveryScan[]>("/discovery/scans") });
  const detail = useQuery({
    queryKey: ["scan", scanId],
    queryFn: () => apiGet<{ scan: DiscoveryScan; candidates: DiscoveryCandidate[] }>(`/discovery/scans/${scanId}`),
    enabled: scanId !== null,
    refetchInterval: (q) => (q.state.data?.scan.status === "running" ? 1500 : false),
  });

  useEffect(() => {
    if (detail.data?.scan.status === "done") qc.invalidateQueries({ queryKey: ["scans"] });
  }, [detail.data?.scan.status]);

  const start = useMutation({
    mutationFn: () => apiPost<DiscoveryScan>("/discovery/scans", { target }),
    onSuccess: (s) => {
      setScanId(s.id);
      setSelected([]);
    },
    onError: (e: Error) => toast(e.message, "error"),
  });

  const importSel = useMutation({
    mutationFn: () =>
      apiPost<DiscoveryCandidate[]>(`/discovery/scans/${scanId}/import`, { candidate_ids: selected }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scan", scanId] });
      toast("Candidates imported as assets", "success");
      setSelected([]);
    },
    onError: (e: Error) => toast(e.message, "error"),
  });

  const candidates = detail.data?.candidates ?? [];
  const fresh = candidates.filter((c) => !c.imported && !c.asset_id);

  return (
    <div className="p-6">
      <PageHeader
        title="Discovery"
        description="Probe an IP range with ICMP/TCP, resolve names, dedupe against inventory."
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Discovery" }]}
      />
      <div className="mb-4 flex items-center gap-2">
        <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="10.0.0.0/24 or 10.0.0.1-10.0.0.50" />
        <Button size="sm" onClick={() => start.mutate()} disabled={start.isPending || !target}>
          <Play size={14} /> Start scan
        </Button>
      </div>

      {detail.data && (
        <div className="mb-4 rounded-md border border-[hsl(var(--border))] bg-card">
          <div className="flex items-center justify-between border-b border-[hsl(var(--border))] px-3 py-2 text-xs">
            <span>
              Scan #{detail.data.scan.id} · {detail.data.scan.target} ·{" "}
              <Badge tone={detail.data.scan.status === "done" ? "success" : "info"}>{detail.data.scan.status}</Badge> · found {detail.data.scan.found}
            </span>
            <Button size="sm" disabled={!fresh.length || !selected.length} onClick={() => importSel.mutate()}>
              <Upload size={14} /> Import selected ({selected.length})
            </Button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                <th className="px-3 py-2" />
                <th className="px-3 py-2">IP</th>
                <th className="px-3 py-2">Hostname</th>
                <th className="px-3 py-2">MAC</th>
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Inventory</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((c) => (
                <tr key={c.id} className="border-b border-[hsl(var(--border))] last:border-0">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      disabled={!!c.imported || !!c.asset_id}
                      checked={selected.includes(c.id)}
                      onChange={(e) =>
                        setSelected((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))
                      }
                    />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{c.ip}</td>
                  <td className="px-3 py-2 text-xs">{c.hostname ?? "—"}</td>
                  <td className="px-3 py-2 font-mono text-xs text-[hsl(var(--muted-foreground))]">{c.mac ?? "—"}</td>
                  <td className="px-3 py-2 text-xs">{c.source}</td>
                  <td className="px-3 py-2 text-xs">
                    {c.asset_id ? (
                      <Link to={`/assets/${c.asset_id}`} className="text-[hsl(var(--primary))]">
                        asset #{c.asset_id}
                      </Link>
                    ) : c.imported ? (
                      "imported"
                    ) : (
                      <span className="text-[hsl(var(--muted-foreground))]">new</span>
                    )}
                  </td>
                </tr>
              ))}
              {!candidates.length && detail.data.scan.status !== "running" && (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-[hsl(var(--muted-foreground))]">No candidates</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Search size={14} /> Scan history</h2>
      <div className="rounded-md border border-[hsl(var(--border))] bg-card">
        <table className="w-full text-sm">
          <tbody>
            {(scans.data ?? []).map((s) => (
              <tr key={s.id} className="border-b border-[hsl(var(--border))] last:border-0">
                <td className="px-3 py-2 text-xs">#{s.id}</td>
                <td className="px-3 py-2 text-xs font-mono">{s.target}</td>
                <td className="px-3 py-2 text-xs">{s.status} · found {s.found}</td>
                <td className="px-3 py-2 text-right">
                  <button className="text-xs text-[hsl(var(--primary))]" onClick={() => setScanId(s.id)}>
                    view
                  </button>
                </td>
              </tr>
            ))}
            {!scans.data?.length && (
              <tr><td className="px-3 py-6 text-center text-xs text-[hsl(var(--muted-foreground))]">No scans yet</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
