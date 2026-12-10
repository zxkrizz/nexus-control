import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, Box, Server, FileText, Wrench, AlertTriangle, CalendarClock, Network, Gauge, Container, BookOpen, Terminal, LayoutDashboard } from "lucide-react";
import { apiGet } from "../lib/api";
import type { Asset, DocRecord, Incident, ScriptRecord } from "../types";
import { cn } from "../lib/utils";

type AssetPage = { items: Asset[]; total: number; page: number; page_size: number };
type DocPage = DocRecord[];

const PAGES = [
  { label: "Console Home", path: "/", icon: LayoutDashboard },
  { label: "Inventory", path: "/assets", icon: Box },
  { label: "Network Topology", path: "/topology", icon: Network },
  { label: "Service Monitoring", path: "/services", icon: Server },
  { label: "Resource Monitoring", path: "/resources", icon: Gauge },
  { label: "Container Registry", path: "/containers", icon: Container },
  { label: "Documentation", path: "/docs", icon: BookOpen },
  { label: "Automation", path: "/automation", icon: Terminal },
  { label: "Incidents", path: "/incidents", icon: AlertTriangle },
  { label: "Maintenance", path: "/maintenance", icon: CalendarClock },
];

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const assetsQ = useQuery({
    queryKey: ["palette"],
    queryFn: () => apiGet<AssetPage>("/assets?page_size=50"),
    enabled: open,
  });
  const docsQ = useQuery({
    queryKey: ["palette-docs"],
    queryFn: () => apiGet<DocPage>("/docs"),
    enabled: open,
  });
  const scriptsQ = useQuery({
    queryKey: ["palette-scripts"],
    queryFn: () => apiGet<ScriptRecord[]>("/automation"),
    enabled: open,
  });
  const incidentsQ = useQuery({
    queryKey: ["palette-incidents"],
    queryFn: () => apiGet<Incident[]>("/incidents"),
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      setQ("");
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const pages = useMemo(
    () => PAGES.filter((p) => p.label.toLowerCase().includes(q.toLowerCase())),
    [q],
  );
  const assets = useMemo(() => {
    const all = assetsQ.data?.items ?? [];
    const needle = q.trim().toLowerCase();
    const filtered = needle
      ? all.filter(
          (a) =>
            (a.name ?? "").toLowerCase().includes(needle) ||
            (a.hostname ?? "").toLowerCase().includes(needle) ||
            (a.tags ?? []).some((t) => t.toLowerCase().includes(needle)),
        )
      : all;
    return filtered.slice(0, 6);
  }, [assetsQ.data, q]);

  const needle = q.trim().toLowerCase();
  const docs = useMemo(
    () => (docsQ.data ?? []).filter((d) => (d.title ?? "").toLowerCase().includes(needle)).slice(0, 4),
    [docsQ.data, needle],
  );
  const scripts = useMemo(
    () => (scriptsQ.data ?? []).filter((s) => (s.name ?? "").toLowerCase().includes(needle)).slice(0, 4),
    [scriptsQ.data, needle],
  );
  const incidents = useMemo(
    () => (incidentsQ.data ?? []).filter((i) => (i.title ?? "").toLowerCase().includes(needle)).slice(0, 4),
    [incidentsQ.data, needle],
  );

  if (!open) return null;

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center bg-black/40 pt-20"
      onClick={onClose}
      role="dialog"
      aria-label="Command palette"
    >
      <div
        className="h-fit w-full max-w-xl overflow-hidden rounded-lg border border-[hsl(var(--border))] bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[hsl(var(--border))] px-3">
          <Search size={14} className="text-[hsl(var(--muted-foreground))]" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "Enter") {
                if (pages[0]) go(pages[0].path);
                else if (assets[0]) go(`/assets/${assets[0].id}`);
                else if (docs[0]) go(`/docs/${docs[0].id}`);
                else if (scripts[0]) go(`/automation`);
                else if (incidents[0]) go(`/incidents/${incidents[0].id}`);
              }
            }}
            placeholder="Search pages and assets…"
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-[hsl(var(--muted-foreground))]"
          />
          <kbd className="rounded border border-[hsl(var(--border))] px-1 text-[10px] text-[hsl(var(--muted-foreground))]">
            Esc
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {pages.length > 0 && (
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
              Pages
            </p>
          )}
          {pages.map((p) => (
            <button
              key={p.path}
              onClick={() => go(p.path)}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[hsl(var(--accent))]"
            >
              <p.icon size={14} className="text-[hsl(var(--muted-foreground))]" />
              {p.label}
            </button>
          ))}
          {assets.length > 0 && (
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
              Assets
            </p>
          )}
          {assets.map((a) => (
            <button
              key={a.id}
              onClick={() => go(`/assets/${a.id}`)}
              className={cn(
                "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[hsl(var(--accent))]",
              )}
            >
              <Server size={14} className="text-[hsl(var(--muted-foreground))]" />
              <span className="truncate">{a.name}</span>
              <span className="ml-auto truncate text-xs text-[hsl(var(--muted-foreground))]">
                {(a.ip_addresses ?? [])[0]?.address ?? a.hostname}
              </span>
            </button>
          ))}
          {docs.length > 0 && (
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
              Documentation
            </p>
          )}
          {docs.map((d) => (
            <button
              key={`d${d.id}`}
              onClick={() => go(`/docs/${d.id}`)}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[hsl(var(--accent))]"
            >
              <BookOpen size={14} className="text-[hsl(var(--muted-foreground))]" />
              <span className="truncate">{d.title}</span>
            </button>
          ))}
          {scripts.length > 0 && (
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
              Scripts
            </p>
          )}
          {scripts.map((s) => (
            <button
              key={`s${s.id}`}
              onClick={() => go("/automation")}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[hsl(var(--accent))]"
            >
              <Terminal size={14} className="text-[hsl(var(--muted-foreground))]" />
              <span className="truncate">{s.name}</span>
            </button>
          ))}
          {incidents.length > 0 && (
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
              Incidents
            </p>
          )}
          {incidents.map((i) => (
            <button
              key={`i${i.id}`}
              onClick={() => go(`/incidents/${i.id}`)}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[hsl(var(--accent))]"
            >
              <AlertTriangle size={14} className="text-[hsl(var(--muted-foreground))]" />
              <span className="truncate">{i.title}</span>
            </button>
          ))}
          {q && !pages.length && !assets.length && !docs.length && !scripts.length && !incidents.length && (
            <p className="px-2 py-3 text-center text-xs text-[hsl(var(--muted-foreground))]">
              No matches for “{q}”
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
