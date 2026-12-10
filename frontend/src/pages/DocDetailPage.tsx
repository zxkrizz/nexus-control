import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Eye, Pencil, RotateCcw } from "lucide-react";
import { apiGet, apiPost, apiPut } from "../lib/api";
import { renderMarkdown } from "../lib/markdown";
import type { DocDetail } from "../types";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { ConfirmDialog } from "../components/ui/dialog";
import { Skeleton } from "../components/ui/skeleton";
import { DemoBadge } from "../components/ui/status";
import { formatDate } from "../lib/utils";

export function DocDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const { data: doc, isLoading } = useQuery({
    queryKey: ["doc", id],
    queryFn: () => apiGet<DocDetail>(`/docs/${id}`),
    enabled: !!id,
  });

  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [restoreRev, setRestoreRev] = useState<number | null>(null);

  useEffect(() => {
    if (doc) {
      setTitle(doc.title);
      setContent(doc.content);
    }
  }, [doc]);

  const saveMut = useMutation({
    mutationFn: () => apiPut(`/docs/${id}`, { title, content }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doc", id] });
      setEditing(false);
    },
  });

  const restoreMut = useMutation({
    mutationFn: (rev: number) => apiPost(`/docs/${id}/revisions/${rev}/restore`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doc", id] });
      setRestoreRev(null);
    },
  });

  if (isLoading) return <div className="p-6"><Skeleton className="h-64" /></div>;
  if (!doc) return <div className="p-6 text-sm">Document not found.</div>;

  const html = renderMarkdown(content);

  return (
    <div className="p-6">
      <Link to="/docs" className="mb-3 inline-flex items-center gap-1 text-xs text-[hsl(var(--muted-foreground))] hover:text-foreground">
        <ArrowLeft size={12} /> All documents
      </Link>

      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <nav className="mb-1 flex items-center gap-1 text-xs text-[hsl(var(--muted-foreground))]">
            <a href="/" className="text-[hsl(var(--primary))] hover:underline">Console Home</a>
            <span>/</span>
            <a href="/docs" className="text-[hsl(var(--primary))] hover:underline">Documentation</a>
            <span>/</span>
            <span>{doc.title}</span>
          </nav>
          <h1 className="flex items-center gap-2 text-xl font-bold">
            {editing ? (
              <Input className="w-96" value={title} onChange={(e) => setTitle(e.target.value)} />
            ) : (
              doc.title
            )}
            {doc.is_demo && <DemoBadge />}
          </h1>
          <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
            {doc.category} · updated {formatDate(doc.updated_at)} · {doc.revisions.length} revisions
          </p>
        </div>
        <div className="flex gap-2">
          {editing ? (
            <>
              <Button variant="outline" size="sm" onClick={() => { setEditing(false); setTitle(doc.title); setContent(doc.content); }}>
                Cancel
              </Button>
              <Button size="sm" disabled={saveMut.isPending} onClick={() => saveMut.mutate()}>Save</Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => exportDoc(doc.id, "html")}>HTML</Button>
              <Button variant="outline" size="sm" onClick={() => exportDoc(doc.id, "pdf")}>PDF</Button>
              <Button size="sm" onClick={() => setEditing(true)}><Pencil size={14} /> Edit</Button>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye size={14} /> {editing ? "Preview" : "Document"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {editing ? (
                <div className="grid gap-3">
                  <textarea
                    className="h-72 w-full rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--surface))] p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary))]/40"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                  />
                  <div
                    className="prose-docs max-h-96 overflow-y-auto rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-4"
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                </div>
              ) : (
                <div className="prose-docs" dangerouslySetInnerHTML={{ __html: html }} />
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>History</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {doc.revisions.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-md bg-[hsl(var(--surface))] px-3 py-2">
                <div>
                  <p className="text-xs font-medium">v{r.version}</p>
                  <p className="text-[10px] text-[hsl(var(--muted-foreground))]">{formatDate(r.created_at)}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setRestoreRev(r.version)}>
                  <RotateCcw size={12} /> Restore
                </Button>
              </div>
            ))}
            {doc.revisions.length === 0 && (
              <p className="py-4 text-center text-xs text-[hsl(var(--muted-foreground))]">No revisions.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={restoreRev !== null}
        onClose={() => setRestoreRev(null)}
        onConfirm={() => restoreRev !== null && restoreMut.mutate(restoreRev)}
        title="Restore revision"
        message={`Restore content of revision v${restoreRev}? A new revision will be created.`}
        confirmLabel="Restore"
      />
    </div>
  );
}

async function exportDoc(id: number, format: "html" | "pdf") {
  const res = await fetch(`/api/docs/${id}/export?format=${format}`, { credentials: "include" });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `doc-${id}.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}
