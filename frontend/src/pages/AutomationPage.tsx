import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import hljs from "highlight.js";
import { Check, Copy, FileCode2, Play, Plus, Search, Trash2, Zap } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "../lib/api";
import type { ScriptDetail, ScriptRecord, ScriptRun, ScriptSchedule } from "../types";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Input, Select, Textarea } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { ConfirmDialog, Dialog } from "../components/ui/dialog";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { DemoBadge, PageHeader } from "../components/ui/status";
import { timeAgo } from "../lib/utils";

const LANGS = ["bash", "powershell", "python", "terraform", "yaml"] as const;

function CodeBlock({ code, language }: { code: string; language: string }) {
  const html = hljs.highlight(code, { language: hljs.getLanguage(language) ? language : "plaintext" }).value;
  return (
    <pre className="max-h-72 overflow-auto rounded-md border border-[hsl(var(--border))] bg-[hsl(0_0%_98%)] p-3 text-xs">
      <code className="font-mono" dangerouslySetInnerHTML={{ __html: html }} />
    </pre>
  );
}

export function AutomationPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [language, setLanguage] = useState("");
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState<ScriptRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editCode, setEditCode] = useState<string | null>(null);
  const [deleteS, setDeleteS] = useState<ScriptRecord | null>(null);
  const [copied, setCopied] = useState(false);
  const [openRun, setOpenRun] = useState<number | null>(null);
  const [cron, setCron] = useState("* * * * *");
  const [form, setForm] = useState({
    name: "", description: "", category: "General", language: "bash" as string, code: "", tags: "",
  });

  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (language) params.set("language", language);
  if (category) params.set("category", category);

  const { data: scripts, isLoading } = useQuery({
    queryKey: ["scripts", params.toString()],
    queryFn: () => apiGet<ScriptRecord[]>(`/automation?${params}`),
  });
  const { data: detail } = useQuery({
    queryKey: ["script", selected?.id],
    queryFn: () => apiGet<ScriptDetail>(`/automation/${selected!.id}`),
    enabled: !!selected,
  });
  const { data: runs } = useQuery({
    queryKey: ["runs", selected?.id],
    queryFn: () => apiGet<ScriptRun[]>(`/automation/${selected!.id}/runs`),
    enabled: !!selected,
  });
  const { data: schedules } = useQuery({
    queryKey: ["schedules"],
    queryFn: () => apiGet<ScriptSchedule[]>("/automation/schedules"),
  });

  const runMut = useMutation({
    mutationFn: (dry: boolean) => apiPost<ScriptRun>(`/automation/${current!.id}/run`, { dry_run: dry }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["runs", selected?.id] }),
  });
  const schedMut = useMutation({
    mutationFn: () => apiPost<ScriptSchedule>("/automation/schedules", { script_id: current!.id, cron }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["schedules"] }),
  });
  const schedDel = useMutation({
    mutationFn: (id: number) => apiDelete(`/automation/schedules/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["schedules"] }),
  });

  const current = detail ?? (selected as ScriptDetail | null);

  const createMut = useMutation({
    mutationFn: () =>
      apiPost<ScriptRecord>("/automation", {
        ...form,
        tags: form.tags ? (form.tags ?? []).split(",").map((t) => t.trim()).filter(Boolean) : [],
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scripts"] });
      setCreateOpen(false);
      setForm({ name: "", description: "", category: "General", language: "bash", code: "", tags: "" });
    },
  });

  const saveCodeMut = useMutation({
    mutationFn: (code: string) => apiPut(`/automation/${current!.id}`, { code }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scripts"] });
      qc.invalidateQueries({ queryKey: ["script", current!.id] });
      setEditCode(null);
    },
  });

  const restoreMut = useMutation({
    mutationFn: (version: number) => apiPost(`/automation/${current!.id}/versions/${version}/restore`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scripts"] });
      qc.invalidateQueries({ queryKey: ["script", current!.id] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => apiDelete(`/automation/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scripts"] });
      setDeleteS(null);
      setSelected(null);
    },
  });

  const copy = async () => {
    if (!current) return;
    await navigator.clipboard.writeText(current.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="p-6">
      <PageHeader
        title="Automation Library"
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Automation" }]}
        description="Stored scripts with version history. Nothing here is ever executed automatically."
        actions={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus size={14} /> New script</Button>}
      />

      <Card className="mb-4">
        <CardContent className="flex flex-wrap gap-2 p-3">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-2.5 text-[hsl(var(--muted-foreground))]" />
            <Input className="w-56 pl-8" placeholder="Search scripts…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">All languages</option>
            {LANGS.map((l) => <option key={l} value={l}>{l}</option>)}
          </Select>
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {[...new Set((scripts ?? []).map((s) => s.category))].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-2">
          {isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}
          {!isLoading && !scripts?.length && (
            <Card><CardContent><EmptyState icon={FileCode2} title="No scripts" /></CardContent></Card>
          )}
          {scripts?.map((s) => (
            <Card
              key={s.id}
              className={`cursor-pointer transition-colors ${current?.id === s.id ? "bg-[hsl(var(--accent))]" : "hover:bg-[hsl(var(--accent))]/40"}`}
              onClick={() => { setSelected(s); setEditCode(null); }}
            >
              <CardContent className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium">{s.name}</span>
                  {s.is_demo && <DemoBadge />}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <Badge tone="info">{s.language}</Badge>
                  <Badge>v{s.version}</Badge>
                  <span className="text-[10px] text-[hsl(var(--muted-foreground))]">{timeAgo(s.updated_at)}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="lg:col-span-2">
          {!current ? (
            <Card><CardContent><EmptyState icon={FileCode2} title="Select a script" description="Pick a script from the list to view its code." /></CardContent></Card>
          ) : (
            <Card>
              <CardContent className="p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">{current.name}</h3>
                    <p className="text-xs text-[hsl(var(--muted-foreground))]">{current.description}</p>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="outline" size="sm" onClick={() => runMut.mutate(false)} disabled={runMut.isPending}>
                      <Play size={12} /> Run
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => runMut.mutate(true)} disabled={runMut.isPending}>
                      <Zap size={12} /> Dry-run
                    </Button>
                    <Button variant="outline" size="sm" onClick={copy}>
                      {copied ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setEditCode(editCode === null ? current.code : null)}>
                      {editCode === null ? "Edit" : "Close"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleteS(current)}>
                      <Trash2 size={12} className="text-[hsl(var(--destructive))]" />
                    </Button>
                  </div>
                </div>
                <div className="mb-2 flex flex-wrap gap-1">
                  <Badge tone="info">{current.language}</Badge>
                  <Badge>{current.category}</Badge>
                  <Badge>v{current.version}</Badge>
                  {(current.tags ?? []).map((t) => <Badge key={t}>{t}</Badge>)}
                </div>

                {editCode !== null ? (
                  <div className="space-y-2">
                    <Textarea className="h-64" value={editCode} onChange={(e) => setEditCode(e.target.value)} />
                    <div className="flex justify-end">
                      <Button size="sm" disabled={saveCodeMut.isPending}
                        onClick={() => saveCodeMut.mutate(editCode)}>
                        Save new version
                      </Button>
                    </div>
                  </div>
                ) : (
                  <CodeBlock code={current.code} language={current.language} />
                )}

                {current.versions && current.versions.length > 0 && (
                  <div className="mt-4">
                    <h4 className="mb-2 text-xs font-semibold uppercase text-[hsl(var(--muted-foreground))]">
                      Version history
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {current.versions.map((v) => (
                        <Button key={v.id} variant="outline" size="sm"
                          onClick={() => confirm(`Restore v${v.version}?`) && restoreMut.mutate(v.version)}>
                          v{v.version} · {timeAgo(v.created_at)}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-4">
                  <h4 className="mb-2 text-xs font-semibold uppercase text-[hsl(var(--muted-foreground))]">
                    Run history
                  </h4>
                  <div className="rounded-md border border-[hsl(var(--border))]">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                          <th className="px-3 py-2">When</th>
                          <th className="px-3 py-2">Mode</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Exit</th>
                          <th className="px-3 py-2">Duration</th>
                          <th className="px-3 py-2">By</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(runs ?? []).map((r) => (
                          <tr key={r.id} className="border-b border-[hsl(var(--border))] last:border-0">
                            <td className="px-3 py-2 text-xs">{timeAgo(r.started_at)}</td>
                            <td className="px-3 py-2 text-xs">{r.mode}</td>
                            <td className="px-3 py-2">
                              <Badge tone={r.status === "success" ? "success" : r.status === "failed" || r.status === "timeout" ? "destructive" : "info"}>
                                {r.status}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-xs">{r.exit_code ?? "—"}</td>
                            <td className="px-3 py-2 text-xs">{r.duration_ms != null ? `${r.duration_ms} ms` : "—"}</td>
                            <td className="px-3 py-2 text-xs">{r.triggered_by}</td>
                          </tr>
                        ))}
                        {!runs?.length && (
                          <tr><td colSpan={6} className="px-3 py-4 text-center text-xs text-[hsl(var(--muted-foreground))]">No runs yet</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {openRun !== null && (runs ?? []).filter((r) => r.id === openRun).map((r) => (
                    <pre key={r.id} className="mt-2 max-h-48 overflow-auto rounded-md border border-[hsl(var(--border))] bg-[hsl(0_0%_98%)] p-3 text-xs">
                      {r.stdout}{r.stderr ? `\n--- stderr ---\n${r.stderr}` : ""}
                    </pre>
                  ))}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(runs ?? []).map((r) => (
                      <Button key={r.id} variant="outline" size="sm" onClick={() => setOpenRun(openRun === r.id ? null : r.id)}>
                        logs #{r.id}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <h4 className="mb-2 text-xs font-semibold uppercase text-[hsl(var(--muted-foreground))]">
                    Schedule (cron)
                  </h4>
                  <div className="flex items-center gap-2">
                    <Input className="w-40" value={cron} onChange={(e) => setCron(e.target.value)} placeholder="* * * * *" />
                    <Button size="sm" variant="outline" onClick={() => schedMut.mutate()} disabled={schedMut.isPending}>
                      Add schedule
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(schedules ?? []).filter((s) => s.script_id === current.id).map((s) => (
                      <Badge key={s.id}>
                        {s.cron} · {s.enabled ? "on" : "off"}{" "}
                        <button onClick={() => schedDel.mutate(s.id)} aria-label="Delete schedule">×</button>
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="New script">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }}>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Name *</label>
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Language</label>
              <Select className="w-full" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                {LANGS.map((l) => <option key={l} value={l}>{l}</option>)}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Category</label>
              <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Description</label>
            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Tags (comma-sep)</label>
            <Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Code</label>
            <Textarea className="h-40" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={createMut.isPending}>Create</Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleteS}
        onClose={() => setDeleteS(null)}
        onConfirm={() => deleteS && deleteMut.mutate(deleteS.id)}
        title="Delete script"
        message={`Delete "${deleteS?.name}" and all its versions?`}
      />
    </div>
  );
}
