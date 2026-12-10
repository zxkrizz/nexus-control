import "@testing-library/jest-dom/vitest";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

import "../lib/i18n";

if (typeof globalThis.EventSource === "undefined") {
  globalThis.EventSource = class {
    onmessage: ((e: MessageEvent) => void) | null = null;
    close() {}
  } as unknown as typeof EventSource;
}
