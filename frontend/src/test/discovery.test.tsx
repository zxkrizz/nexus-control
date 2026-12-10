import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { DiscoveryPage } from "../pages/DiscoveryPage";
import { AutomationPage } from "../pages/AutomationPage";
import { mockFetch } from "./mocks";

function withQc(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("discovery wizard", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("runs a scan and lists candidates", async () => {
    mockFetch([
      { method: "POST", match: (u) => u.includes("/discovery/scans"), body: { id: 9, target: "10.0.0.0/30", status: "done", found: 1, started_at: new Date().toISOString(), finished_at: null } },
      { match: (u) => /\/discovery\/scans\/9$/.test(u), body: { scan: { id: 9, target: "10.0.0.0/30", status: "done", found: 1, started_at: new Date().toISOString(), finished_at: null }, candidates: [{ id: 1, scan_id: 9, ip: "10.0.0.1", hostname: "proxmox-01", mac: null, source: "icmp", asset_id: null, imported: false }] } },
      { match: (u) => u.includes("/discovery/scans"), body: [] },
    ]);
    render(withQc(<DiscoveryPage />));
    await userEvent.click(screen.getByRole("button", { name: /Start scan/i }));
    expect(await screen.findByText("proxmox-01")).toBeInTheDocument();
    expect(screen.getByText("10.0.0.1")).toBeInTheDocument();
  });
});

describe("automation runs", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("shows run history with logs", async () => {
    mockFetch([
      { match: (u) => u.includes("/automation/schedules"), body: [] },
      { match: (u) => /\/automation\/\d+\/runs/.test(u), body: [{ id: 3, script_id: 1, version_id: null, mode: "run", status: "success", exit_code: 0, duration_ms: 12, stdout: "hi from script", stderr: "", triggered_by: "ui", started_at: new Date().toISOString(), finished_at: null }] },
      { match: (u) => /\/automation\/\d+$/.test(u), body: { id: 1, name: "echo-hi", language: "python", category: "Test", version: 1, is_demo: false, tags: [], description: "", updated_at: new Date().toISOString(), code: "print(1)", versions: [] } },
      { match: (u) => u.includes("/automation"), body: [{ id: 1, name: "echo-hi", language: "python", category: "Test", version: 1, is_demo: false, tags: [], description: "", updated_at: new Date().toISOString(), code: "print(1)", versions: [] }] },
    ]);
    render(withQc(<AutomationPage />));
    await userEvent.click(await screen.findByText("echo-hi"));
    expect(await screen.findByText("Run history")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /logs #3/i }));
    expect(screen.getByText(/hi from script/)).toBeInTheDocument();
  });
});
