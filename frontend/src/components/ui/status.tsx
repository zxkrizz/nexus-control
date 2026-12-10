import { cn } from "../../lib/utils";

export const statusTone: Record<string, "success" | "warning" | "destructive" | "neutral" | "info"> = {
  online: "success",
  up: "success",
  running: "success",
  resolved: "success",
  completed: "success",
  degraded: "warning",
  investigating: "warning",
  monitoring: "info",
  scheduled: "info",
  in_progress: "warning",
  maintenance: "warning",
  offline: "destructive",
  down: "destructive",
  critical: "destructive",
  high: "destructive",
  medium: "warning",
  low: "neutral",
  open: "destructive",
  retired: "neutral",
  disabled: "neutral",
  unknown: "neutral",
  cancelled: "neutral",
};

export function StatusDot({ status, className }: { status: string; className?: string }) {
  const color =
    status === "online" || status === "up" || status === "running"
      ? "bg-[hsl(var(--success))]"
      : status === "degraded" || status === "investigating" || status === "in_progress"
        ? "bg-[hsl(var(--warning))]"
        : status === "offline" || status === "down" || status === "open"
          ? "bg-[hsl(var(--destructive))]"
          : "bg-[#858b8c]";
  return <span className={cn("inline-block h-2 w-2 rounded-full", color, className)} />;
}

export function PageHeader({
  title,
  description,
  actions,
  crumbs,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  crumbs?: { label: string; to?: string }[];
}) {
  return (
    <div className="mb-6">
      {crumbs && (
        <nav className="mb-1 flex items-center gap-1 text-xs text-[hsl(var(--muted-foreground))]">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <span>/</span>}
              {c.to ? (
                <a href={c.to} className="text-[hsl(var(--primary))] hover:underline">
                  {c.label}
                </a>
              ) : (
                <span>{c.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          {description && (
            <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">{description}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function DemoBadge() {
  return (
    <span className="rounded bg-[hsl(var(--warning))]/15 px-1.5 py-0.5 text-[10px] font-medium text-[hsl(var(--warning-text))]">
      DEMO
    </span>
  );
}
