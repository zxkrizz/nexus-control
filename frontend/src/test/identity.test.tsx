import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { LoginPage } from "../pages/LoginPage";
import { mockFetch } from "./mocks";

function withQc(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{node}</QueryClientProvider>;
}

describe("2fa login challenge", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("asks for code after 2fa challenge and logs in", async () => {
    let n = 0;
    mockFetch([
      {
        method: "POST",
        match: (u) => u.includes("/auth/login") && ++n === 1,
        body: { detail: "2fa required" },
        status: 401,
      },
      {
        method: "POST",
        match: (u) => u.includes("/auth/login"),
        body: { id: 1, username: "admin", role: "admin" },
      },
    ]);
    let done = false;
    render(withQc(<LoginPage onDone={() => { done = true; }} />));
    await userEvent.type(screen.getByPlaceholderText("Password"), "admin");
    await userEvent.click(screen.getByRole("button", { name: /Sign in/i }));
    expect(await screen.findByPlaceholderText("2FA code")).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText("2FA code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: /Sign in/i }));
    await vi.waitFor(() => expect(done).toBe(true));
  });
});
