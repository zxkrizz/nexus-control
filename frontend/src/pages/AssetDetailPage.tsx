import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { apiGet } from "../lib/api";
import type { Asset } from "../types";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Skeleton } from "../components/ui/skeleton";
import { DemoBadge, PageHeader, statusTone } from "../components/ui/status";
import { formatDate } from "../lib/utils";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-[hsl(var(--border))]/50 py-1.5 last:border-0">
      <span className="text-xs text-[hsl(var(--muted-foreground))]">{label}</span>
      <span className="text-right text-sm">{value}</span>
    </div>
  );
}

export function AssetDetailPage() {
  const { id } = useParams();
  const { data: asset, isLoading } = useQuery({
    queryKey: ["asset", id],
    queryFn: () => apiGet<Asset>(`/assets/${id}`),
    enabled: !!id,
  });
  const { data: related } = useQuery({
    queryKey: ["asset", id, "related"],
    queryFn: () => apiGet<Asset[]>(`/assets/${id}/related`),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="p-6">
        <Skeleton className="mb-4 h-8 w-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (!asset) return <div className="p-6 text-sm">Asset not found.</div>;

  return (
    <div className="p-6">
      <Link to="/assets" className="mb-3 inline-flex items-center gap-1 text-xs text-[hsl(var(--muted-foreground))] hover:text-foreground">
        <ArrowLeft size={12} /> Back to inventory
      </Link>
      <PageHeader
        title={asset.name}
        description={asset.description || undefined}
        crumbs={[
          { label: "Console Home", to: "/" },
          { label: "Inventory", to: "/assets" },
          { label: asset.name },
        ]}
        actions={<Badge tone={statusTone[asset.status]}>{asset.status}</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Hardware</CardTitle></CardHeader>
          <CardContent>
            <Row label="Type" value={asset.asset_type.replace("_", " ")} />
            <Row label="Manufacturer" value={asset.manufacturer ?? "—"} />
            <Row label="Model" value={asset.model ?? "—"} />
            <Row label="OS" value={asset.operating_system ?? "—"} />
            <Row label="CPU" value={asset.cpu_info ?? (asset.cpu_cores ? `${asset.cpu_cores} cores` : "—")} />
            <Row label="RAM" value={asset.ram_gb ? `${asset.ram_gb} GB` : "—"} />
            <Row label="Storage" value={asset.storage_gb ? `${asset.storage_gb} GB` : "—"} />
            <Row label="Location" value={asset.location ?? "—"} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Identity &amp; network</CardTitle></CardHeader>
          <CardContent>
            <Row label="Hostname" value={asset.hostname ?? "—"} />
            <Row label="Environment" value={<Badge tone={asset.environment === "production" ? "info" : "neutral"}>{asset.environment}</Badge>} />
            <Row label="IP addresses" value={
              <div className="flex flex-col items-end gap-0.5">
                {(asset.ip_addresses ?? []).length === 0 && <span>—</span>}
                {(asset.ip_addresses ?? []).map((ip) => (
                  <span key={ip.id} className="font-mono text-xs">
                    {ip.address}{ip.is_primary ? " (primary)" : ""}
                  </span>
                ))}
              </div>
            } />
            <Row label="Tags" value={
              <div className="flex flex-wrap justify-end gap-1">
                {(asset.tags ?? []).length === 0 && "—"}
                {(asset.tags ?? []).map((t) => <Badge key={t}>{t}</Badge>)}
              </div>
            } />
            <Row label="Created" value={formatDate(asset.created_at)} />
            <Row label="Updated" value={formatDate(asset.updated_at)} />
            {asset.is_demo && <Row label="Source" value={<DemoBadge />} />}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Related assets</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(!related || related.length === 0) && (
              <p className="py-4 text-center text-xs text-[hsl(var(--muted-foreground))]">
                No parent or child assets.
              </p>
            )}
            {related?.map((r) => (
              <Link key={r.id} to={`/assets/${r.id}`}
                className="flex items-center justify-between rounded-md bg-[hsl(var(--surface))] px-3 py-2 hover:bg-[hsl(var(--accent))]">
                <span className="text-sm">{r.name}</span>
                <Badge tone={statusTone[r.status]}>{r.status}</Badge>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
