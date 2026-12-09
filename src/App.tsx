import { Suspense, useEffect, type ReactNode } from "react";
import { isConfigured, refresh, useData } from "./lib/data.ts";
import { lazyScreen } from "./lib/lazy.ts";
import { route } from "./lib/routes.ts";
import { ErrorBoundary, Redirect, Splash, TopBar, usePath } from "./ui.tsx";

// Each portal is its own download: customers never fetch the admin code, and employees never fetch the shop.
const CustomerApp = lazyScreen(() => import("./customer/CustomerApp.tsx"));
const EmployeeApp = lazyScreen(() => import("./employee/EmployeeApp.tsx"));

const Notice = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="grid min-h-screen place-items-center p-4">
    <div className="card max-w-lg space-y-3 text-center">
      <h1 className="text-lg font-extrabold">{title}</h1>
      {children}
    </div>
  </div>
);

export default function App() {
  return (
    <ErrorBoundary>
      <TopBar />
      <Screens />
    </ErrorBoundary>
  );
}

function Screens() {
  const target = route(usePath());
  const { ready, loaded, error } = useData();
  const portal = "portal" in target ? target.portal : undefined;
  // Start the portal's code download as soon as we know which one it is, in parallel with the data request.
  useEffect(() => {
    if (portal === "admin") EmployeeApp.preload();
    else if (portal === "customer") CustomerApp.preload();
  }, [portal]);

  if ("redirect" in target) return <Redirect to={target.redirect} />;
  if (!isConfigured)
    return (
      <Notice title="Connect Supabase">
        <p className="text-sm text-muted">
          Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. Locally, put them in a <b>.env.local</b> file and restart. On Vercel, add them under Project Settings → Environment Variables and redeploy.
        </p>
      </Notice>
    );
  if (!ready) return <Splash />;
  if (!loaded)
    return (
      <Notice title="Could not reach the database">
        <p className="text-sm text-muted">{error}</p>
        <button className="btn btn-primary" onClick={() => void refresh()}>Try again</button>
      </Notice>
    );
  return (
    <>
      {error && <p role="alert" className="bg-red-700 px-4 py-2 text-center text-sm font-semibold text-white">Not up to date: {error}</p>}
      <Suspense fallback={<Splash text="Loading…" />}>
        {target.portal === "admin" ? <EmployeeApp path={target.page} /> : <CustomerApp path={target.page} />}
      </Suspense>
    </>
  );
}
