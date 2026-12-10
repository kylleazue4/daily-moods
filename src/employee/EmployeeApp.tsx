import { Suspense, useEffect, type ReactNode } from "react";
import { lazyScreen, whenIdle } from "../lib/lazy.ts";
import { api, useAccount, useDb } from "../lib/data.ts";
import { useShareLocation } from "../lib/location.ts";
import { BannerPhoto, ErrorNote, Field, formValues, go, Icon, Logo, PageLoading, PasswordForm, Redirect, ThemeToggle, useAction } from "../ui.tsx";
import { PHOTOS } from "../customer/photos.ts";
import { currentDelivery, kitchenQueue, offeredDelivery, toCollect } from "../lib/orders.ts";
import type { EmployeeRole } from "../lib/types.ts";

// Every screen is its own download, fetched when first opened and warmed up in the background after sign-in.
const Pos = lazyScreen(() => import("./Staff.tsx").then((m) => ({ default: m.Pos })));
const History = lazyScreen(() => import("./Staff.tsx").then((m) => ({ default: m.History })));
const Kitchen = lazyScreen(() => import("./Kitchen.tsx").then((m) => ({ default: m.Kitchen })));
const Prepared = lazyScreen(() => import("./Kitchen.tsx").then((m) => ({ default: m.Prepared })));
const Dashboard = lazyScreen(() => import("./Dashboard.tsx").then((m) => ({ default: m.Dashboard })));
const Orders = lazyScreen(() => import("./Admin.tsx").then((m) => ({ default: m.Orders })));
const Inventory = lazyScreen(() => import("./Admin.tsx").then((m) => ({ default: m.Inventory })));
const Products = lazyScreen(() => import("./Admin.tsx").then((m) => ({ default: m.Products })));
const Accounts = lazyScreen(() => import("./Admin.tsx").then((m) => ({ default: m.Accounts })));
const Settings = lazyScreen(() => import("./Admin.tsx").then((m) => ({ default: m.Settings })));
const StoreForm = lazyScreen(() => import("./Admin.tsx").then((m) => ({ default: m.StoreForm })));
const Deliveries = lazyScreen(() => import("./Rider.tsx").then((m) => ({ default: m.Deliveries })));
const Delivered = lazyScreen(() => import("./Rider.tsx").then((m) => ({ default: m.Delivered })));
const PRELOAD: Record<string, { preload: () => void }> = { deliveries: Deliveries, delivered: Delivered, pos: Pos, history: History, kitchen: Kitchen, prepared: Prepared, dashboard: Dashboard, orders: Orders, inventory: Inventory, products: Products, accounts: Accounts, settings: Settings };

const BANNERS: Record<string, string> = {
  deliveries: PHOTOS.burger2, delivered: PHOTOS.sandwich2, pos: PHOTOS.burger2, kitchen: PHOTOS.chicken2, history: PHOTOS.sandwich2, prepared: PHOTOS.sandwich2, dashboard: PHOTOS.hero,
  orders: PHOTOS.burger2, inventory: PHOTOS.chicken, products: PHOTOS.sandwich, accounts: PHOTOS.drink, settings: PHOTOS.burger,
};
const HEADER = "sticky top-0 z-30 bg-page shadow-[0_1px_5px_rgb(74_44_29/0.13)] print:hidden";
const HEADER_ROW = "flex flex-wrap items-center gap-x-5 px-4 md:min-h-17 md:px-[clamp(24px,3.5vw,64px)]";

const NAV = {
  front: [["pos", "register", "Point of sale"], ["history", "clock", "Transaction history"]],
  back: [["kitchen", "bag", "Kitchen orders"], ["prepared", "clock", "Prepared history"]],
  rider: [["deliveries", "bag", "My delivery"], ["delivered", "clock", "Delivery history"], ["settings", "gear", "Settings"]],
  admin: [["dashboard", "chart", "Dashboard"], ["orders", "bag", "Orders"], ["inventory", "box", "Inventory"], ["products", "tag", "Products"], ["accounts", "users", "Accounts"], ["settings", "gear", "Settings"]],
};
const ROLE_NAME: Record<EmployeeRole, string> = { front: "Front staff", back: "Back staff", rider: "Rider", admin: "Admin" };

