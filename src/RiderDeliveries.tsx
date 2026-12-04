import { useEffect, useRef, useState } from "react";
import {
  Delivery,
  DeliveryStatus,
  RiderNote,
  STORE_KEYS,
  deliveriesSeed,
  riderNotesSeed,
  timeNow,
  useSharedState,
} from "./sharedData";

/* =====================================================================
   RIDER SIDE
   - RiderDeliveries : the rider's "Deliveries" page (only their own orders)
   - RiderBell       : the notification bell with the list of assignments
   - useRiderAlerts  : pops up a message the moment the Admin assigns an order
   ===================================================================== */

const money = (n: number) => `₱${n.toLocaleString()}`;

export function RiderBell({ rider }: { rider: string }) {
  const [notes, setNotes] = useSharedState<RiderNote[]>(STORE_KEYS.riderNotes, riderNotesSeed);
  const [open, setOpen] = useState(false);
  const mine = notes.filter((note) => note.rider === rider).sort((a, b) => b.id - a.id);
  const unread = mine.filter((note) => !note.read).length;
  return (
    <div className="rider-bell">
      <button
        className="sp-notification"
        onClick={() => setOpen(!open)}
        aria-label={`Notifications, ${unread} new`}
        aria-expanded={open}
      >
        ♢{unread > 0 && <i>{unread}</i>}
      </button>
      {open && (
        <div className="rider-notes" role="dialog" aria-label="Notifications">
          <header>
            <b>Notifications</b>
            <button
              disabled={unread === 0}
              onClick={() =>
                setNotes((items) =>
                  items.map((item) => (item.rider === rider ? { ...item, read: true } : item)),
                )
              }
            >
              Mark all as read
            </button>
          </header>
          {mine.length === 0 ? (
            <p>No notifications yet. You will be told when the Admin assigns you an order.</p>
          ) : (
            mine.map((note) => (
              <div className={`rider-note ${note.read ? "" : "unread"}`} key={note.id}>
                <b>{note.text}</b>
                <small>{note.time}</small>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// Shows a message on screen when a NEW assignment arrives while the rider is signed in.
export function useRiderAlerts(rider: string, enabled: boolean, notify: (message: string) => void) {
  const [notes] = useSharedState<RiderNote[]>(STORE_KEYS.riderNotes, riderNotesSeed);
  const seen = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const mine = notes.filter((note) => note.rider === rider);
    if (seen.current) {
      for (const note of mine) {
        if (!seen.current.has(note.id) && !note.read) notify(`🔔 ${note.text}`);
      }
    }
    seen.current = new Set(mine.map((note) => note.id));
  }, [notes, rider, enabled]);
}

export function RiderDeliveries({
  rider,
  notify,
}: {
  rider: string;
  notify: (message: string) => void;
}) {
  const [deliveries, setDeliveries] = useSharedState<Delivery[]>(STORE_KEYS.deliveries, deliveriesSeed);
  const [notes, setNotes] = useSharedState<RiderNote[]>(STORE_KEYS.riderNotes, riderNotesSeed);
  const [tab, setTab] = useState<"active" | "done">("active");

  const mine = deliveries.filter((item) => item.rider === rider);
  const active = mine.filter((item) => item.status !== "Delivered");
  const done = mine.filter((item) => item.status === "Delivered");
  const newOrders = new Set(
    notes.filter((note) => note.rider === rider && !note.read).map((note) => note.orderId),
  );
  const cashToCollect = active
    .filter((item) => item.payment === "Cash on delivery")
    .reduce((sum, item) => sum + item.total, 0);

  const moveTo = (item: Delivery, status: DeliveryStatus) => {
    setDeliveries((items) =>
      items.map((entry) =>
        entry.id === item.id
          ? { ...entry, status, deliveredAt: status === "Delivered" ? timeNow() : entry.deliveredAt }
          : entry,
      ),
    );
    setNotes((items) =>
      items.map((note) =>
        note.orderId === item.id && note.rider === rider ? { ...note, read: true } : note,
      ),
    );
    notify(status === "Delivered" ? `#${item.id} marked as delivered` : `Delivery #${item.id} started`);
  };

  const shown = tab === "active" ? active : done;
  const firstName = rider.split(" ")[0];

  return (
    <>
      <div className="sp-page-title">
        <div>
          <span>MY DELIVERIES</span>
          <h1>Hi, {firstName}</h1>
          <p>Only the orders assigned to you are shown here.</p>
        </div>
      </div>

      <div className="sp-stats compact rider-stats">
        <article className="sp-stat">
          <div>
            <span>To deliver</span>
            <b>{active.length}</b>
            <small>{newOrders.size > 0 ? `${newOrders.size} new` : "Assigned to you"}</small>
          </div>
        </article>
        <article className="sp-stat">
          <div>
            <span>Delivered</span>
            <b>{done.length}</b>
            <small>Completed orders</small>
          </div>
        </article>
        <article className="sp-stat">
          <div>
            <span>Cash to collect</span>
            <b>{money(cashToCollect)}</b>
            <small>Cash on delivery</small>
          </div>
        </article>
      </div>

      <div className="rider-tabs" role="tablist" aria-label="Deliveries">
        <button
          role="tab"
          aria-selected={tab === "active"}
          className={tab === "active" ? "on" : ""}
          onClick={() => setTab("active")}
        >
          To deliver <span>{active.length}</span>
        </button>
        <button
          role="tab"
          aria-selected={tab === "done"}
          className={tab === "done" ? "on" : ""}
          onClick={() => setTab("done")}
        >
          Delivered <span>{done.length}</span>
        </button>
      </div>

      {shown.length === 0 ? (
        <section className="sp-card sp-empty-card">
          <b>{tab === "active" ? "No deliveries to make right now" : "Nothing delivered yet"}</b>
          <p>
            {tab === "active"
              ? "You will get a notification when the Admin assigns you an order."
              : "Finished deliveries will show up here."}
          </p>
        </section>
      ) : (
        <div className="rider-list">
          {shown.map((item) => (
            <article className={`sp-card rider-card ${newOrders.has(item.id) ? "is-new" : ""}`} key={item.id}>
              <header>
                <div>
                  <b>#{item.id}</b>
                  {newOrders.has(item.id) && <em>NEW</em>}
                  <small>Assigned {item.assignedAt || "just now"}</small>
                </div>
                <span className={`sp-badge ${item.status === "Delivered" ? "success" : "warning"}`}>
                  {item.status}
                </span>
              </header>
              <div className="rider-row">
                <span>Customer</span>
                <div>
                  <b>{item.customer}</b>
                  <a href={`tel:${item.phone.replace(/\s/g, "")}`}>☎ {item.phone}</a>
                </div>
              </div>
              <div className="rider-row">
                <span>Address</span>
                <div>
                  <b>{item.address}</b>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.address)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open in Maps ›
                  </a>
                </div>
              </div>
              <div className="rider-row">
                <span>Order</span>
                <div>
                  <b>{item.items}</b>
                  <small>Delivery fee {money(item.fee)}</small>
                </div>
              </div>
              <div className={`rider-pay ${item.payment === "Cash on delivery" ? "cash" : "paid"}`}>
                {item.payment === "Cash on delivery" ? (
                  <>
                    Collect <b>{money(item.total)}</b> in cash
                  </>
                ) : (
                  <>
                    Already paid with GCash · <b>{money(item.total)}</b>
                  </>
                )}
              </div>
              {item.status === "Ready" && (
                <button className="sp-primary rider-action" onClick={() => moveTo(item, "Out for Delivery")}>
                  Start delivery
                </button>
              )}
              {item.status === "Out for Delivery" && (
                <button className="sp-primary rider-action" onClick={() => moveTo(item, "Delivered")}>
                  Mark as delivered
                </button>
              )}
              {item.status === "Delivered" && (
                <p className="rider-done">Delivered at {item.deliveredAt || "today"}</p>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
