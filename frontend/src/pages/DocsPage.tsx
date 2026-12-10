import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { BookOpen, Plus, Search } from "lucide-react";
import { apiGet, apiPost } from "../lib/api";
import { renderMarkdown } from "../lib/markdown";
import type { DocRecord } from "../types";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { Dialog } from "../components/ui/dialog";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { DemoBadge, PageHeader } from "../components/ui/status";
import { timeAgo } from "../lib/utils";

export function DocsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ title: "", category: "Infrastructure", tags: "", content: "" });

  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (category) params.set("category", category);

  const { data: docs, isLoading } = useQuery({
    queryKey: ["docs", params.toString()],
    queryFn: () => apiGet<DocRecord[]>(`/docs?${params}`),
  });
  const { data: categories } = useQuery({
    queryKey: ["doc-categories"],
    queryFn: () => apiGet<string[]>("/docs/categories"),
  });

  const createMut = useMutation({
    mutationFn: () =>
      apiPost<DocRecord>("/docs", {
        title: form.title,
        category: form.category,
        tags: form.tags ? (form.tags ?? []).split(",").map((t) => t.trim()).filter(Boolean) : [],
        content: form.content,
      }),
    onSuccess: (doc) => {
      qc.invalidateQueries({ queryKey: ["docs"] });
      setCreateOpen(false);
      setForm({ title: "", category: "Infrastructure", tags: "", content: "" });
      window.location.hash = "";
    },
  });

  const grouped = useMemo(() => {
    const map = new Map<string, DocRecord[]>();
    for (const d of docs ?? []) {
      const list = map.get(d.category) ?? [];
      list.push(d);
      map.set(d.category, list);
    }
    return map;
  }, [docs]);

  return (
    <div className="p-6">
      <PageHeader
        title="Documentation Center"
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Documentation" }]}
        description="Runbooks, network docs and troubleshooting notes with history."
        actions={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus size={14} /> New document</Button>}
      />

      <Card className="mb-4">
        <CardContent className="flex gap-2 p-3">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-2.5 text-[hsl(var(--muted-foreground))]" />
            <Input className="w-64 pl-8" placeholder="Search titles and content…" value={search}
              onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {(categories ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : !docs?.length ? (
        <Card><CardContent><EmptyState icon={BookOpen} title="No documents" description="Create the first runbook." /></CardContent></Card>
      ) : (
        <div className="space-y-6">
          {[...grouped.entries()].map(([cat, list]) => (
            <div key={cat}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">{cat}</h2>
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((d) => (
                  <Link key={d.id} to={`/docs/${d.id}`}>
                    <Card className="h-full transition-colors hover:bg-[hsl(var(--accent))]/40">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium">{d.title}</span>
                          {d.is_demo && <DemoBadge />}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(d.tags ?? []).map((t) => <Badge key={t}>{t}</Badge>)}
                        </div>
                        <p className="mt-2 text-[11px] text-[hsl(var(--muted-foreground))]">
                          {d.revision_count} revision{d.revision_count === 1 ? "" : "s"} · updated {timeAgo(d.updated_at)}
                        </p>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="New document">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }}>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Title *</label>
            <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Category</label>
              <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
                list="doc-cats" />
              <datalist id="doc-cats">
                {(categories ?? ["Infrastructure", "Networking", "Virtualization", "Security", "Backup", "Troubleshooting", "Runbooks"]).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Tags (comma-sep)</label>
              <Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Content (Markdown)</label>
            <textarea
              className="h-48 w-full rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--surface))] p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary))]/40"
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder={"# Title\n\n```bash\n#!/bin/bash\n```"}
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={createMut.isPending}>Create</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
