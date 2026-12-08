/* Light/dark theme, shared by both portals and remembered in the browser. */
export type Theme = "light" | "dark";
const KEY = "dm2-theme";

export const resolveTheme = (saved: string | null): Theme => (saved === "dark" ? "dark" : "light");

export const currentTheme = () => document.documentElement.dataset.theme as Theme;

export function applyTheme() {
  document.documentElement.dataset.theme = resolveTheme(localStorage.getItem(KEY));
}

const listeners = new Set<() => void>();

export function setTheme(theme: Theme) {
  localStorage.setItem(KEY, theme);
  applyTheme();
  listeners.forEach((l) => l());
}

export function subscribeTheme(listener: () => void) {
  const refresh = () => { applyTheme(); listener(); };
  listeners.add(listener);
  window.addEventListener("storage", refresh);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", refresh);
  };
}
