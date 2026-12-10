import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { CommandPalette } from "../components/CommandPalette";
import { applyTheme } from "../lib/theme";
import { mockFetch } from "./mocks";

describe("theme", () => {
  it("applies and removes the dark class", () => {
    applyTheme("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    applyTheme("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});

describe("CommandPalette", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("navigates to a page and searches assets", async () => {
    mockFetch([
      { match: (u) => u.includes("/assets?page_size=50"), body: { items: [{ id: 7, name: "web-01", hostname: "h", asset_type: "virtual_machine", environment: "lab", status: "online", tags: [], ip_addresses: [{ id: 1, address: "10.0.0.7", kind: "ipv4", is_primary: true }] }], total: 1, page: 1, page_size: 50 } },
    ]);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/"]}>
          <CommandPalette open onClose={() => {}} />
          <Routes>
            <Route path="/incidents" element={<p>INCIDENTS PAGE</p>} />
            <Route path="/assets/:id" element={<p>ASSET 7</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: /Incidents/i }));
    expect(await screen.findByText("INCIDENTS PAGE")).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText(/Search pages/i), "web");
    await screen.findByText("web-01");
  });
});
