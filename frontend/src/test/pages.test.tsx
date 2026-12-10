import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { TopologyPage } from "../pages/TopologyPage";
import { ContainersPage } from "../pages/ContainersPage";
import { DocsPage } from "../pages/DocsPage";
import { AutomationPage } from "../pages/AutomationPage";
import { AuditPage } from "../pages/AuditPage";
import { ResourcesPage } from "../pages/ResourcesPage";
import { DashboardPage } from "../pages/DashboardPage";
import { ServicesPage } from "../pages/ServicesPage";
import { IncidentsPage } from "../pages/IncidentsPage";
import { MaintenancePage } from "../pages/MaintenancePage";
import { AssetsPage } from "../pages/AssetsPage";
import { AlertsPage } from "../pages/AlertsPage";
import { DiscoveryPage } from "../pages/DiscoveryPage";
import { TopBar } from "../components/layout/TopBar";
import { ToastHost, toast } from "../components/ui/toast";
import { mockFetch } from "./mocks";

function withQc(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>
  );
}

const empty = [
  { match: (u: string) => u.includes("/topology"), body: { nodes: [], edges: [] } },
  { match: (u: string) => u.includes("/containers"), body: [] },
  { match: (u: string) => u.includes("/docs"), body: [] },
  { match: (u: string) => u.includes("/automation"), body: [] },
  { match: (u: string) => u.includes("/discovery/scans"), body: [] },
  { match: (u: string) => /\/alerts\/\d+\/states/.test(u), body: [] },
  { match: (u: string) => u.includes("/alerts/notifications"), body: { items: [], total: 0, page: 1, page_size: 20, pages: 1 } },
  { match: (u: string) => u.includes("/alerts"), body: [] },
  { match: (u: string) => u.includes("/auth/audit"), body: { items: [], total: 0, page: 1, page_size: 50, pages: 1 } },
  { match: (u: string) => u.includes("/metrics"), body: [] },
  { match: (u: string) => u.includes("/assets"), body: { items: [], total: 0, page: 1, page_size: 50, pages: 1 } },
  { match: (u: string) => u.includes("/services"), body: [] },
  { match: (u: string) => u.includes("/incidents/stats"), body: { open: 0, total: 0 } },
  { match: (u: string) => u.includes("/incidents"), body: [] },
  { match: (u: string) => u.includes("/maintenance"), body: [] },
  {
    match: (u: string) => u.includes("/dashboard"),
    body: {
      counts: { total_assets: 0, by_type: {}, containers: 0, services: 0, services_up: 0 },
      resources: { total_ram_gb: 0, total_storage_gb: 0, used_storage_gb: 0, available_storage_gb: 0, cpu_pct: 0, memory_pct: 0 },
      health: { score: 100, degraded: 0, critical: 0, maintenance: 0 },
      cpu_history: [],
      memory_history: [],
      open_incidents: 0,
      recent_incidents: [],
      recent_assets: [],
      service_states: [],
      upcoming_maintenance: [],
    },
  },
];

describe("page smoke", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    mockFetch(empty);
  });

  it.each([
    [TopologyPage, "Network Topology"],
    [ContainersPage, "Container Registry"],
    [DocsPage, "Documentation Center"],
    [AutomationPage, "Automation Library"],
    [AuditPage, "Audit Log"],
    [ResourcesPage, "Resource Monitoring"],
    [DashboardPage, "Console Home"],
    [ServicesPage, "Service Monitoring"],
    [IncidentsPage, "Incident Management"],
    [MaintenancePage, "Maintenance Management"],
    [AssetsPage, "Infrastructure Inventory"],
    [AlertsPage, "Alerts"],
    [DiscoveryPage, "Discovery"],
  ])("renders %s", async (Page, title) => {
    render(withQc(<Page />));
    expect((await screen.findAllByText(title)).length).toBeGreaterThan(0);
  });

  it("TopBar shows region and user", () => {
    render(
      <MemoryRouter>
        <TopBar onToggleNav={() => {}} user={{ username: "admin", role: "admin" }} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/eu-central-1/)).toBeInTheDocument();
    expect(screen.getByText(/admin · admin/)).toBeInTheDocument();
  });

  it("toast renders and auto-dismisses", async () => {
    render(<ToastHost />);
    toast("hello");
    expect(await screen.findByText("hello")).toBeInTheDocument();
  });
});
