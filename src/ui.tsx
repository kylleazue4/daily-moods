import { Component, createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ImgHTMLAttributes, type ReactNode } from "react";
import { api, useBusy } from "./lib/data.ts";
import { url } from "./lib/routes.ts";
import { currentTheme, setTheme, subscribeTheme } from "./lib/theme.ts";
import type { Order, OrderStatus, PayMethod, User } from "./lib/types.ts";

export const MIN_PASSWORD = 8;

/* ---------- Routing ---------- */
export function go(page: string) {
  const path = url(page);
  if (path !== window.location.pathname) window.history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
export const usePath = () =>
  useSyncExternalStore(
    (listener) => {
      window.addEventListener("popstate", listener);
      return () => window.removeEventListener("popstate", listener);
    },
    () => window.location.pathname.replace(/\/+$/, "") || "/",
  );
/** Redirect during render without breaking React. */
export function Redirect({ to }: { to: string }) {
  useEffect(() => {
    window.history.replaceState(null, "", url(to));
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [to]);
  return null;
}

/* ---------- Formatting ---------- */
export const money = (n: number) => `₱${n.toLocaleString("en-PH", { maximumFractionDigits: 2 })}`;
export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const METHOD_LABEL: Record<PayMethod, string> = { cash: "Cash", card: "Card", gcash: "GCash", maya: "Maya" };
export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: "Order placed", preparing: "Order preparing", ready: "Order ready", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled",
};
export const paymentText = (o: Order) =>
  o.payment === "unpaid" ? (o.orderType === "delivery" ? "Pay on delivery" : "Pay at pickup") : `${o.payment === "refunded" ? "Refunded" : "Paid"} · ${o.method ? METHOD_LABEL[o.method] : ""}`;

/* ---------- Pieces ---------- */
const ICONS: Record<string, string> = {
  cart: "M3 4h2l2.2 10.1a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L20 7H6M10 20h.01M18 20h.01",
  logout: "M10 5H5v14h5M13 8l4 4-4 4M8 12h9",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  box: "M3 7l9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4M12 11v10",
  tag: "M3 12V4h8l10 10-8 8L3 12Zm5-4h.01",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-7 9a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a7 7 0 0 1 4 6",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0-6v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1",
  register: "M4 10h16v10H4V10Zm3-6h10v6H7V4Zm1 10h.01M12 14h.01M16 14h.01M8 17h8",
  bag: "M5 8h14l-1 13H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2",
  pin: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-8 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  wallet: "M3 7h18v13H3V7Zm0 0 13-4v4M17 13.5h.01",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4-4",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  check: "m5 12 4 4L19 6",
  arrow: "M5 12h14m-6-6 6 6-6 6",
};
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function ThemeToggle({ className = "btn btn-ghost !px-2.5", label }: { className?: string; label?: boolean }) {
  const theme = useSyncExternalStore(subscribeTheme, currentTheme);
  const next = theme === "dark" ? "light" : "dark";
  const text = next === "dark" ? "Dark mode" : "Light mode";
  return (
    <button type="button" className={className} onClick={() => setTheme(next)} aria-label={text} title={text}>
      <Icon name={next === "dark" ? "moon" : "sun"} size={18} />
      {label && text}
    </button>
  );
}

export function Logo({ onClick, sub }: { onClick?: () => void; sub?: string }) {
  return (
    <button onClick={onClick} className="flex items-center gap-2.5 text-left" aria-label="Daily Moods home">
      <span className="grid size-10 -rotate-3 place-items-center rounded-xl bg-mustard text-xs font-extrabold text-brown shadow-md shadow-mustard/30">DM</span>
      <span className="leading-tight">
        <span className="block text-lg font-bold tracking-tight whitespace-nowrap">Daily <span className="text-mustard-ink">Moods</span></span>
        {sub && <span className="block text-[10px] font-semibold tracking-widest uppercase opacity-60">{sub}</span>}
      </span>
    </button>
  );
}

/* ---------- Loading ---------- */
/** Full-screen brand screen. index.html draws the same markup before the app has loaded, so the hand-off is seamless. */
export function Splash({ text = "Getting things ready…" }: { text?: string }) {
  return (
    <div className="splash" role="status" aria-live="polite">
      <span className="splash-mark">DM</span>
      <b className="splash-name">Daily Moods</b>
      <span className="splash-bar" aria-hidden="true" />
      <span className="splash-text">{text}</span>
    </div>
  );
}

export const Skeleton = ({ className = "" }: { className?: string }) => <div aria-hidden="true" className={`skeleton ${className}`} />;

/** Placeholder shown while a screen's code downloads. Roughly the shape of a page: heading, cards. */
export function PageLoading() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <Skeleton className="h-28 w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/** Thin bar across the top while anything is being saved. */
export function TopBar() {
  const busy = useBusy();
  return busy ? <div className="topbar" role="progressbar" aria-label="Saving" /> : null;
}

/** A picture that loads when it nears the screen, shows a shimmer meanwhile, then fades in. */
export function Img({ className = "", onLoad, onError, ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const [state, setState] = useState<"loading" | "done" | "failed">("loading");
  return (
    <img
      loading="lazy" decoding="async" {...rest}
      className={`${className} img-fade ${state === "loading" ? "img-loading" : ""}`}
      onLoad={(e) => { setState("done"); onLoad?.(e); }}
      onError={(e) => { setState("failed"); onError?.(e); }}
    />
  );
}

/** Catches a screen that crashes or whose code could not be downloaded (for example after a new release). */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center p-4">
        <div className="card max-w-md space-y-3 text-center">
          <h1 className="text-lg font-extrabold">Something went wrong</h1>
          <p className="text-sm text-muted">The page could not be shown. This can happen right after an update. Reloading usually fixes it.</p>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`modal-panel ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <div className="mb-4 flex items-center justify-between gap-4 print:hidden">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn btn-ghost !min-h-9 !px-2" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, text, action, onYes, onClose }: { title: string; text: string; action: string; onYes: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="mb-5 text-sm text-muted">{text}</p>
      <div className="flex justify-end gap-2">
        <button className="btn btn-soft" onClick={onClose}>Keep as is</button>
        <button className="btn btn-danger" onClick={() => { onYes(); onClose(); }}>{action}</button>
      </div>
    </Modal>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}
export const ErrorNote = ({ message }: { message: string }) =>
  message ? <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-300">{message}</p> : null;
export const OkNote = ({ message }: { message: string }) =>
  message ? <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{message}</p> : null;

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="card grid place-items-center gap-3 py-12 text-center">
    <b>{title}</b>
    {children}
  </div>
);

/** Inside a provider, page headings are drawn over this photo, like the customer landing page. */
export const BannerPhoto = createContext("");

export function PageHead({ title, text, eyebrow, children }: { title: string; text?: string; eyebrow?: string; children?: ReactNode }) {
  const photo = useContext(BannerPhoto);
  const heading = (
    <div>
      {eyebrow && <p className={`eyebrow mb-1 ${photo ? "!text-mustard" : ""}`}>{eyebrow}</p>}
      <h1 className={photo ? "text-3xl font-black tracking-tight uppercase md:text-4xl" : "text-3xl font-extrabold tracking-tight"}>{title}</h1>
      {text && <p className={`mt-1 text-sm ${photo ? "text-white/85" : "text-muted"}`}>{text}</p>}
    </div>
  );
  if (!photo)
    return (
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        {heading}
        {children}
      </div>
    );
  return (
    <div className="relative isolate mb-6 flex min-h-36 flex-wrap items-center justify-between gap-4 overflow-hidden rounded-xl bg-brown p-6 text-white md:px-8 print:hidden">
      <Img src={photo} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-[#2b170d]/70" />
      {heading}
      {children && <div className="banner-actions text-ink">{children}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  const tone = status === "ready" || status === "delivered" ? "badge-ok" : status === "cancelled" ? "badge-bad" : status === "preparing" || status === "out_for_delivery" ? "badge-info" : "badge-warn";
  return <span className={`badge ${tone}`}>{STATUS_LABEL[status]}</span>;
}

/** Runs an action, blocks double clicks, and keeps its message for display.
    With success "*", the message is whatever the action returns. */
export function useAction() {
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const attempt = async (action: () => unknown, success = "") => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError("");
    setOk("");
    try {
      const result = await action();
      setOk(success === "*" ? (typeof result === "string" ? result : "") : success);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { error, ok, busy, attempt };
}

export const formValues = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
};

/** A button that opens the private completion photo of a delivery. */
export function ProofButton({ path }: { path: string }) {
  const [src, setSrc] = useState("");
  const { error, busy, attempt } = useAction();
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  return (
    <>
      <button type="button" className="btn btn-soft" disabled={busy} onClick={() => void attempt(async () => setSrc(URL.createObjectURL(await api.proofPhoto(path))))}>
        {busy ? "Loading…" : "Delivery photo"}
      </button>
      <ErrorNote message={error} />
      {src && <Modal title="Delivery photo" onClose={() => setSrc("")}><img src={src} alt="Proof that the order was delivered" className="max-h-[70vh] w-full rounded-lg object-contain" /></Modal>}
    </>
  );
}

/* ---------- Account forms used by every portal ---------- */
export function ProfileForm({ user }: { user: User }) {
  const { error, ok, busy, attempt } = useAction();
  return (
    <form className="card space-y-4" onSubmit={(e) => {
      const v = formValues(e);
      void attempt(async () => {
        const confirm = await api.updateProfile({ name: v.name, email: v.email, phone: v.phone });
        return confirm ? "Saved. Open the confirmation email to finish changing your address." : "Personal info saved.";
      }, "*");
    }}>
      <h2 className="font-bold">Personal info</h2>
      <Field label="Full name"><input className="input" name="name" defaultValue={user.name} required /></Field>
      <Field label="Email"><input className="input" name="email" type="email" defaultValue={user.email} required /></Field>
      <Field label={user.role === "rider" ? "Mobile number (only an admin can change it)" : "Mobile number"}><input className="input" name="phone" type="tel" defaultValue={user.phone} readOnly={user.role === "rider"} /></Field>
      <ErrorNote message={error} /><OkNote message={ok} />
      <button className="btn btn-primary" disabled={busy}>Save changes</button>
    </form>
  );
}

export function PasswordForm({ user, title = "Change password" }: { user: User; title?: string }) {
  const { error, ok, busy, attempt } = useAction();
  return (
    <form className="card space-y-4" onSubmit={async (e) => {
      const form = e.currentTarget;
      const v = formValues(e);
      const done = await attempt(async () => {
        if (v.next !== v.confirm) throw new Error("The new passwords do not match.");
        await api.changePassword(v.current, v.next);
      }, "Password updated.");
      if (done) form.reset();
    }}>
      <h2 className="font-bold">{title}</h2>
      <Field label={user.mustChangePassword ? "Temporary password" : "Current password"}><input className="input" name="current" type="password" required autoComplete="current-password" /></Field>
      <Field label={`New password (at least ${MIN_PASSWORD} characters)`}><input className="input" name="next" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" /></Field>
      <Field label="Confirm new password"><input className="input" name="confirm" type="password" required autoComplete="new-password" /></Field>
      <ErrorNote message={error} /><OkNote message={ok} />
      <button className="btn btn-primary" disabled={busy}>Update password</button>
    </form>
  );
}
