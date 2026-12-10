/* The device's GPS, through the browser. Needs https (or localhost) and the person's permission. */
import { useEffect, useSyncExternalStore } from "react";
import { locationProblem, type Fix } from "./geo.ts";

const OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 };
const toFix = (p: GeolocationPosition): Fix => ({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy });
const explain = (error: GeolocationPositionError) => locationProblem(error.code === error.PERMISSION_DENIED, window.isSecureContext);

export const currentPosition = () =>
  new Promise<Fix>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser cannot share a location."));
    navigator.geolocation.getCurrentPosition((p) => resolve(toFix(p)), (e) => reject(new Error(explain(e))), OPTIONS);
  });

/* ---------- Continuous tracking for a rider on duty ---------- */
let state: { fix?: Fix; error: string } = { error: "" };
let restarts = 0; // bumped to start watching again once permission is given
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
const set = (next: typeof state) => {
  state = next;
  listeners.forEach((l) => l());
};

export const useMyFix = () => useSyncExternalStore(subscribe, () => state);

/** Call from a button press: asks the browser for permission, then resumes tracking. */
export async function allowLocation(): Promise<boolean> {
  try {
    const fix = await currentPosition();
    restarts++;
    set({ fix, error: "" });
    return true;
  } catch (e) {
    set({ ...state, error: (e as Error).message });
    return false;
  }
}

const SEND_EVERY = 10000;

/** While enabled, follows the GPS and sends the position every few seconds. Only works while the page is open. */
export function useShareLocation(enabled: boolean, send: (fix: Fix) => Promise<unknown>) {
  const restart = useSyncExternalStore(subscribe, () => restarts);
  useEffect(() => {
    if (!enabled) return set({ error: "" });
    if (!navigator.geolocation) return set({ error: "This browser cannot share a location." });
    let latest: Fix | undefined;
    let sentAt = 0;
    const push = () => {
      if (!latest) return;
      sentAt = Date.now();
      void send(latest).catch((e) => set({ ...state, error: e instanceof Error ? e.message : "Could not send your location." }));
    };
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        latest = toFix(p);
        set({ fix: latest, error: "" });
        if (Date.now() - sentAt >= SEND_EVERY) push();
      },
      (e) => set({ ...state, error: explain(e) }),
      OPTIONS,
    );
    // A rider standing still gets no new GPS events, so repeat the last position to keep it fresh.
    const timer = window.setInterval(push, SEND_EVERY * 3);
    // Phones pause the page in the background and with the screen off; ask to keep the screen on.
    let lock: { release: () => Promise<void> } | undefined;
    const keepAwake = () => {
      if (document.visibilityState === "visible") void navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    };
    keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      navigator.geolocation.clearWatch(watch);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release().catch(() => undefined);
    };
  }, [enabled, restart]);
}
