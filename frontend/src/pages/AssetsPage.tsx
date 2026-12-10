import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Download, Plus, RotateCcw, Search, Server, Trash2, Upload } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "../lib/api";
import type { Asset, AssetType, Environment, Page } from "../types";
import { Button } from "../components/ui/button";
import { toast } from "../components/ui/toast";
import { Input, Select } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { Card, CardContent } from "../components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "../components/ui/table";
import { ConfirmDialog, Dialog } from "../components/ui/dialog";
import { assetSchema, zodErrors } from "../lib/validation";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { DemoBadge, PageHeader, statusTone } from "../components/ui/status";

const ASSET_TYPES: { value: AssetType; label: string }[] = [
  { value: "physical_server", label: "Physical server" },
  { value: "virtual_machine", label: "Virtual machine" },
  { value: "container", label: "Container" },
  { value: "workstation", label: "Workstation" },
  { value: "network_device", label: "Network device" },
  { value: "storage", label: "Storage" },
  { value: "cloud", label: "Cloud resource" },
];

const emptyForm = {
  name: "",
  hostname: "",
  asset_type: "virtual_machine" as AssetType,
  description: "",
  manufacturer: "",
  model: "",
  operating_system: "",
  cpu_cores: "",
  ram_gb: "",
  storage_gb: "",
  location: "",
  environment: "lab" as Environment,
  status: "online",
  tags: "",
  ip_addresses: [] as string[],
};

function AssetForm({
  initial,
  onSubmit,
  busy,
}: {
  initial?: Partial<typeof emptyForm> & { id?: number };
  onSubmit: (data: Record<string, unknown>) => void;
  busy: boolean;
}) {
  const [form, setForm] = useState({ ...emptyForm, ...initial });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <form
      className="grid grid-cols-2 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const payload = {
          ...form,
          cpu_cores: form.cpu_cores ? Number(form.cpu_cores) : null,
          ram_gb: form.ram_gb ? Number(form.ram_gb) : null,
          storage_gb: form.storage_gb ? Number(form.storage_gb) : null,
          tags: form.tags ? (form.tags ?? []).split(",").map((t) => t.trim()).filter(Boolean) : [],
          ip_addresses: form.ip_addresses
            .filter((ip) => ip.trim())
            .map((ip, i) => ({ address: ip.trim(), kind: "ipv4", is_primary: i === 0 })),
        };
        const parsed = assetSchema.safeParse(payload);
        if (!parsed.success) {
          setErrors(zodErrors(parsed.error));
          return;
        }
        setErrors({});
        onSubmit(payload);
      }}
    >
      {Object.entries(errors).map(([k, v]) => (
        <p key={k} className="col-span-2 text-xs text-[hsl(var(--destructive))]">{v}</p>
      ))}
      <div className="col-span-2 grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Name *</label>
          <Input required value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="web-01" />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Hostname</label>
          <Input value={form.hostname} onChange={(e) => set("hostname", e.target.value)} />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Type</label>
        <Select value={form.asset_type} onChange={(e) => set("asset_type", e.target.value)} className="w-full">
          {ASSET_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </Select>
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Environment</label>
        <Select value={form.environment} onChange={(e) => set("environment", e.target.value)} className="w-full">
          <option value="production">Production</option>
          <option value="development">Development</option>
          <option value="lab">Lab</option>
        </Select>
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Status</label>
        <Select value={form.status} onChange={(e) => set("status", e.target.value)} className="w-full">
          <option value="online">Online</option>
          <option value="degraded">Degraded</option>
          <option value="offline">Offline</option>
          <option value="maintenance">Maintenance</option>
          <option value="retired">Retired</option>
        </Select>
      </div>
      <div className="col-span-2">
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">IP addresses</label>
        <div className="space-y-1">
          {(form.ip_addresses ?? []).map((ip, i) => (
            <div key={i} className="flex gap-1">
              <Input
                value={ip}
                placeholder="192.168.1.10"
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    ip_addresses: (f.ip_addresses ?? []).map((v, j) => (j === i ? e.target.value : v)),
                  }))
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setForm((f) => ({ ...f, ip_addresses: (f.ip_addresses ?? []).filter((_, j) => j !== i) }))
                }
              >
                ✕
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setForm((f) => ({ ...f, ip_addresses: [...f.ip_addresses, ""] }))}
          >
            + Add IP
          </Button>
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Manufacturer</label>
        <Input value={form.manufacturer} onChange={(e) => set("manufacturer", e.target.value)} />
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Model</label>
        <Input value={form.model} onChange={(e) => set("model", e.target.value)} />
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">OS</label>
        <Input value={form.operating_system} onChange={(e) => set("operating_system", e.target.value)} />
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Location</label>
        <Input value={form.location} onChange={(e) => set("location", e.target.value)} />
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">CPU cores</label>
        <Input type="number" value={form.cpu_cores} onChange={(e) => set("cpu_cores", e.target.value)} />
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">RAM (GB)</label>
        <Input type="number" value={form.ram_gb} onChange={(e) => set("ram_gb", e.target.value)} />
      </div>
      <div>
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Storage (GB)</label>
        <Input type="number" value={form.storage_gb} onChange={(e) => set("storage_gb", e.target.value)} />
      </div>
      <div className="col-span-2">
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Tags (comma-separated)</label>
        <Input value={form.tags} onChange={(e) => set("tags", e.target.value)} />
      </div>
      <div className="col-span-2">
        <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Description</label>
        <Input value={form.description} onChange={(e) => set("description", e.target.value)} />
      </div>
      <div className="col-span-2 flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : initial?.id ? "Save changes" : "Create asset"}
        </Button>
      </div>
    </form>
  );
}

