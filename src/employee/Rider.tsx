import { Suspense, useEffect, useRef, useState } from "react";
import { api, useAccount, useDb } from "../lib/data.ts";
import { fetchDirections, offRoute, type Directions } from "../lib/directions.ts";
import { ARRIVE_METRES, atAddress, metresBetween, SHOP } from "../lib/geo.ts";
import { lazyScreen } from "../lib/lazy.ts";
import { allowLocation, useMyFix } from "../lib/location.ts";
import { currentDelivery, myDelivered, offeredDelivery } from "../lib/orders.ts";
import { shrinkPhoto } from "../lib/shrink.ts";
import type { Order } from "../lib/types.ts";
import type { Point } from "../lib/geo.ts";
import { Empty, ErrorNote, Field, Icon, money, PageHead, ProofButton, Skeleton, useAction, when } from "../ui.tsx";

const MapView = lazyScreen(() => import("../MapView.tsx"));

/* ---------- Rider: the delivery in hand ---------- */
export function Deliveries() {
  const db = useDb();
  const me = useAccount()!;
  const order = currentDelivery(db.orders, me.id);
  const offer = offeredDelivery(db.orders, me.id);
  const { error, busy, attempt } = useAction();
  const { fix, error: gpsError } = useMyFix();
  return (
    <>
      <PageHead eyebrow="Rider" title="My delivery" text="While you are on duty, deliveries are offered to you. Accept or decline each one. Keep this page open.">
        <button className={`btn ${me.onDuty ? "btn-soft" : "btn-primary"}`} disabled={busy || Boolean(order)} onClick={() => void attempt(() => api.setOnDuty(!me.onDuty))}>
          {me.onDuty ? "Go off duty" : "Go on duty"}
        </button>
      </PageHead>
      <ErrorNote message={error || gpsError} />
      {gpsError && <AllowLocation />}
      {me.onDuty && (
        <p className="mb-4 flex items-center gap-2 text-sm text-muted" role="status">
          <span className={`size-2.5 rounded-full ${fix ? "bg-emerald-600" : "bg-mustard"}`} />
          {fix ? `On duty · GPS on, accurate to about ${Math.round(fix.accuracy)} m` : "On duty · waiting for GPS…"}
        </p>
      )}
      {order ? <Current key={order.id} order={order} /> : offer ? <Offer key={offer.id} order={offer} /> : (
        <div className="space-y-4">
          <Empty title={me.onDuty ? "No delivery yet" : "You are off duty"}>
            <p className="text-sm text-muted">{me.onDuty ? "You will see the next one here." : "Go on duty to receive deliveries."}</p>
          </Empty>
          <Suspense fallback={<Skeleton className="h-64" />}><MapView shop rider={me.onDuty ? fix : undefined} /></Suspense>
        </div>
      )}
    </>
  );
}

/** A blocked browser refuses at once without asking, so say what happened instead of appearing to do nothing. */
function AllowLocation() {
  const [state, setState] = useState<"idle" | "asking" | "refused">("idle");
  // On a plain http address no button can help; the message above already says so.
  if (!window.isSecureContext) return null;
  return (
    <div className="space-y-2">
      <button type="button" className="btn btn-primary" disabled={state === "asking"} onClick={async () => {
        setState("asking");
        await new Promise((done) => setTimeout(done, 400));
        if (!(await allowLocation())) setState("refused");
      }}>
        <Icon name="pin" size={16} /> {state === "asking" ? "Checking…" : state === "refused" ? "Try again" : "Allow location"}
      </button>
      {state === "refused" && (
        <div role="alert" className="card text-sm">
          <b>Your browser is still refusing, and it will not show the question again.</b>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Tap the icon at the left of the web address, open Permissions or Site settings, and set Location to Allow.</li>
            <li>Check that location is turned on for the phone or computer, and for the browser app.</li>
            <li>Reload this page.</li>
          </ol>
          <button type="button" className="btn btn-soft mt-3" onClick={() => window.location.reload()}>Reload page</button>
        </div>
      )}
    </div>
  );
}

const OFFER_SECONDS = 120; // the database passes the order on after the same time

