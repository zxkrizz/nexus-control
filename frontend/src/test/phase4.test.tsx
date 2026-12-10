import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, beforeEach, vi } from "vitest";
import App from "../App";
import { AssetsPage } from "../pages/AssetsPage";
import { CommandPalette } from "../components/CommandPalette";
import { mockFetch } from "./mocks";
import i18n from "../lib/i18n";

function withQc(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>
  );
}

const assetsBody = {
  items: [
    { id: 1, name: "a1", hostname: "h1", asset_type: "physical_server", environment: "lab", status: "online", tags: [], ip_addresses: [], ram_gb: 1, updated_at: new Date().toISOString(), is_demo: false },
    { id: 2, name: "a2", hostname: "h2", asset_type: "physical_server", environment: "lab", status: "online", tags: [], ip_addresses: [], ram_gb: 2, updated_at: new Date().toISOString(), is_demo: false },
  ],
  total: 2,
  page: 1,
  page_size: 20,
  pages: 1,
};

describe("phase 4", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    i18n.changeLanguage("en");
  });

  it("switches language without reload", async () => {
    mockFetch([
      { match: (u) => u.includes("/auth/me"), body: { id: 1, username: "admin", role: "admin" } },
      {
        match: (u) => u.includes("/dashboard"),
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
    ]);
    render(withQc(<App />));
    await screen.findByText("Console Home");
    expect(screen.getAllByText("Dashboard").length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: "EN" }));
    await vi.waitFor(() => expect(screen.getAllByText("Pulpit").length).toBeGreaterThan(0));
    expect(screen.getAllByText("Inwentarz").length).toBeGreaterThan(0);
  });

  it("bulk deletes selected assets through one dialog", async () => {
    const { calls } = mockFetch([
      { match: (u) => u.includes("/assets"), body: assetsBody },
      { method: "DELETE", match: (u) => u.includes("/assets/"), body: {}, status: 204 },
    ]);
    render(withQc(<AssetsPage />));
    await screen.findByText("a1");
    await userEvent.click(screen.getByLabelText("Select a1"));
    await userEvent.click(screen.getByLabelText("Select a2"));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Delete selected/i }));
    expect(screen.getByText("Delete 2 assets?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Delete$/i }));
    await vi.waitFor(() => expect(calls.filter((c) => c.url.includes("/assets/")).length).toBe(2));
  });

  it("palette searches documentation", async () => {
    mockFetch([
      { match: (u) => u.includes("/docs"), body: [{ id: 5, title: "Proxmox backup runbook", category: "Ops", tags: [], updated_at: new Date().toISOString() }] },
      { match: (u) => u.includes("/automation"), body: [] },
      { match: (u) => u.includes("/incidents"), body: [] },
      { match: (u) => u.includes("/assets"), body: { items: [], total: 0, page: 1, page_size: 50, pages: 1 } },
    ]);
    render(withQc(<CommandPalette open onClose={() => {}} />));
    const input = screen.getByPlaceholderText(/Search pages and assets/);
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, "proxmox");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(await screen.findByText("Proxmox backup runbook")).toBeInTheDocument();
  });
});
