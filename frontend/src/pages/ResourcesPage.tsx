import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiGet } from "../lib/api";
import type { Asset, Page, MetricPoint } from "../types";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Select } from "../components/ui/input";
import { Skeleton } from "../components/ui/skeleton";
import { PageHeader } from "../components/ui/status";

const chartTooltip = {
  contentStyle: {
    background: "hsl(0 0% 100%)",
    border: "1px solid hsl(180 5% 85%)",
    borderRadius: 8,
    fontSize: 12,
  },
};

function MetricChart({
  title,
  kind,
  assetId,
  color,
}: {
  title: string;
  kind: string;
  assetId: number | null;
  color: string;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["metrics", kind, assetId],
    queryFn: () =>
      apiGet<Page<MetricPoint>>(
        `/monitoring/metrics?kind=${kind}&hours=24${assetId ? `&asset_id=${assetId}` : ""}&page_size=500`,
      ),
    refetchInterval: 30000,
  });

  const points = (data?.items ?? [])
    .slice()
    .reverse()
    .map((m) => ({
      time: new Date(m.timestamp).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
      value: m.value,
    }));

  const latest = points[points.length - 1];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>{title}</span>
          {latest && (
            <span className="font-mono text-xs text-[hsl(var(--muted-foreground))]">
              now: {latest.value.toFixed(1)}%
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-40" />
        ) : (
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={points}>
              <defs>
                <linearGradient id={`g-${kind}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(180 5% 85%)" />
              <XAxis dataKey="time" tick={{ fontSize: 10, fill: "hsl(215 8% 36%)" }} interval="preserveStartEnd" />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "hsl(215 8% 36%)" }} unit="%" width={40} />
              <Tooltip {...chartTooltip} />
              <Area type="monotone" dataKey="value" stroke={color} fill={`url(#g-${kind})`} strokeWidth={1.5} name={title} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function ResourcesPage() {
  const [assetId, setAssetId] = useState<string>("");
  const { data: assetsPage } = useQuery({
    queryKey: ["assets", "resources"],
    queryFn: () => apiGet<Page<Asset>>("/assets?page_size=100"),
  });

  const selected = assetId ? Number(assetId) : null;

  return (
    <div className="p-6">
      <PageHeader
        title="Resource Monitoring"
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Resources" }]}
        description="Fleet-wide CPU, memory, disk and network trends. All values are simulated until a local agent is deployed."
        actions={
          <Select value={assetId} onChange={(e) => setAssetId(e.target.value)} className="w-56">
            <option value="">Fleet average</option>
            {(assetsPage?.items ?? []).map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
        }
      />

      <div className="mb-4 rounded-md border border-[hsl(var(--warning))]/30 bg-[hsl(var(--warning))]/5 px-3 py-2 text-xs text-[hsl(var(--muted-foreground))]">
        <span className="font-medium text-[hsl(var(--warning))]">Simulated data.</span> The backend uses a
        MetricsProvider abstraction (SimulatedMetricsProvider today). A future local agent implementing the same
        interface will collect real metrics from Linux/Windows hosts without UI changes.
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <MetricChart title="CPU usage" kind="cpu" assetId={selected} color="hsl(203 100% 37%)" />
        <MetricChart title="Memory usage" kind="memory" assetId={selected} color="hsl(108 96% 26%)" />
        <MetricChart title="Disk utilization" kind="disk" assetId={selected} color="hsl(26 87% 50%)" />
        <Card>
          <CardHeader><CardTitle>Network traffic</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <MetricChart title="In" kind="network_in" assetId={selected} color="hsl(196 100% 39%)" />
              <MetricChart title="Out" kind="network_out" assetId={selected} color="hsl(275 100% 35%)" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
