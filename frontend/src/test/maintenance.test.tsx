import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { MaintenancePage } from "../pages/MaintenancePage";
import { mockFetch } from "./mocks";

const start = new Date();
start.setDate(start.getDate() + 3);
const win = {
  id: 1,
  title: "Firmware upgrade",
  description: "",
  starts_at: start.toISOString(),
  ends_at: new Date(start.getTime() + 3600000).toISOString(),
  asset_ids: [],
  status: "scheduled",
  notes: null,
  created_at: start.toISOString(),
  updated_at: start.toISOString(),
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MaintenancePage />
    </QueryClientProvider>,
  );
}

describe("MaintenancePage", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("switches to calendar view and shows the window chip", async () => {
    mockFetch([{ match: (u) => u.includes("/maintenance"), body: [win] }]);
    renderPage();
    expect(await screen.findByText("Firmware upgrade")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Calendar/i }));
    const monthLabel = start.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const nowLabel = new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" });
    if (monthLabel !== nowLabel) {
      await userEvent.click(screen.getByRole("button", { name: /Next/i }));
    }
    expect(screen.getByText(monthLabel)).toBeInTheDocument();
    expect(screen.getAllByText("Firmware upgrade").length).toBeGreaterThanOrEqual(1);
  });
});
