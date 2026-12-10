import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Sidebar } from "../components/layout/Sidebar";

describe("Sidebar navigation", () => {
  it("renders all module links", () => {
    render(
      <MemoryRouter>
        <Sidebar collapsed={false} onToggle={() => {}} role="admin" mobileOpen={false} onClose={() => {}} />
      </MemoryRouter>,
    );
    for (const label of [
      "Dashboard",
      "Inventory",
      "Topology",
      "Services",
      "Resources",
      "Containers",
      "Documentation",
      "Automation",
      "Incidents",
      "Maintenance",
      "Audit",
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it("links to each route", () => {
    render(
      <MemoryRouter>
        <Sidebar collapsed={false} onToggle={() => {}} role="admin" mobileOpen={false} onClose={() => {}} />
      </MemoryRouter>,
    );
    const links = screen.getAllByRole("link");
    const hrefs = links.map((l) => l.getAttribute("href"));
    expect(hrefs).toContain("/assets");
    expect(hrefs).toContain("/incidents");
    expect(hrefs).toContain("/topology");
  });
});