function Offer({ order }: { order: Order }) {
  const { error, busy, attempt } = useAction();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    navigator.vibrate?.([200, 100, 200]);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = order.offeredAt ? Math.max(0, Math.round(OFFER_SECONDS - (now - new Date(order.offeredAt).getTime()) / 1000)) : OFFER_SECONDS;
  return (
    <article className="card grid gap-5 !border-mustard md:grid-cols-2">
      <div className="space-y-3">
        <p className="eyebrow">New delivery request</p>
        <b className="text-lg">{order.number}</b>
        <p className="text-sm">
          <b className="block">{order.customerName}</b>
          <span className="block">{order.address}</span>
          {order.spot && <span className="block text-muted">{distance(metresBetween(SHOP, order.spot))} from the shop, in a straight line</span>}
        </p>
        <ul className="space-y-1 border-y border-line py-3 text-sm">{order.lines.map((l) => <li key={l.id}><b>{l.qty} ×</b> {l.name}</li>)}</ul>
        <p className="rounded-md bg-sand px-3 py-2 text-sm font-semibold">{order.payment === "unpaid" ? `Collect ${money(order.total)} in cash` : `Already paid · ${money(order.total)}`}</p>
        <p className="text-sm text-muted" role="timer">{left ? `Passes to another rider in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Time is up."}</p>
        <ErrorNote message={error} />
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-soft !min-h-12" disabled={busy} onClick={() => void attempt(() => api.respondDelivery(order.id, false))}>Decline</button>
          <button className="btn btn-primary !min-h-12" disabled={busy} onClick={() => void attempt(() => api.respondDelivery(order.id, true))}>Accept</button>
        </div>
      </div>
      <Suspense fallback={<Skeleton className="h-64" />}><MapView shop pin={order.spot} /></Suspense>
    </article>
  );
}

function Current({ order }: { order: Order }) {
  const { fix } = useMyFix();
  const [photo, setPhoto] = useState<File>();
  const { error, busy, attempt } = useAction();
  const away = fix && order.spot ? Math.round(metresBetween(fix, order.spot)) : undefined;
  const arrived = Boolean(fix && order.spot && atAddress(fix, order.spot));
  const cash = order.payment === "unpaid";
  const [navigating, setNavigating] = useState(false);
  const { route, error: routeError } = useRoute(navigating ? fix : undefined, order.spot);
  return (
    <article className="card grid gap-5 !border-mustard md:grid-cols-2">
      <div className="space-y-3">
        <b className="text-lg">{order.number}</b>
        <p className="text-sm">
          <b className="block">{order.customerName}</b>
          {order.contactPhone && <a className="font-semibold text-mustard-ink underline" href={`tel:${order.contactPhone}`}>{order.contactPhone}</a>}
          <span className="block">{order.address}</span>
        </p>
        <ul className="space-y-1 border-y border-line py-3 text-sm">{order.lines.map((l) => <li key={l.id}><b>{l.qty} ×</b> {l.name}</li>)}</ul>
        {order.note && <p className="rounded-md bg-mustard/15 px-3 py-2 text-sm">Note: {order.note}</p>}
        <p className={`rounded-md px-3 py-2 text-sm font-semibold ${cash ? "bg-mustard/25" : "bg-sand"}`}>{cash ? `Collect ${money(order.total)} in cash` : `Already paid · ${money(order.total)}`}</p>
        {order.spot && (
          <button type="button" className="btn btn-outline w-full" aria-pressed={navigating} onClick={() => setNavigating(!navigating)}>
            <Icon name="pin" size={16} /> {navigating ? "Hide directions" : "Directions"}
          </button>
        )}
      </div>
      <div className="space-y-3">
        <Suspense fallback={<Skeleton className="h-64" />}><MapView shop pin={order.spot} rider={fix} path={navigating ? route?.path : undefined} navigating={navigating} /></Suspense>
        {navigating && (
          <div className="space-y-2">
            <ErrorNote message={routeError} />
            {!fix && <p className="text-sm text-muted">Directions start once your location is found.</p>}
            {fix && !route && !routeError && <Skeleton className="h-20" />}
            {route && (
              <>
                <p className="text-sm font-bold">{distance(route.metres)} · about {Math.max(1, Math.round(route.seconds / 60))} min</p>
                <ol className="max-h-56 divide-y divide-line overflow-y-auto rounded-lg border border-line text-sm">
                  {route.steps.map((step, i) => (
                    <li key={i} className={`flex justify-between gap-3 px-3 py-2 ${i === 0 ? "bg-mustard/25 font-semibold" : ""}`}>
                      <span>{step.text}</span>
                      {step.metres > 0 && <span className="shrink-0 text-muted">{distance(step.metres)}</span>}
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        )}
        <p className="text-sm" role="status">
          {away === undefined ? "Waiting for your location…" : arrived ? "You are at the delivery address." : `${away.toLocaleString()} m to go. You can confirm within ${ARRIVE_METRES} m.`}
        </p>
        <Field label="Photo of the completed delivery">
          <input className="input" type="file" accept="image/*" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0])} />
        </Field>
        <ErrorNote message={error} />
        <button className="btn btn-primary !min-h-12 w-full" disabled={busy || !arrived || !photo}
          onClick={() => void attempt(async () => api.completeDelivery(order.id, await shrinkPhoto(photo!), fix!))}>
          {busy ? "Sending…" : cash ? `Delivered and collected ${money(order.total)}` : "Confirm delivery"}
        </button>
      </div>
    </article>
  );
}

const distance = (metres: number) => (metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`);

/** A road route from the rider to the address, refreshed as they move (every 30 s, or sooner after a wrong turn). */
function useRoute(from: Point | undefined, to: Point | undefined) {
  const [state, setState] = useState<{ route?: Directions; error: string }>({ error: "" });
  const asked = useRef(0);
  useEffect(() => {
    if (!from || !to) {
      asked.current = 0;
      return;
    }
    const since = Date.now() - asked.current;
    const lost = state.route && offRoute(from, state.route.path);
    if (since < 30000 && !(lost && since > 10000)) return;
    asked.current = Date.now();
    void fetchDirections(from, to)
      .then((route) => setState({ route, error: "" }))
      .catch((e: Error) => setState((old) => ({ ...old, error: e.message })));
  }, [from?.lat, from?.lng, to?.lat, to?.lng]);
  return state;
}

/* ---------- Rider: finished deliveries ---------- */
export function Delivered() {
  const db = useDb();
  const done = myDelivered(db.orders, useAccount()!.id);
  return (
    <>
      <PageHead eyebrow="Rider" title="Delivery history" text="Deliveries finished by this account in the last 31 days." />
      {!done.length ? <Empty title="No deliveries yet" /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Delivered</th><th>Customer</th><th>Address</th><th>Total</th><th>Proof</th></tr></thead>
            <tbody>
              {done.map((o) => (
                <tr key={o.id}>
                  <td><b>{o.number}</b></td><td>{o.deliveredAt && when(o.deliveredAt)}</td><td>{o.customerName}</td><td>{o.address}</td><td>{money(o.total)}</td>
                  <td>{o.proofPhoto && <ProofButton path={o.proofPhoto} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
