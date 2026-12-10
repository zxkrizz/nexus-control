import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  GripVertical,
  MoreVertical,
  Plus,
} from "lucide-react";
import { apiGet } from "../lib/api";
import type { DashboardData } from "../types";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { Skeleton } from "../components/ui/skeleton";
import { StatusDot } from "../components/ui/status";
import { cn, timeAgo } from "../lib/utils";

const WIDGETS = [
  { id: "recent", title: "Recently visited" },
  { id: "health", title: "Infrastructure health" },
  { id: "welcome", title: "Welcome to Nexus" },
  { id: "usage", title: "Resource usage" },
  { id: "health-incidents", title: "Incidents" },
  { id: "services", title: "Service availability" },
] as const;

type WidgetId = (typeof WIDGETS)[number]["id"];

const STORAGE_KEY = "nexus-hidden-widgets";

function useHiddenWidgets() {
  const [hidden, setHidden] = useState<WidgetId[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    } catch {
      return [];
    }
  });
  const hide = (id: WidgetId) =>
    setHidden((h) => {
      const next = [...h, id];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  const show = (id: WidgetId) =>
    setHidden((h) => {
      const next = h.filter((x) => x !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  const reset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setHidden([]);
  };
  return { hidden, hide, show, reset };
}

function Widget({
  id,
  title,
  hidden,
  onHide,
  footer,
  className,
  children,
}: {
  id: WidgetId;
  title: string;
  hidden: boolean;
  onHide: (id: WidgetId) => void;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  if (hidden) return null;
  return (
    <section className={cn("flex flex-col rounded-sm border border-[hsl(var(--border))] bg-card shadow-sm", className)}>
      <header className="flex items-center gap-2 border-b border-[hsl(var(--border))] px-4 py-3">
        <GripVertical size={14} className="text-[hsl(var(--muted-foreground))]" />
        <h2 className="text-sm font-bold">{title}</h2>
        <span className="text-[11px] font-medium text-[hsl(var(--primary))]">Info</span>
        <div className="relative ml-auto">
          <button
            aria-label={`${title} menu`}
            className="rounded p-1 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
            onClick={() => setMenu((m) => !m)}
          >
            <MoreVertical size={14} />
          </button>
          {menu && (
            <div className="absolute right-0 top-6 z-10 w-40 rounded-sm border border-[hsl(var(--border))] bg-card py-1 shadow-lg">
              <button
                className="block w-full px-3 py-1.5 text-left text-xs hover:bg-[hsl(var(--muted))]"
                onClick={() => {
                  setMenu(false);
                  onHide(id);
                }}
              >
                Hide widget
              </button>
            </div>
          )}
        </div>
      </header>
      <div className="flex-1 p-4">{children}</div>
      {footer && (
        <footer className="border-t border-[hsl(var(--border))] px-4 py-2 text-center text-xs">
          {footer}
        </footer>
      )}
    </section>
  );
}

const TYPE_ICON_COLOR: Record<string, string> = {
  physical_server: "#b3540e",
  virtual_machine: "#6b00b3",
  container: "#a5270e",
  workstation: "#0073bb",
  network_device: "#1d8102",
  storage: "#007a99",
  cloud: "#b36b00",
};

const chartTooltip = {
  contentStyle: {
    background: "#fff",
    border: "1px solid hsl(180 5% 85%)",
    borderRadius: 4,
    fontSize: 12,
  },
};

export function DashboardPage() {
  const { hidden, hide, show, reset } = useHiddenWidgets();
  const [addOpen, setAddOpen] = useState(false);

  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiGet<DashboardData>("/dashboard"),
  });

  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onmessage = () => qc.invalidateQueries({ queryKey: ["dashboard"] });
    return () => es.close();
  }, [qc]);

  if (isLoading || !data) {
    return (
      <div className="p-6">
        <Skeleton className="mb-6 h-8 w-64" />
        <div className="grid grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      </div>
    );
  }

  const cpuData = data.cpu_history.map((p) => ({
    time: new Date(p.timestamp).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
    cpu: p.value,
    mem: data.memory_history.find((m) => m.timestamp === p.timestamp)?.value ?? null,
  }));

  const healthTotal = Object.values(data.health).reduce((a, b) => a + b, 0) || 1;
  const healthScore = Math.round((100 * data.health.healthy) / healthTotal);

  return (
    <div className="p-6">
      <div className="mb-5 flex items-start justify-between">
        <h1 className="text-2xl font-light">
          Console Home{" "}
          <Link to="/docs" className="align-middle text-xs font-medium text-[hsl(var(--primary))]">
            Info
          </Link>
        </h1>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={reset}>
            Reset to default layout
          </Button>
          <Button
            size="sm"
            className="bg-[#ff9900] font-semibold text-[#232f3e] hover:bg-[#ec8a00]"
            onClick={() => setAddOpen(true)}
          >
            <Plus size={14} /> Add widgets
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Widget
          id="recent"
          title="Recently visited"
          hidden={hidden.includes("recent")}
          onHide={hide}
          className="lg:col-span-2"
          footer={
            <Link to="/assets" className="text-[hsl(var(--primary))] hover:underline">
              View all services
            </Link>
          }
        >
          <div className="grid grid-cols-2 gap-x-8">
            {data.recent_assets.map((a) => (
              <Link
                key={a.id}
                to={`/assets/${a.id}`}
                className="flex items-center gap-3 border-b border-[hsl(var(--border))]/60 py-2 text-[13px] text-[hsl(var(--primary))] hover:underline"
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-sm text-[10px] font-bold text-white"
                  style={{ background: TYPE_ICON_COLOR[a.asset_type] ?? "#545b64" }}
                >
                  {a.name.slice(0, 2).toUpperCase()}
                </span>
                {a.name}
              </Link>
            ))}
          </div>
        </Widget>

        <Widget
          id="health"
          title="Infrastructure health"
          hidden={hidden.includes("health")}
          onHide={hide}
          footer={
            <Link to="/assets" className="text-[hsl(var(--primary))] hover:underline">
              Go to Inventory
            </Link>
          }
        >
          <p className="text-xs text-[hsl(var(--muted-foreground))]">
            Region: eu-central-1 (local)
          </p>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-xs text-[hsl(var(--muted-foreground))]">Health score</span>
            <Link to="/assets" className="text-xs text-[hsl(var(--primary))] hover:underline">
              Details
            </Link>
          </div>
          <p className="text-4xl font-bold text-[#a67c00]">{healthScore}%</p>
          <div className="mt-3 space-y-2 text-[13px]">
            <div className="flex justify-between border-b border-[hsl(var(--border))]/60 py-1">
              <span className="text-[hsl(var(--primary))]">Degraded assets</span>
              <span className="font-semibold">{data.health.degraded}</span>
            </div>
            <div className="flex justify-between border-b border-[hsl(var(--border))]/60 py-1">
              <span className="text-[hsl(var(--primary))]">Critical assets</span>
              <span className="font-semibold">{data.health.critical}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[hsl(var(--primary))]">In maintenance</span>
              <span className="font-semibold">{data.health.maintenance}</span>
            </div>
          </div>
        </Widget>

        <Widget
          id="welcome"
          title="Welcome to Nexus"
          hidden={hidden.includes("welcome")}
          onHide={hide}
          className="lg:col-span-2"
          footer={
            <Link to="/docs" className="text-[hsl(var(--primary))] hover:underline">
              Open documentation
            </Link>
          }
        >
          <div className="space-y-4">
            {[
              ["🚀", "Getting started", "Runbooks, VLAN strategy and backup policy for your lab."],
              ["📄", "Runbooks", "Step-by-step procedures for common operations."],
              ["💡", "What's new", "Simulated metrics are labelled; real agents plug into MetricsProvider."],
            ].map(([icon, title, desc]) => (
              <div key={title} className="flex gap-3">
                <span className="text-2xl">{icon}</span>
                <div>
                  <Link to="/docs" className="text-[13px] text-[hsl(var(--primary))] hover:underline">
                    {title}
                  </Link>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </Widget>

        <Widget
          id="health-incidents"
          title="Incidents"
          hidden={hidden.includes("health-incidents")}
          onHide={hide}
        >
          <div className="space-y-4">
            <div>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">Open issues</p>
              <p className="text-2xl font-light text-[hsl(var(--primary))]">{data.open_incidents}</p>
              <p className="text-right text-[11px] text-[hsl(var(--muted-foreground))]">Past 7 days</p>
            </div>
            <div>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">Scheduled changes</p>
              <p className="text-2xl font-light text-[hsl(var(--primary))]">
                {data.upcoming_maintenance.length}
              </p>
              <p className="text-right text-[11px] text-[hsl(var(--muted-foreground))]">
                Upcoming and past 7 days
              </p>
            </div>
            <div>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">Recent incidents</p>
              <p className="text-2xl font-light text-[hsl(var(--primary))]">
                {data.recent_incidents.length}
              </p>
              <p className="text-right text-[11px] text-[hsl(var(--muted-foreground))]">Past 7 days</p>
            </div>
          </div>
        </Widget>

        <Widget
          id="usage"
          title="Resource usage"
          hidden={hidden.includes("usage")}
          onHide={hide}
          className="lg:col-span-2"
          footer={
            <Link to="/resources" className="text-[hsl(var(--primary))] hover:underline">
              Go to Resources
            </Link>
          }
        >
          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">Current CPU load</p>
              <p className="text-2xl font-light text-[hsl(var(--primary))]">
                {data.resources.cpu_pct != null ? `${data.resources.cpu_pct}%` : "—"}
              </p>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">fleet average (simulated)</p>
              <p className="mt-3 text-xs text-[hsl(var(--muted-foreground))]">Memory load</p>
              <p className="text-2xl font-light text-[hsl(var(--primary))]">
                {data.resources.memory_pct != null ? `${data.resources.memory_pct}%` : "—"}
              </p>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">fleet average (simulated)</p>
            </div>
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={cpuData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(180 5% 88%)" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#545b64" }} interval="preserveStartEnd" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#545b64" }} unit="%" width={36} />
                <Tooltip {...chartTooltip} />
                <Area type="monotone" dataKey="cpu" stroke="#0073bb" fill="#0073bb" fillOpacity={0.15} name="CPU %" strokeWidth={1.5} />
                <Area type="monotone" dataKey="mem" stroke="#1d8102" fill="#1d8102" fillOpacity={0.12} name="Mem %" strokeWidth={1.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Widget>

        <Widget
          id="services"
          title="Service availability"
          hidden={hidden.includes("services")}
          onHide={hide}
          footer={
            <Link to="/services" className="text-[hsl(var(--primary))] hover:underline">
              Go to Services
            </Link>
          }
        >
          <div className="space-y-2">
            {data.service_states.map((s) => (
              <div key={s.id} className="flex items-center justify-between border-b border-[hsl(var(--border))]/60 py-1.5 text-[13px]">
                <span className="flex items-center gap-2">
                  <StatusDot status={s.status} />
                  {s.name}
                </span>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">
                  {s.uptime_pct != null ? `${s.uptime_pct}%` : "—"}
                </span>
              </div>
            ))}
          </div>
        </Widget>
      </div>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} title="Add widgets">
        <div className="space-y-2">
          {WIDGETS.filter((w) => hidden.includes(w.id)).length === 0 && (
            <p className="text-sm text-[hsl(var(--muted-foreground))]">All widgets are visible.</p>
          )}
          {WIDGETS.filter((w) => hidden.includes(w.id)).map((w) => (
            <button
              key={w.id}
              className="block w-full rounded-sm border border-[hsl(var(--border))] px-3 py-2 text-left text-sm hover:bg-[hsl(var(--muted))]"
              onClick={() => show(w.id)}
            >
              Show “{w.title}”
            </button>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
