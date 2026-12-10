import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, beforeEach, vi } from "vitest";
import App from "../App";
import { LoginPage } from "../pages/LoginPage";
import { mockFetch } from "./mocks";

function withQc(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{node}</QueryClientProvider>;
}

describe("auth flow", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("App shows login when unauthenticated", async () => {
    mockFetch([{ match: (u) => u.includes("/auth/me"), body: { detail: "Not authenticated" }, status: 401 }]);
    render(withQc(<MemoryRouter><App /></MemoryRouter>));
    expect(await screen.findByText("Sign in to continue")).toBeInTheDocument();
  });

  it("login shows error on bad credentials and calls onDone on success", async () => {
    const { calls } = mockFetch([
      { method: "POST", match: (u) => u.includes("/auth/login"), body: { detail: "Invalid credentials" }, status: 401 },
    ]);
    let done = false;
    render(withQc(<LoginPage onDone={() => { done = true; }} />));
    await userEvent.type(screen.getByPlaceholderText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: /Sign in/i }));
    expect(await screen.findByText("Invalid credentials")).toBeInTheDocument();

    mockFetch([{ method: "POST", match: (u) => u.includes("/auth/login"), body: { id: 1, username: "admin", role: "admin" } }]);
    render(withQc(<LoginPage onDone={() => { done = true; }} />));
    const inputs = screen.getAllByPlaceholderText("Password");
    await userEvent.type(inputs[inputs.length - 1], "admin");
    await userEvent.click(screen.getAllByRole("button", { name: /Sign in/i }).pop()!);
    await vi.waitFor(() => expect(done).toBe(true));
    expect(calls.some((c) => c.url.includes("/auth/login"))).toBe(true);
  });
});
