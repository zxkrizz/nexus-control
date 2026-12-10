import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { AssetsPage } from "../pages/AssetsPage";
import { mockFetch } from "./mocks";

const asset = (over: Partial<Record<string, unknown>> = {}) => ({
  id: 1,
  name: "prx-niwait-node1",
  hostname: "prx.lab",
  asset_type: "physical_server",
  description: "",
  manufacturer: "Lenovo",
  model: "SR630",
  operating_system: "Proxmox VE 8.2",
  cpu_info: null,
  cpu_cores: 16,
  ram_gb: 128,
  storage_gb: 7680,
  location: "Rack A1",
  environment: "production",
  status: "online",
  tags: [],
  parent_id: null,
  is_demo: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ip_addresses: [{ id: 1, address: "192.168.10.10", kind: "ipv4", is_primary: true }],
  ...over,
});

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AssetsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AssetsPage", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists assets and filters by search", async () => {
    const { calls } = mockFetch([
      {
        method: "GET",
        match: (u) => u.includes("/assets?") && u.includes("search="),
        body: { items: [asset()], total: 1, page: 1, page_size: 20, pages: 1 },
      },
      { match: () => true, body: { items: [asset()], total: 1, page: 1, page_size: 20, pages: 1 } },
    ]);
    renderPage();
    expect(await screen.findByText("prx-niwait-node1")).toBeInTheDocument();

    const search = screen.getByPlaceholderText(/Search name/);
    await userEvent.type(search, "prx");
    await vi.waitFor(() => {
      expect(calls.some((c) => c.url.includes("search=prx"))).toBe(true);
    });
  });

  it("creates an asset through the dialog", async () => {
    const { calls } = mockFetch([
      { match: (u) => u.includes("/assets") && !u.includes("export"), body: { items: [], total: 0, page: 1, page_size: 20, pages: 1 } },
      { method: "POST", match: (u) => u.endsWith("/assets"), body: asset({ id: 99, name: "new-vm" }), status: 201 },
    ]);
    renderPage();
    await screen.findByText("No assets found");

    await userEvent.click(screen.getByRole("button", { name: /New asset/i }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(within(dialog).getByPlaceholderText("web-01"), "new-vm");
    await userEvent.click(within(dialog).getByRole("button", { name: /Create asset/i }));

    await vi.waitFor(() => {
      const post = calls.find((c) => c.init?.method === "POST");
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post!.init?.body))).toMatchObject({ name: "new-vm" });
    });
  });

  it("asks for confirmation before deleting", async () => {
    mockFetch([
      { match: () => true, body: { items: [asset()], total: 1, page: 1, page_size: 20, pages: 1 } },
    ]);
    renderPage();
    await screen.findByText("prx-niwait-node1");
    await userEvent.click(screen.getByLabelText("Delete prx-niwait-node1"));
    expect(screen.getByRole("dialog", { name: /Delete asset/i })).toBeInTheDocument();
    expect(screen.getByText(/Delete "prx-niwait-node1"/)).toBeInTheDocument();
  });
});
