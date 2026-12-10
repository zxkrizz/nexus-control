import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Activity,
  Bell,
  BookOpen,
  Boxes,
  CalendarClock,
  Cpu,
  FileCode2,
  LayoutDashboard,
  Menu,
  Network,
  Radar,
  ScrollText,
  Server,
  Siren,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  adminOnly?: boolean;
};
type NavGroup = { label: string; items: NavItem[] };

const groups: NavGroup[] = [
  {
    label: "grp.monitoring",
    items: [
      { to: "/", label: "nav.dashboard", icon: LayoutDashboard, end: true },
      { to: "/services", label: "nav.services", icon: Activity },
      { to: "/resources", label: "nav.resources", icon: Cpu },
      { to: "/incidents", label: "nav.incidents", icon: Siren },
      { to: "/alerts", label: "nav.alerts", icon: Bell },
    ],
  },
  {
    label: "grp.inventory",
    items: [
      { to: "/assets", label: "nav.inventory", icon: Server },
      { to: "/topology", label: "nav.topology", icon: Network },
      { to: "/containers", label: "nav.containers", icon: Boxes },
      { to: "/discovery", label: "nav.discovery", icon: Radar },
    ],
  },
  {
    label: "grp.operations",
    items: [
      { to: "/docs", label: "nav.documentation", icon: BookOpen },
      { to: "/automation", label: "nav.automation", icon: FileCode2 },
      { to: "/maintenance", label: "nav.maintenance", icon: CalendarClock },
      { to: "/audit", label: "nav.audit", icon: ScrollText, adminOnly: true },
    ],
  },
];

export function Sidebar({ collapsed, onToggle, role, mobileOpen, onClose }: { collapsed: boolean; onToggle: () => void; role: string; mobileOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  if (collapsed) {
    return (
      <aside className="flex w-10 shrink-0 flex-col items-center border-r border-[hsl(var(--border))] bg-card py-2">
        <button onClick={onToggle} className="rounded p-1.5 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]" aria-label="Expand navigation">
          <Menu size={16} />
        </button>
      </aside>
    );
  }
  return (
    <aside className={cn(
      "h-full w-60 shrink-0 flex-col overflow-y-auto border-r border-[hsl(var(--border))] bg-card",
      mobileOpen ? "fixed inset-y-0 left-0 z-40 flex shadow-2xl" : "hidden md:flex",
    )}>
      <nav aria-label="Primary" className="flex-1 py-2 md:pt-2">
        <button className="mb-1 ml-auto mr-2 rounded p-1 md:hidden" aria-label="Close navigation" onClick={onClose}>
          <Menu size={16} />
        </button>
        {groups.map((g) => (
          <div key={t(g.label)} className="mb-2">
            <p className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
              {t(g.label)}
            </p>
            {g.items
              .filter((it) => !it.adminOnly || role === "admin")
              .map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-2.5 border-l-2 px-4 py-1.5 text-[13px] transition-colors",
                    isActive
                      ? "border-[hsl(var(--primary))] bg-[hsl(var(--accent))] font-medium text-[hsl(var(--primary))]"
                      : "border-transparent text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]",
                  )
                }
              >
                <Icon size={15} />
                {t(label)}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="border-t border-[hsl(var(--border))] px-4 py-3 text-[11px] text-[hsl(var(--muted-foreground))]">
        v1.0.0 · local-first
      </div>
    </aside>
  );
}
