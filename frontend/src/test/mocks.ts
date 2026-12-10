import { vi } from "vitest";

export interface MockRoute {
  method?: string;
  match: (url: string, init?: RequestInit) => boolean;
  body: unknown;
  status?: number;
}

export function mockFetch(routes: MockRoute[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    for (const r of routes) {
      if (r.method && (init?.method ?? "GET") !== r.method) continue;
      if (r.match(url, init)) {
        return new Response(JSON.stringify(r.body), {
          status: r.status ?? 200,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    return new Response(JSON.stringify({ detail: "not found" }), { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return { fn, calls };
}

export const json = (body: unknown, status = 200) => ({
  match: () => true,
  body,
  status,
});
