import { Suspense, useEffect, useRef, useState } from "react";
import { addressAt, findAddress } from "../lib/address.ts";
import { api } from "../lib/data.ts";
import { metresBetween, type Point } from "../lib/geo.ts";
import { lazyScreen } from "../lib/lazy.ts";
import { currentPosition } from "../lib/location.ts";
import type { Order } from "../lib/types.ts";
import { ErrorNote, Field, Icon, Skeleton, useAction, when } from "../ui.tsx";

const MapView = lazyScreen(() => import("../MapView.tsx"));

/** outside marks a pin that is not on any Philippine address, so it cannot be ordered to. */
export type DeliveryDetails = { address: string; phone: string; spot?: Point; outside?: boolean };

const CHECKS = {
  checking: ["text-muted", "Checking the address…"],
  found: ["text-ok", "✓ Address found. Make sure the pin is on your door."],
  filled: ["text-ok", "✓ Address filled from your pin. Add your house number or landmark if it is missing."],
  area: ["text-mustard-ink", "Found the area, not the exact spot. Tap your door on the map."],
  unfound: ["text-mustard-ink", "We could not find that address. Check the spelling, or tap your door on the map."],
  unfoundPinned: ["text-mustard-ink", "We could not find that address. Your pin stays where it is, so make sure it is on your door."],
  outside: ["text-bad", "That pin is not on an address we can deliver to. Choose another spot."],
  offline: ["text-mustard-ink", "The address could not be checked. Make sure the pin is on your door."],
} as const;

/** Keeps the typed address and the map pin pointing at the same place. */
function useAddressCheck(value: DeliveryDetails, onChange: (next: DeliveryDetails) => void) {
  const [check, setCheck] = useState<keyof typeof CHECKS>();
  const latest = useRef(value);
  latest.current = value;
  const turn = useRef(0); // answers to an older question are ignored
  const checked = useRef("");
  const typedAt = useRef<Point>(undefined); // where the typed address was found
  const tapped = useRef(false); // the customer placed the pin themselves

  const update = (next: Partial<DeliveryDetails>) => {
    latest.current = { ...latest.current, ...next };
    onChange(latest.current);
  };

  const type = (address: string) => {
    turn.current++;
    setCheck(undefined);
    update({ address });
  };

  const search = async () => {
    const text = latest.current.address.trim();
    if (text.length < 8 || text === checked.current) return;
    const mine = ++turn.current;
    setCheck("checking");
    try {
      const found = await findAddress(text);
      if (mine !== turn.current) return;
      checked.current = text;
      const pin = latest.current.spot;
      if (!found) return setCheck(pin ? "unfoundPinned" : "unfound");
      typedAt.current = found.point;
      // A pin the customer placed nearby is more precise than the search, so it stays.
      const keep = pin && tapped.current && metresBetween(pin, found.point) < (found.exact ? 300 : 1000);
      if (!keep) {
        tapped.current = false;
        update({ spot: found.point, outside: false });
      }
      setCheck(found.exact || keep ? "found" : "area");
    } catch {
      if (mine === turn.current) setCheck("offline");
    }
  };

  const pick = async (spot: Point) => {
    const mine = ++turn.current;
    tapped.current = true;
    update({ spot, outside: false });
    // A small correction to a typed address keeps what the customer wrote.
    if (typedAt.current && metresBetween(spot, typedAt.current) < 200 && latest.current.address.trim()) return setCheck("found");
    setCheck("checking");
    try {
      const address = await addressAt(spot);
      if (mine !== turn.current) return;
      if (!address) {
        update({ outside: true });
        return setCheck("outside");
      }
      typedAt.current = undefined;
      checked.current = address;
      update({ address });
      setCheck("filled");
    } catch {
      if (mine === turn.current) setCheck("offline");
    }
  };

  return { check, type, search, pick };
}

export function DeliveryFields({ value, onChange }: { value: DeliveryDetails; onChange: (next: DeliveryDetails) => void }) {
  const { error, busy, attempt } = useAction();
  const { check, type, search, pick } = useAddressCheck(value, onChange);
  return (
    <div className="card space-y-4">
      <div>
        <Field label="Delivery address"><input className="input" maxLength={300} autoComplete="street-address" placeholder="House no., street, barangay, city" value={value.address}
          onChange={(e) => type(e.target.value)} onBlur={() => void search()}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} /></Field>
        <p role="status" className={`mt-1 text-sm ${check ? CHECKS[check][0] : "text-muted"}`}>{check ? CHECKS[check][1] : "Type your address and we will find it on the map, or tap the map."}</p>
      </div>
      <Field label="Mobile number for the rider"><input className="input" type="tel" inputMode="numeric" placeholder="09XXXXXXXXX" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} /></Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{value.spot ? "Tap the map to move the pin to your exact door." : "Tap the map to mark where to deliver."}</p>
        <button type="button" className="btn btn-soft" disabled={busy} onClick={() => void attempt(async () => {
          const at = await currentPosition();
          await pick({ lat: at.lat, lng: at.lng });
        })}><Icon name="pin" size={16} /> {busy ? "Locating…" : "Use my location"}</button>
      </div>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <MapView pin={value.spot} onPick={(spot: Point) => void pick(spot)} />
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
