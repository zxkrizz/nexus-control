import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "../lib/api";
import type { Asset, MaintenanceStatus, MaintenanceWindow, Page } from "../types";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Input, Select, Textarea } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { ConfirmDialog, Dialog } from "../components/ui/dialog";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { PageHeader, statusTone } from "../components/ui/status";
import { formatDate } from "../lib/utils";

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
};

function CalendarView({
  windows,
  month,
  onMonth,
  onOpen,
}: {
  windows: MaintenanceWindow[];
  month: Date;
  onMonth: (d: Date) => void;
  onOpen: (w: MaintenanceWindow) => void;
}) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const startPad = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: startPad }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)),
  ];
  const byDay = new Map<string, MaintenanceWindow[]>();
  for (const w of windows) {
    const key = w.starts_at.slice(0, 10);
    byDay.set(key, [...(byDay.get(key) ?? []), w]);
  }
  const todayKey = new Date().toISOString().slice(0, 10);

  return (
    <Card>
      <CardContent className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <Button variant="outline" size="sm" onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
            ← Previous
          </Button>
          <p className="text-sm font-semibold">
            {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </p>
          <Button variant="outline" size="sm" onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
            Next →
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-px bg-[hsl(var(--border))] text-xs">
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
            <div key={d} className="bg-[hsl(var(--muted))] px-2 py-1 text-center font-semibold text-[hsl(var(--muted-foreground))]">
              {d}
            </div>
          ))}
          {cells.map((day, i) => {
            const key = day ? day.toISOString().slice(0, 10) : "";
            const items = day ? byDay.get(key) ?? [] : [];
            return (
              <div
                key={i}
                className={`min-h-20 bg-card p-1 ${day && key === todayKey ? "ring-1 ring-inset ring-[hsl(var(--primary))]" : ""}`}
              >
                {day && <p className="mb-1 text-[10px] text-[hsl(var(--muted-foreground))]">{day.getDate()}</p>}
                {items.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => onOpen(w)}
                    className="mb-1 block w-full truncate rounded-sm bg-[hsl(var(--accent))] px-1 py-0.5 text-left text-[10px] text-[hsl(var(--primary))] hover:underline"
                  >
                    {w.title}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export function MaintenancePage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<MaintenanceWindow | null>(null);
  const [deleteW, setDeleteW] = useState<MaintenanceWindow | null>(null);
  const [view, setView] = useState<"list" | "calendar">("list");
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [form, setForm] = useState({
    title: "", description: "", starts_at: "", ends_at: "", asset_ids: [] as number[],
    status: "scheduled" as MaintenanceStatus, notes: "",
  });

  const { data: windows, isLoading } = useQuery({
    queryKey: ["maintenance"],
    queryFn: () => apiGet<MaintenanceWindow[]>("/maintenance"),
  });
  const { data: assets } = useQuery({
    queryKey: ["assets", "maintenance"],
    queryFn: () => apiGet<Page<Asset>>("/assets?page_size=100"),
  });

  const openCreate = () => {
    setForm({
      title: "", description: "",
      starts_at: toLocalInput(new Date(Date.now() + 86400000).toISOString()),
      ends_at: toLocalInput(new Date(Date.now() + 93600000).toISOString()),
      asset_ids: [], status: "scheduled", notes: "",
    });
    setEdit(null);
    setCreateOpen(true);
  };
  const openEdit = (w: MaintenanceWindow) => {
    setForm({
      title: w.title, description: w.description,
      starts_at: toLocalInput(w.starts_at), ends_at: toLocalInput(w.ends_at),
      asset_ids: w.asset_ids ?? [], status: w.status, notes: w.notes ?? "",
    });
    setEdit(w);
    setCreateOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        title: form.title,
        description: form.description,
        starts_at: new Date(form.starts_at).toISOString(),
        ends_at: new Date(form.ends_at).toISOString(),
        asset_ids: form.asset_ids,
        status: form.status,
        notes: form.notes || null,
      };
      return edit ? apiPut(`/maintenance/${edit.id}`, payload) : apiPost("/maintenance", payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["maintenance"] });
      setCreateOpen(false);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => apiDelete(`/maintenance/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["maintenance"] });
      setDeleteW(null);
    },
  });

  const assetName = (aid: number) => assets?.items.find((a) => a.id === aid)?.name ?? `#${aid}`;
  const sorted = (windows ?? []).slice().sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  return (
    <div className="p-6">
      <PageHeader
        title="Maintenance Management"
        description="Planned windows, their affected assets and outcomes."
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Maintenance" }]}
        actions={
          <>
            <div className="flex overflow-hidden rounded-md border border-[hsl(var(--border))]">
              <button
                className={`px-3 py-1.5 text-xs ${view === "list" ? "bg-[hsl(var(--accent))] font-medium text-[hsl(var(--primary))]" : "bg-card text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"}`}
                onClick={() => setView("list")}
              >
                List
              </button>
              <button
                className={`px-3 py-1.5 text-xs ${view === "calendar" ? "bg-[hsl(var(--accent))] font-medium text-[hsl(var(--primary))]" : "bg-card text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"}`}
                onClick={() => setView("calendar")}
              >
                Calendar
              </button>
            </div>
            <Button size="sm" onClick={openCreate}><Plus size={14} /> Schedule window</Button>
          </>
        }
      />

      {view === "calendar" ? (
        <CalendarView windows={sorted} month={month} onMonth={setMonth} onOpen={openEdit} />
      ) : isLoading ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : !sorted.length ? (
        <Card><CardContent><EmptyState icon={CalendarClock} title="No maintenance windows" /></CardContent></Card>
      ) : (
        <div className="space-y-2">
          {sorted.map((w) => (
            <Card key={w.id}>
              <CardContent className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone[w.status]}>{w.status.replace("_", " ")}</Badge>
                    <span className="truncate text-sm font-medium">{w.title}</span>
                  </div>
                  <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                    {formatDate(w.starts_at)} → {formatDate(w.ends_at)}
                    {(w.asset_ids ?? []).length > 0 && ` · ${(w.asset_ids ?? []).map(assetName).join(", ")}`}
                  </p>
                  {w.description && <p className="mt-1 truncate text-xs text-[hsl(var(--muted-foreground))]">{w.description}</p>}
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="outline" size="sm" onClick={() => openEdit(w)}>Edit</Button>
                  <Button variant="ghost" size="icon" onClick={() => setDeleteW(w)}>
                    <Trash2 size={13} className="text-[hsl(var(--destructive))]" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title={edit ? "Edit window" : "Schedule maintenance"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); saveMut.mutate(); }}>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Title *</label>
            <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Starts</label>
              <Input type="datetime-local" required value={form.starts_at}
                onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Ends</label>
              <Input type="datetime-local" required value={form.ends_at}
                onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Status</label>
              <Select className="w-full" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as MaintenanceStatus })}>
                <option value="scheduled">Scheduled</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Affected assets</label>
              <Select className="w-full" multiple size={4} value={form.asset_ids.map(String)}
                onChange={(e) => setForm({ ...form, asset_ids: [...e.target.selectedOptions].map((o) => Number(o.value)) })}>
                {(assets?.items ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Description</label>
            <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Notes</label>
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={saveMut.isPending}>{edit ? "Save" : "Schedule"}</Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleteW}
        onClose={() => setDeleteW(null)}
        onConfirm={() => deleteW && deleteMut.mutate(deleteW.id)}
        title="Delete window"
        message={`Delete "${deleteW?.title}"?`}
      />
    </div>
  );
}
