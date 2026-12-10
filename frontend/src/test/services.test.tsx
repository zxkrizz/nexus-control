import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { ServicesPage } from "../pages/ServicesPage";
import { mockFetch } from "./mocks";

const svc = {
  id: 1,
  name: "Grafana",
  url: "https://grafana.example.com",
  description: "",
  interval_seconds: 60,
  expected_status: 200,
  timeout_seconds: 5,
  enabled: true,
  is_demo: false,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  last_check: null,
  uptime_pct: null,
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ServicesPage />
    </QueryClientProvider>,
  );
}

describe("ServicesPage", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("toggles a service off and on", async () => {
    const { calls } = mockFetch([
      { match: (u) => u.includes("/monitoring/services"), body: [svc] },
      { method: "PUT", match: (u) => u.includes("/monitoring/services/1"), body: { ...svc, enabled: false } },
    ]);
    renderPage();
    expect(await screen.findByText("Grafana")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Disable/i }));
    await vi.waitFor(() => {
      const put = calls.find((c) => c.init?.method === "PUT");
      expect(put).toBeTruthy();
      expect(JSON.parse(String(put!.init?.body))).toMatchObject({ enabled: false });
    });
  });
});
