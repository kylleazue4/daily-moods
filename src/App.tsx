import type { ReactNode } from "react";
import CustomerApp from "./customer/CustomerApp.tsx";
import EmployeeApp from "./employee/EmployeeApp.tsx";
import { isConfigured, refresh, useData } from "./lib/data.ts";
import { route } from "./lib/routes.ts";
import { Redirect, usePath } from "./ui.tsx";

const Notice = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="grid min-h-screen place-items-center p-4">
    <div className="card max-w-lg space-y-3 text-center">
      <h1 className="text-lg font-extrabold">{title}</h1>
      {children}
    </div>
  </div>
);

export default function App() {
  const target = route(usePath());
  const { ready, loaded, error } = useData();
  if ("redirect" in target) return <Redirect to={target.redirect} />;
  if (!isConfigured)
    return (
      <Notice title="Connect Supabase">
        <p className="text-sm text-muted">
          Put VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in a <b>.env.local</b> file, then restart the app. Steps are in DEPLOYMENT.md.
        </p>
      </Notice>
    );
  if (!ready) return <Notice title="Loading…" />;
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
      {target.portal === "admin" ? <EmployeeApp path={target.page} /> : <CustomerApp path={target.page} />}
    </>
  );
}
