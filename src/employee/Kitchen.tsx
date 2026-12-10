import { api, useAccount, useDb } from "../lib/data.ts";
import { kitchenQueue, myPrepared } from "../lib/orders.ts";
import { Empty, ErrorNote, PageHead, StatusBadge, useAction, when } from "../ui.tsx";
import { TYPE_LABEL } from "./Staff.tsx";

/* ---------- Back staff: orders to cook ---------- */
export function Kitchen() {
  const queue = kitchenQueue(useDb().orders);
  const { error, busy, attempt } = useAction();
  return (
    <>
      <PageHead eyebrow="Kitchen" title="Kitchen orders" text="Walk-in and online orders appear here on their own, oldest first." />
      <ErrorNote message={error} />
      {!queue.length && <Empty title="No orders to prepare" />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {queue.map((order) => (
          <article key={order.id} className={`card flex flex-col gap-3 ${order.status === "preparing" ? "!border-mustard" : ""}`}>
            <div className="flex items-center justify-between gap-2"><b className="text-lg">{order.number}</b><StatusBadge status={order.status} /></div>
            <p className="text-sm">
              <b>{TYPE_LABEL[order.orderType]} · {order.customerName}</b>
              <span className="block text-muted">Ordered {when(order.createdAt)}{order.channel === "online" && order.orderType === "pickup" && ` · pickup ${order.pickupAt ? when(order.pickupAt) : "as soon as ready"}`}</span>
            </p>
            <ul className="flex-1 space-y-1 border-y border-line py-3">{order.lines.map((l) => <li key={l.id}><b>{l.qty} ×</b> {l.name}</li>)}</ul>
            {order.note && <p className="rounded-md bg-mustard/15 px-3 py-2 text-sm">Note: {order.note}</p>}
            <button className={`btn !min-h-12 w-full ${order.status === "placed" ? "btn-outline" : "btn-primary"}`} disabled={busy} onClick={() => void attempt(() => api.kitchenAdvance(order.id))}>
              {order.status === "placed" ? "Prepare order" : "Order prepared"}
            </button>
          </article>
        ))}
      </div>
    </>
  );
}

/* ---------- Back staff: what this account finished ---------- */
export function Prepared() {
  const db = useDb();
  const me = useAccount();
  const done = myPrepared(db.orders, me?.id ?? "").sort((a, b) => (b.preparedAt ?? "").localeCompare(a.preparedAt ?? ""));
  return (
    <>
      <PageHead eyebrow="Kitchen" title="Prepared history" text="Orders prepared by this account." />
      {!done.length ? <Empty title="Nothing prepared yet" /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Prepared</th><th>Type</th><th>Customer</th><th>Items</th></tr></thead>
            <tbody>
              {done.map((o) => (
                <tr key={o.id}>
                  <td><b>{o.number}</b></td><td>{o.preparedAt && when(o.preparedAt)}</td><td>{TYPE_LABEL[o.orderType]}</td><td>{o.customerName}</td>
                  <td>{o.lines.map((l) => `${l.qty} × ${l.name}`).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