export function AssetsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [sel, setSel] = useState<number[]>([]);
  const [cols, setCols] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem("nexus-cols") ?? "{}");
    } catch {
      return {};
    }
  });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const { t } = useTranslation();
  const colCount = 5 + [cols.environment, cols.ip, cols.ram, cols.updated].filter((c) => c !== false).length;
  const [type, setType] = useState("");
  const [env, setEnv] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("name");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [editAsset, setEditAsset] = useState<Asset | null>(null);
  const [deleteAsset, setDeleteAsset] = useState<Asset | null>(null);
  const [error, setError] = useState<string | null>(null);

  const params = new URLSearchParams({ page: String(page), page_size: "20", sort, order });
  if (search) params.set("search", search);
  if (type) params.set("asset_type", type);
  if (env) params.set("environment", env);
  if (status) params.set("status", status);
  if (showTrash) params.set("deleted", "true");

  const { data, isLoading } = useQuery({
    queryKey: ["assets", params.toString()],
    queryFn: () => apiGet<Page<Asset>>(`/assets?${params}`),
  });

  const createMut = useMutation({
    mutationFn: (data: Record<string, unknown>) => apiPost<Asset>("/assets", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assets"] });
      setCreateOpen(false);
      setError(null);
    },
    onError: (e: Error) => setError(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Record<string, unknown> }) =>
      apiPut<Asset>(`/assets/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assets"] });
      setEditAsset(null);
      setError(null);
    },
    onError: (e: Error) => setError(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => apiDelete(`/assets/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assets"] });
      setDeleteAsset(null);
    },
  });

  const bulkStatus = useMutation({
    mutationFn: (status: string) =>
      Promise.all(sel.map((id) => apiPut(`/assets/${id}`, { status }))),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assets"] });
      setSel([]);
      toast("Status updated for selection", "success");
    },
  });
  const bulkDelete = useMutation({
    mutationFn: () => Promise.all(sel.map((id) => apiDelete(`/assets/${id}`))),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assets"] });
      setSel([]);
      toast("Assets deleted", "success");
    },
  });

  const exportJson = () => {
    fetch("/api/assets/export/json")
      .then((r) => r.json())
      .then((data) => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "nexus-inventory.json";
        a.click();
      });
  };

  const restoreMut = useMutation({
    mutationFn: (id: number) => apiPost(`/assets/${id}/restore`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assets"] }),
  });

  const exportCsv = () => {
    fetch("/api/assets/export/csv")
      .then((r) => r.text())
      .then((text) => {
        const blob = new Blob([text], { type: "text/csv" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "nexus-inventory.csv";
        a.click();
      });
  };

  const importCsv = async (file: File) => {
    const text = await file.text();
    const res = await fetch("/api/assets/import/csv", { method: "POST", body: text });
    const body = await res.json();
    qc.invalidateQueries({ queryKey: ["assets"] });
    setError(res.ok ? null : JSON.stringify(body));
    if (res.ok) alert(`Imported ${body.created} created, ${body.updated} updated.`);
  };

  const assets = data?.items ?? [];

  return (
    <div className="p-6">
      <PageHeader
        title="Infrastructure Inventory"
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Inventory" }]}
        description="All assets across servers, VMs, containers, network and storage."
        actions={
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0])}
            />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload size={14} /> Import CSV
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download size={14} /> Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={exportJson}>
              <Download size={14} /> Export JSON
            </Button>
            <Button variant={showTrash ? "default" : "outline"} size="sm" onClick={() => { setShowTrash((v) => !v); setPage(1); }}>
              Trash
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus size={14} /> New asset
            </Button>
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-center gap-2 p-3">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-2.5 text-[hsl(var(--muted-foreground))]" />
            <Input
              className="w-56 pl-8"
              placeholder="Search name, hostname, OS…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select aria-label="Filter by type" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
            <option value="">All types</option>
            {ASSET_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
          <Select aria-label="Filter by environment" value={env} onChange={(e) => { setEnv(e.target.value); setPage(1); }}>
            <option value="">All environments</option>
            <option value="production">Production</option>
            <option value="development">Development</option>
            <option value="lab">Lab</option>
          </Select>
          <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            <option value="online">Online</option>
            <option value="degraded">Degraded</option>
            <option value="offline">Offline</option>
            <option value="maintenance">Maintenance</option>
          </Select>
          <Select aria-label="Sort" value={`${sort}:${order}`} onChange={(e) => {
            const [s, o] = e.target.value.split(":");
            setSort(s);
            setOrder(o as "asc" | "desc");
          }}>
            <option value="name:asc">Name A→Z</option>
            <option value="name:desc">Name Z→A</option>
            <option value="updated_at:desc">Recently updated</option>
            <option value="ram_gb:desc">Most RAM</option>
          </Select>
          <span className="ml-auto text-xs text-[hsl(var(--muted-foreground))]">
            {data?.total ?? 0} assets
          </span>
        </CardContent>
      </Card>

      {error && (
        <div className="mb-4 rounded-md border border-[hsl(var(--destructive))]/40 bg-[hsl(var(--destructive))]/10 px-3 py-2 text-sm text-[hsl(var(--destructive))]">
          {error}
        </div>
      )}

      <Card>
        {sel.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-[hsl(var(--border))] bg-[hsl(var(--accent))]/40 px-3 py-2 text-xs">
            <span className="font-medium">{t("bulk.selected", { count: sel.length })}</span>
            <Select
              className="w-36"
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                bulkStatus.mutate(e.target.value);
                e.target.value = "";
              }}
            >
              <option value="">{t("bulk.setStatus")}…</option>
              <option value="online">online</option>
              <option value="degraded">degraded</option>
              <option value="offline">offline</option>
              <option value="maintenance">maintenance</option>
            </Select>
            <Button size="sm" variant="outline" onClick={() => setBulkOpen(true)}>
              <Trash2 size={12} className="text-[hsl(var(--destructive))]" /> {t("bulk.delete")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSel([])}>
              {t("common.cancel")}
            </Button>
            <span className="ml-auto flex gap-1">
              {["environment", "ip", "ram", "updated"].map((k) => (
                <button
                  key={k}
                  className="rounded border border-[hsl(var(--border))] px-1.5 py-0.5"
                  onClick={() => {
                    const next = { ...cols, [k]: cols[k] === false };
                    setCols(next);
                    localStorage.setItem("nexus-cols", JSON.stringify(next));
                  }}
                >
                  {k}: {cols[k] === false ? "off" : "on"}
                </button>
              ))}
            </span>
          </div>
        )}
        <Table>
          <THead>
            <TR>
              <TH className="w-8">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={sel.length > 0 && sel.length === assets.length}
                  onChange={(e) => setSel(e.target.checked ? assets.map((a) => a.id) : [])}
                />
              </TH>
              <TH>Name</TH>
              <TH>Type</TH>
              {cols.environment !== false && <TH>Environment</TH>}
              <TH>Status</TH>
              {cols.ip !== false && <TH>IP</TH>}
              {cols.ram !== false && <TH>RAM</TH>}
              {cols.updated !== false && <TH>Updated</TH>}
              <TH className="w-24"><span className="sr-only">Actions</span></TH>
            </TR>
          </THead>
          <TBody>
            {isLoading &&
              Array.from({ length: 6 }).map((_, i) => (
                <TR key={i}>
                  <TD colSpan={colCount}><Skeleton className="h-5 w-full" /></TD>
                </TR>
              ))}
            {!isLoading && assets.length === 0 && (
              <TR>
                <TD colSpan={colCount}>
                  <EmptyState icon={Server} title="No assets found"
                    description="Adjust filters or create your first asset." />
                </TD>
              </TR>
            )}
            {assets.map((a) => (
              <TR key={a.id} className="cursor-pointer" onClick={() => navigate(`/assets/${a.id}`)}>
                <TD onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    aria-label={`Select ${a.name}`}
                    checked={sel.includes(a.id)}
                    onChange={(e) =>
                      setSel((s) => (e.target.checked ? [...s, a.id] : s.filter((x) => x !== a.id)))
                    }
                  />
                </TD>
                <TD>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{a.name}</span>
                    {a.is_demo && <DemoBadge />}
                  </div>
                  <p className="text-[11px] text-[hsl(var(--muted-foreground))]">{a.hostname ?? ""}</p>
                </TD>
                <TD className="text-xs">{a.asset_type.replace("_", " ")}</TD>
                {cols.environment !== false && <TD><Badge tone={a.environment === "production" ? "info" : "neutral"}>{a.environment}</Badge></TD>}
                <TD><Badge tone={statusTone[a.status]}>{a.status}</Badge></TD>
                {cols.ip !== false && <TD className="font-mono text-xs">{(a.ip_addresses ?? [])[0]?.address ?? "—"}</TD>}
                {cols.ram !== false && <TD className="text-xs">{a.ram_gb ? `${a.ram_gb} GB` : "—"}</TD>}
                {cols.updated !== false && (
                  <TD className="text-xs text-[hsl(var(--muted-foreground))]">
                    {new Date(a.updated_at).toLocaleDateString()}
                  </TD>
                )}
                <TD onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${a.name}`}
                      onClick={() => setEditAsset(a)}>
                      <span className="text-xs">✎</span>
                    </Button>
                    {showTrash && (
                      <Button variant="ghost" size="icon" aria-label={`Restore ${a.name}`}
                        onClick={() => restoreMut.mutate(a.id)}>
                        <RotateCcw size={14} />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" aria-label={`Delete ${a.name}`}
                      onClick={() => setDeleteAsset(a)}>
                      <Trash2 size={14} className="text-[hsl(var(--destructive))]" />
                    </Button>
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>

      {data && data.pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-xs text-[hsl(var(--muted-foreground))]">
            Page {data.page} of {data.pages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="New asset">
        <AssetForm onSubmit={(d) => createMut.mutate(d)} busy={createMut.isPending} />
      </Dialog>

      <Dialog open={!!editAsset} onClose={() => setEditAsset(null)} title={`Edit ${editAsset?.name ?? ""}`}>
        {editAsset && (
          <AssetForm
            initial={{
              ...editAsset,
              tags: (editAsset.tags ?? []).join(", "),
              ip_addresses: (editAsset.ip_addresses ?? []).map((ip) => ip.address),
            } as unknown as Partial<typeof emptyForm>}
            onSubmit={(d) => updateMut.mutate({ id: editAsset.id, data: d })}
            busy={updateMut.isPending}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={!!deleteAsset}
        onClose={() => setDeleteAsset(null)}
        onConfirm={() => deleteAsset && deleteMut.mutate(deleteAsset.id)}
        title="Delete asset"
        message={`Delete "${deleteAsset?.name}"? This removes the asset and its IP records. Containers referencing it keep their record.`}
      />
      <ConfirmDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onConfirm={() => {
          bulkDelete.mutate();
          setBulkOpen(false);
        }}
        title={t("bulk.delete")}
        message={t("bulk.confirmDelete", { count: sel.length })}
      />
    </div>
  );
}
