import { Suspense, useEffect, useState } from "react";
import { api } from "../lib/data.ts";
import type { Point } from "../lib/geo.ts";
import { lazyScreen } from "../lib/lazy.ts";
import { currentPosition } from "../lib/location.ts";
import type { Order } from "../lib/types.ts";
import { ErrorNote, Field, Icon, Skeleton, useAction, when } from "../ui.tsx";

const MapView = lazyScreen(() => import("../MapView.tsx"));

export type DeliveryDetails = { address: string; phone: string; spot?: Point };

export function DeliveryFields({ value, onChange }: { value: DeliveryDetails; onChange: (next: DeliveryDetails) => void }) {
  const { error, busy, attempt } = useAction();
  return (
    <div className="card space-y-4">
      <Field label="Delivery address"><input className="input" maxLength={300} autoComplete="street-address" placeholder="House no., street, barangay, city, landmark" value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value })} /></Field>
      <Field label="Mobile number for the rider"><input className="input" type="tel" inputMode="numeric" placeholder="09XXXXXXXXX" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} /></Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{value.spot ? "Tap the map to move the pin to your exact door." : "Tap the map to mark where to deliver."}</p>
        <button type="button" className="btn btn-soft" disabled={busy} onClick={() => void attempt(async () => {
          const at = await currentPosition();
          onChange({ ...value, spot: { lat: at.lat, lng: at.lng } });
        })}><Icon name="pin" size={16} /> {busy ? "Locating…" : "Use my location"}</button>
      </div>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <MapView pin={value.spot} onPick={(spot: Point) => onChange({ ...value, spot })} />
      </Suspense>
      <ErrorNote message={error} />
    </div>
  );
}

/** The rider's position on the way, refreshed every 10 seconds. */
export function DeliveryTracker({ order }: { order: Order }) {
  const [rider, setRider] = useState<{ lat: number; lng: number; updatedAt: string }>();
  useEffect(() => {
    let alive = true;
    const poll = () => {
      if (document.visibilityState === "visible") void api.tracking(order.id).then((at) => alive && setRider(at)).catch(() => undefined);
    };
    poll();
    const timer = window.setInterval(poll, 10000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [order.id]);
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <b>{order.riderName}</b> is on the way
        {order.riderPhone && <> · <a className="font-semibold text-mustard-ink underline" href={`tel:${order.riderPhone}`}>{order.riderPhone}</a></>}
        <span className="block text-xs text-muted">{rider ? `Location updated ${when(rider.updatedAt)}` : "Waiting for the rider's location…"}</span>
      </p>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <MapView pin={order.spot} rider={rider} />
      </Suspense>
    </div>
  );
}
