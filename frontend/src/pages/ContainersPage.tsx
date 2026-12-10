import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Boxes, Plus, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "../lib/api";
import type { Asset, ContainerRecord, Page } from "../types";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { ConfirmDialog, Dialog } from "../components/ui/dialog";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { PageHeader, statusTone } from "../components/ui/status";

const empty = {
  name: "",
  image: "",
  image_tag: "latest",
  asset_id: "",
  port_mappings: "",
  network: "",
  restart_policy: "unless-stopped",
  status: "running",
};

export function ContainersPage() {
  const qc = useQueryClient();
  const [host, setHost] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<ContainerRecord | null>(null);
  const [form, setForm] = useState(empty);
  const [deleteC, setDeleteC] = useState<ContainerRecord | null>(null);

  const params = new URLSearchParams();
  if (host) params.set("host", host);
  if (status) params.set("status", status);
  if (search) params.set("search", search);

  const { data: containers, isLoading } = useQuery({
    queryKey: ["containers", params.toString()],
    queryFn: () => apiGet<ContainerRecord[]>(`/containers?${params}`),
  });
  const { data: assets } = useQuery({
    queryKey: ["assets", "container-hosts"],
    queryFn: () => apiGet<Page<Asset>>("/assets?page_size=100"),
  });

  const assetName = (id: number | null) =>
    assets?.items.find((a) => a.id === id)?.name ?? "—";

  const openCreate = () => {
    setForm(empty);
    setEdit(null);
    setCreateOpen(true);
  };
  const openEdit = (c: ContainerRecord) => {
    setForm({
      name: c.name,
      image: c.image,
      image_tag: c.image_tag,
      asset_id: c.asset_id ? String(c.asset_id) : "",
      port_mappings: c.port_mappings.join(", "),
      network: c.network ?? "",
      restart_policy: c.restart_policy,
      status: c.status,
    });
    setEdit(c);
    setCreateOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name,
        image: form.image,
        image_tag: form.image_tag,
        asset_id: form.asset_id ? Number(form.asset_id) : null,
        port_mappings: form.port_mappings ? form.port_mappings.split(",").map((p) => p.trim()).filter(Boolean) : [],
        network: form.network || null,
        restart_policy: form.restart_policy,
        status: form.status,
      };
      return edit ? apiPut(`/containers/${edit.id}`, payload) : apiPost("/containers", payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["containers"] });
      setCreateOpen(false);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => apiDelete(`/containers/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["containers"] });
      setDeleteC(null);
    },
  });

  return (
    <div className="p-6">
      <PageHeader
        title="Container Registry"
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Containers" }]}
        description="Inventory of containers across hosts. Records only — no Docker socket is exposed in this version."
        actions={<Button size="sm" onClick={openCreate}><Plus size={14} /> Register container</Button>}
      />

      <Card className="mb-4">
        <CardContent className="flex flex-wrap gap-2 p-3">
          <Input className="w-56" placeholder="Search name or image…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select value={host} onChange={(e) => setHost(e.target.value)}>
            <option value="">All hosts</option>
            {(assets?.items ?? []).map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="running">Running</option>
            <option value="stopped">Stopped</option>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[hsl(var(--border))] text-left text-xs uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Image</th>
              <th className="px-4 py-2">Host</th>
              <th className="px-4 py-2">Ports</th>
              <th className="px-4 py-2">Network</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={7} className="p-4"><Skeleton className="h-6" /></td></tr>
            )}
            {!isLoading && !containers?.length && (
              <tr><td colSpan={7}><EmptyState icon={Boxes} title="No containers registered" /></td></tr>
            )}
            {containers?.map((c) => (
              <tr key={c.id} className="border-b border-[hsl(var(--border))]/50 hover:bg-[hsl(var(--accent))]/40">
                <td className="px-4 py-2 font-medium">{c.name}</td>
                <td className="px-4 py-2 font-mono text-xs">{c.image}:{c.image_tag}</td>
                <td className="px-4 py-2 text-xs">{assetName(c.asset_id)}</td>
                <td className="px-4 py-2 font-mono text-xs">{c.port_mappings.join(", ") || "—"}</td>
                <td className="px-4 py-2 text-xs">{c.network ?? "—"}</td>
                <td className="px-4 py-2"><Badge tone={statusTone[c.status] ?? "neutral"}>{c.status}</Badge></td>
                <td className="px-4 py-2">
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>Edit</Button>
                    <Button variant="ghost" size="icon" onClick={() => setDeleteC(c)}>
                      <Trash2 size={13} className="text-[hsl(var(--destructive))]" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title={edit ? `Edit ${edit.name}` : "Register container"}>
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); saveMut.mutate(); }}>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Name *</label>
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Image *</label>
            <Input required value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="nginx" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Tag</label>
            <Input value={form.image_tag} onChange={(e) => setForm({ ...form, image_tag: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Host</label>
            <Select className="w-full" value={form.asset_id} onChange={(e) => setForm({ ...form, asset_id: e.target.value })}>
              <option value="">—</option>
              {(assets?.items ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Port mappings (comma-sep)</label>
            <Input value={form.port_mappings} onChange={(e) => setForm({ ...form, port_mappings: e.target.value })} placeholder="8080:80" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Network</label>
            <Input value={form.network} onChange={(e) => setForm({ ...form, network: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Restart policy</label>
            <Select className="w-full" value={form.restart_policy} onChange={(e) => setForm({ ...form, restart_policy: e.target.value })}>
              {["no", "always", "unless-stopped", "on-failure"].map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Status</label>
            <Select className="w-full" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="running">running</option>
              <option value="stopped">stopped</option>
              <option value="created">created</option>
            </Select>
          </div>
          <div className="col-span-2 flex justify-end">
            <Button type="submit" disabled={saveMut.isPending}>{edit ? "Save" : "Register"}</Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleteC}
        onClose={() => setDeleteC(null)}
        onConfirm={() => deleteC && deleteMut.mutate(deleteC.id)}
        title="Delete container record"
        message={`Remove "${deleteC?.name}" from the registry?`}
      />
    </div>
  );
}
