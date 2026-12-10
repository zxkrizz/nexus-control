export type Theme = "light" | "dark";

const KEY = "nexus-theme";

export function getTheme(): Theme {
  const saved = localStorage.getItem?.(KEY);
  if (saved === "dark" || saved === "light") return saved;
  if (typeof window.matchMedia !== "function") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(t: Theme) {
  document.documentElement.classList.toggle("dark", t === "dark");
  localStorage.setItem?.(KEY, t);
}
