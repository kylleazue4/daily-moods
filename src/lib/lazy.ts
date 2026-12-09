/* Code splitting helpers: screens load when first needed, and can be fetched early while the browser is idle. */
import { lazy, type ComponentType } from "react";

/** Runs the loader once and shares its result. A failed load is forgotten so the next call retries. */
export function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => {
    pending ??= load().catch((error) => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
}

/** A lazily loaded screen. Call .preload() to fetch it before it is shown. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyScreen(load: () => Promise<{ default: ComponentType<any> }>) {
  const loader = once(load);
  return Object.assign(lazy(loader), { preload: () => void loader().catch(() => undefined) });
}

/** Runs work when the browser has nothing better to do. */
export const whenIdle = (work: () => void) =>
  typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(work, { timeout: 4000 }) : window.setTimeout(work, 1500);
