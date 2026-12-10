import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { IncidentsPage } from "../pages/IncidentsPage";
import { mockFetch } from "./mocks";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <IncidentsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("IncidentsPage", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("creates an incident", async () => {
    const { calls } = mockFetch([
      { match: (u) => u.includes("/incidents/stats"), body: { open: 0, total: 0 } },
      { match: (u) => u.includes("/incidents?") || u.endsWith("/incidents"), body: [] },
      { match: (u) => u.includes("/assets"), body: { items: [], total: 0, page: 1, page_size: 100, pages: 1 } },
      {
        method: "POST",
        match: (u) => u.endsWith("/incidents"),
        body: {
          id: 5, title: "Disk full", description: "", severity: "high", status: "open",
          asset_ids: [], started_at: new Date().toISOString(), resolved_at: null,
          root_cause: null, resolution_notes: null,
          created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        },
        status: 201,
      },
    ]);
    renderPage();
    expect(await screen.findByText("No incidents")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /New incident/i }));
    const dialog = screen.getByRole("dialog");
    const titleInput = within(dialog).getAllByRole("textbox")[0];
    await userEvent.type(titleInput, "Disk full on nas-primary");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Open incident/i }));

    await vi.waitFor(() => {
      const post = calls.find((c) => c.init?.method === "POST" && c.url.endsWith("/incidents"));
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post!.init?.body))).toMatchObject({ title: "Disk full on nas-primary", severity: "medium" });
    });
  });
});
