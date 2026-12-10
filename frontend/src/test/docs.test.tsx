import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { DocDetailPage } from "../pages/DocDetailPage";
import { mockFetch } from "./mocks";

const doc = {
  id: 1,
  title: "Proxmox Cluster Runbook",
  category: "Runbooks",
  tags: ["proxmox"],
  content: "# Proxmox Cluster Runbook\n\n## Add node\n\n```bash\npvecm add 192.168.10.11\n```",
  is_demo: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  revision_count: 1,
  revisions: [{ id: 1, document_id: 1, version: 1, title: "Proxmox Cluster Runbook", created_at: new Date().toISOString() }],
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/docs/1"]}>
        <Routes>
          <Route path="/docs/:id" element={<DocDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("DocDetailPage", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("renders markdown with highlighted code and edits via preview", async () => {
    const { calls } = mockFetch([
      { match: (u) => u.includes("/docs/1"), body: doc },
      { method: "PUT", match: (u) => u.includes("/docs/1"), body: { ...doc, content: "# updated" } },
    ]);
    renderPage();
    expect(await screen.findByRole("heading", { name: /Proxmox Cluster Runbook/ })).toBeInTheDocument();
    expect(screen.getByText("pvecm add 192.168.10.11")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Edit/i }));
    const textarea = screen.getAllByRole("textbox")[1];
    await userEvent.clear(textarea);
    await userEvent.type(textarea, "# updated content");
    expect(screen.getByText("updated content")).toBeInTheDocument(); // live preview

    await userEvent.click(screen.getByRole("button", { name: /^Save$/ }));
    await vi.waitFor(() => {
      const put = calls.find((c) => c.init?.method === "PUT");
      expect(put).toBeTruthy();
      expect(JSON.parse(String(put!.init?.body))).toMatchObject({ content: "# updated content" });
    });
  });
});