export default function EmployeeApp({ path }: { path: string }) {
  const user = useAccount();
  const db = useDb();
  const rider = user?.role === "rider" && !user.mustChangePassword;
  // Follows the rider on every tab while they are on duty.
  useShareLocation(Boolean(rider && user!.onDuty), api.sendLocation);
  const leave = () => void (async () => {
    // A rider who signs out should not be given new deliveries. With one in hand, the database keeps them on duty.
    if (rider && user!.onDuty) await api.setOnDuty(false).catch(() => undefined);
    await api.signOut();
    go("/admin/login");
  })();
  const role_ = user?.role;
  useEffect(() => {
    const slugs = NAV[role_ as EmployeeRole]?.map(([slug]) => slug) ?? [];
    if (slugs.length) whenIdle(() => slugs.forEach((slug) => PRELOAD[slug]?.preload()));
  }, [role_]);

  if (!user) return path === "/admin/login" ? <Login /> : <Redirect to="/admin/login" />;

  if (user.mustChangePassword)
    return (
      <div className="grid min-h-screen place-items-center p-4">
        <div className="w-full max-w-md space-y-4">
          <Logo sub="Employee" />
          <p className="text-sm text-muted">Welcome, {user.name}. Replace your temporary password to continue.</p>
          <PasswordForm user={user} title="Set your own password" />
          <div className="flex justify-between">
            <button className="btn btn-ghost" onClick={leave}><Icon name="logout" size={18} /> Sign out</button>
            <ThemeToggle label />
          </div>
        </div>
      </div>
    );

  const nav = NAV[user.role as EmployeeRole];
  // An account whose role the app does not know (database not upgraded yet).
  if (!nav)
    return (
      <div className="grid min-h-screen place-items-center p-4">
        <div className="card max-w-md space-y-3 text-center">
          <b>This account has no employee screen yet.</b>
          <p className="text-sm text-muted">Run supabase/split-staff-roles.sql and add-delivery.sql in Supabase, then sign in again.</p>
          <button className="btn btn-primary" onClick={leave}>Sign out</button>
        </div>
      </div>
    );
  const page = path.split("/")[2] ?? "";
  if (!nav.some(([slug]) => slug === page)) return <Redirect to={`/admin/${nav[0][0]}`} />;

  const counts: Record<string, number> = { kitchen: kitchenQueue(db.orders).length, pos: toCollect(db.orders).length, deliveries: currentDelivery(db.orders, user.id) || offeredDelivery(db.orders, user.id) ? 1 : 0 };
  const screens: Record<string, ReactNode> = {
    pos: <Pos />,
    history: <History />,
    deliveries: <Deliveries />,
    delivered: <Delivered />,
    kitchen: <Kitchen />,
    prepared: <Prepared />,
    dashboard: <Dashboard />,
    orders: <Orders />,
    inventory: <Inventory />,
    products: <Products />,
    accounts: <Accounts user={user} />,
    settings: <Settings user={user}>{user.role === "admin" && <StoreForm />}</Settings>,
  };

  const role = ROLE_NAME[user.role as EmployeeRole];

  return (
    <div className="flex min-h-screen flex-col">
      <header className={HEADER}>
        <div className={HEADER_ROW}>
          <Logo sub={`${role} portal`} onClick={() => go(`/admin/${nav[0][0]}`)} />
          <nav className="order-last flex w-full overflow-x-auto [scrollbar-width:none] xl:order-none xl:ml-auto xl:w-auto xl:self-stretch">
            {nav.map(([slug, icon, label]) => (
              <button key={slug} className={`nav-link gap-2 ${page === slug ? "nav-link-on" : ""}`} onClick={() => go(`/admin/${slug}`)}>
                <Icon name={icon} size={16} /> {label}
                {counts[slug] > 0 && <span className="rounded-full bg-mustard px-2 text-xs font-bold text-brown">{counts[slug]}</span>}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 py-3 sm:gap-2 xl:ml-0">
            <span className="hidden max-w-44 truncate text-xs text-muted sm:block" title={user.email}>{user.name}</span>
            <ThemeToggle />
            <button className="btn btn-primary" onClick={leave}><Icon name="logout" size={18} /> Sign out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">
        <BannerPhoto.Provider value={BANNERS[page]}>
          <Suspense fallback={<PageLoading />}><div key={page} className="page-in">{screens[page]}</div></Suspense>
        </BannerPhoto.Provider>
      </main>
      <footer className="mt-10 bg-brown py-5 text-center text-xs text-cream/70 print:hidden">© {new Date().getFullYear()} Daily Moods · {role} portal</footer>
    </div>
  );
}

function Login() {
  const { error, busy, attempt } = useAction();
  return (
    <div className="flex min-h-screen flex-col">
      <header className={HEADER}>
        <div className={`${HEADER_ROW} min-h-17 justify-between`}>
          <Logo sub="Employee portal" />
          <ThemeToggle />
        </div>
      </header>
      <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-4 py-12 md:grid-cols-2">
        <div className="relative isolate hidden min-h-[440px] flex-col justify-end gap-3 overflow-hidden rounded-xl bg-brown p-8 text-white md:flex">
          <img src={PHOTOS.hero} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-[#2b170d]/65" />
          <p className="eyebrow !text-mustard">Team Daily Moods</p>
          <h2 className="text-4xl leading-none font-black tracking-tight uppercase">Serving every <span className="text-mustard">mood.</span></h2>
          <p className="flex flex-wrap gap-5 text-sm text-white/85">
            {["Take orders", "Track stock"].map((text) => <span key={text} className="flex items-center gap-1.5"><Icon name="check" size={16} /> {text}</span>)}
          </p>
        </div>
        <form className="card mx-auto w-full max-w-md space-y-4 !rounded-xl !p-8 shadow-xl" onSubmit={(e) => {
          const v = formValues(e);
          void attempt(async () => {
            const user = await api.signIn(v.email, v.password);
            go(`/admin/${NAV[user.role as EmployeeRole]?.[0][0] ?? ""}`);
          });
        }}>
          <div className="text-center">
            <h1 className="text-2xl font-extrabold">Employee sign in</h1>
            <p className="text-sm text-muted">Access the Daily Moods staff and admin tools.</p>
          </div>
          <Field label="Email address"><input className="input" name="email" type="email" required autoComplete="email" /></Field>
          <Field label="Password"><input className="input" name="password" type="password" required autoComplete="current-password" /></Field>
          <ErrorNote message={error} />
          <button className="btn btn-primary !min-h-12 w-full" disabled={busy}>Log in</button>
          <p className="rounded-md bg-sand px-3 py-2.5 text-xs text-muted">Access is for Daily Moods employees only.</p>
        </form>
      </div>
    </div>
  );
}
