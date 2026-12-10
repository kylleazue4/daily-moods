import { useEffect, useRef, useState } from "react";
import { preparePrint } from "../lib/print.ts";
import { isShort } from "../lib/cart.ts";
import { api, useAccount, useDb } from "../lib/data.ts";
import { mySales, toCollect } from "../lib/orders.ts";
import type { Order, PayMethod } from "../lib/types.ts";
import {
  Confirm, Empty, ErrorNote, Field, Icon, Img, METHOD_LABEL, Modal, money, PageHead, paymentText, StatusBadge, useAction, when,
} from "../ui.tsx";

export const METHODS: PayMethod[] = ["cash", "gcash", "maya", "card"];
export const TYPE_LABEL = { pickup: "Online pickup", dine_in: "Dine in", take_out: "Take out", delivery: "Delivery" };

/* ---------- Point of sale ---------- */
export function Pos() {
  const db = useDb();
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [ticket, setTicket] = useState<Record<string, number>>({});
  const [orderType, setOrderType] = useState<"dine_in" | "take_out">("dine_in");
  const [method, setMethod] = useState<PayMethod>("cash");
  const [cash, setCash] = useState("");
  const [name, setName] = useState("");
  const [receiptId, setReceiptId] = useState("");
  const { error, busy, attempt } = useAction();

  const shown = db.products.filter(
    (p) => p.active && (category === "All" || p.category === category) && p.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const lines = Object.entries(ticket).flatMap(([id, qty]) => {
    const product = db.products.find((p) => p.id === id);
    return product ? [{ product, qty }] : [];
  });
  const total = lines.reduce((sum, l) => sum + l.product.price * l.qty, 0);
  const change = Number(cash) - total;
  // Stock can run out while the order is being punched in.
  const blocked = lines.some((l) => isShort(l.product, l.qty));

  const setQty = (id: string, qty: number) => {
    const next = { ...ticket };
    if (qty < 1) delete next[id];
    else next[id] = Math.min(qty, 100);
    setTicket(next);
  };
  const reset = () => { setTicket({}); setCash(""); setName(""); setMethod("cash"); };
  const finish = () =>
    attempt(async () => {
      const id = await api.walkInOrder({
        items: lines.map((l) => ({ productId: l.product.id, qty: l.qty })),
        method, orderType, customerName: name, cashReceived: method === "cash" ? Number(cash) : undefined,
      });
      setReceiptId(id);
      reset();
    });

  return (
    <div className="grid items-start gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <section>
        <PickupPayments onPaid={setReceiptId} />
        <PageHead eyebrow="Walk-in sales" title="Point of sale" text="Completed orders go straight to the kitchen.">
          <input className="input max-w-xs" type="search" placeholder="Find an item" aria-label="Find an item" value={query} onChange={(e) => setQuery(e.target.value)} />
        </PageHead>
        <div className="mb-4 flex flex-wrap gap-2">
          {["All", ...new Set(db.products.filter((p) => p.active).map((p) => p.category))].map((c) => <button key={c} className={`chip ${category === c ? "chip-on" : ""}`} onClick={() => setCategory(c)}>{c}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map((p) => {
            const available = p.maxQty > (ticket[p.id] ?? 0);
            return (
              <button key={p.id} className="card group overflow-hidden !p-0 text-left transition hover:-translate-y-1 hover:!border-mustard hover:shadow-xl active:scale-95 disabled:opacity-45" disabled={!available} onClick={() => setQty(p.id, (ticket[p.id] ?? 0) + 1)}>
                {p.image && <Img src={p.image} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-105" />}
                <span className="block p-3">
                  <span className="block text-[11px] text-muted">{p.category}</span>
                  <b className="block text-sm leading-snug">{p.name}</b>
                  <span className="text-sm text-mustard-ink">{available ? money(p.price) : p.maxQty ? "No more stock" : "Out of stock"}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <aside className="card space-y-4 lg:sticky lg:top-32 lg:max-h-[calc(100vh-9rem)] xl:top-22 xl:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Current order</h2>
          {lines.length > 0 && <button className="btn btn-ghost !min-h-8 text-xs" onClick={reset}>Clear</button>}
        </div>
        <div className="segmented">
          {(["dine_in", "take_out"] as const).map((t) => <button key={t} className={`segment ${orderType === t ? "segment-on" : ""}`} onClick={() => setOrderType(t)}>{TYPE_LABEL[t]}</button>)}
        </div>
        {!lines.length && <p className="py-6 text-center text-sm text-muted">No items yet.</p>}
        <div className="max-h-72 divide-y divide-line overflow-y-auto">
          {lines.map(({ product, qty }) => (
            <div key={product.id} className="flex items-center gap-2 py-2.5 text-sm">
              <span className="flex-1"><b className="block">{product.name}</b><span className="text-muted">{money(product.price * qty)}</span>
                {isShort(product, qty) && <span className="badge badge-bad ml-2">{!product.active || !product.maxQty ? "Out of stock" : `Only ${product.maxQty} left`}</span>}
              </span>
              <div className="stepper">
                <button aria-label={`One less ${product.name}`} onClick={() => setQty(product.id, qty - 1)}><Icon name="minus" size={14} /></button>
                <span>{qty}</span>
                <button aria-label={`One more ${product.name}`} disabled={product.maxQty <= qty} onClick={() => setQty(product.id, qty + 1)}><Icon name="plus" size={14} /></button>
              </div>
            </div>
          ))}
        </div>
        <Field label="Customer name (optional)"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="segmented">
          {METHODS.map((m) => <button key={m} className={`segment ${method === m ? "segment-on" : ""}`} onClick={() => setMethod(m)}>{METHOD_LABEL[m]}</button>)}
        </div>
        {method === "cash" && (
          <>
            <Field label="Cash received"><input className="input" type="number" min="0" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} /></Field>
            <div className="flex gap-2">
              {[total, 500, 1000].map((amount, i) => <button key={i} className="chip flex-1 !justify-center" disabled={!total} onClick={() => setCash(String(amount))}>{i === 0 ? "Exact" : money(amount)}</button>)}
            </div>
            <div className="flex justify-between text-sm"><span>Change</span><b>{money(Math.max(0, change || 0))}</b></div>
          </>
        )}
        <div className="flex justify-between border-t border-line pt-3 text-xl font-extrabold"><span>Total</span><span>{money(total)}</span></div>
        <ErrorNote message={error} />
        {blocked && <p className="text-sm font-semibold text-danger">Remove or reduce the out-of-stock items to continue.</p>}
        <button className="btn btn-primary !min-h-12 w-full" disabled={busy || blocked || !lines.length || (method === "cash" && !(change >= 0 && cash !== ""))} onClick={() => void finish()}>Complete order</button>
      </aside>
      {receiptId && <PrintedReceipt orderId={receiptId} onClose={() => setReceiptId("")} />}
    </div>
  );
}

/* ---------- Pay-at-pickup orders the kitchen has finished ---------- */
function PickupPayments({ onPaid }: { onPaid: (orderId: string) => void }) {
  const waiting = toCollect(useDb().orders);
  const [paying, setPaying] = useState<Order>();
  const [noShow, setNoShow] = useState<Order>();
  const { error, attempt } = useAction();
  if (!waiting.length && !paying) return null;
  return (
    <div className="card mb-5 !border-mustard">
      <h2 className="mb-2 font-bold">Waiting for payment ({waiting.length})</h2>
      <ul className="divide-y divide-line text-sm">
        {waiting.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span><b>{o.number}</b> · {o.customerName}<span className="block text-xs text-muted">{o.lines.map((l) => `${l.qty} × ${l.name}`).join(", ")}</span></span>
            <span className="flex gap-2">
              <button className="btn btn-ghost !text-danger" onClick={() => setNoShow(o)}>Not collected</button>
              <button className="btn btn-primary" onClick={() => setPaying(o)}>Collect {money(o.total)}</button>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2"><ErrorNote message={error} /></div>
      {noShow && (
        <Confirm title={`Cancel ${noShow.number}?`} action="Cancel order" text="The customer did not come for it. The order is cancelled and its ingredients go back into stock."
          onClose={() => setNoShow(undefined)} onYes={() => void attempt(() => api.cancelOrder(noShow.id))} />
      )}
      {paying && <CollectModal order={paying} onClose={() => setPaying(undefined)} onPaid={() => { setPaying(undefined); onPaid(paying.id); }} />}
    </div>
  );
}

function CollectModal({ order, onClose, onPaid }: { order: Order; onClose: () => void; onPaid: () => void }) {
  const [method, setMethod] = useState<PayMethod>("cash");
  const [cash, setCash] = useState(String(order.total));
  const { error, busy, attempt } = useAction();
  return (
    <Modal title={`Collect ${money(order.total)}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        if (await attempt(() => api.collectPayment(order.id, method, method === "cash" ? Number(cash) : undefined))) onPaid();
      }}>
        <p className="text-sm text-muted">{order.number} for {order.customerName}</p>
        <div className="segmented">
          {METHODS.map((m) => <button type="button" key={m} className={`segment ${method === m ? "segment-on" : ""}`} onClick={() => setMethod(m)}>{METHOD_LABEL[m]}</button>)}
        </div>
        {method === "cash" && (
          <>
            <Field label="Cash received"><input className="input" type="number" min={order.total} step="any" required value={cash} onChange={(e) => setCash(e.target.value)} /></Field>
            <p className="flex justify-between text-sm"><span>Change</span><b>{money(Math.max(0, Number(cash) - order.total))}</b></p>
          </>
        )}
        <ErrorNote message={error} />
        <button className="btn btn-primary !min-h-12 w-full" disabled={busy}>Complete payment</button>
      </form>
    </Modal>
  );
}

/* ---------- Receipt ---------- */
const PRINT_SECONDS = 3;

/** A short "printing" notice, then the receipt. */
function PrintedReceipt({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const order = useDb().orders.find((o) => o.id === orderId);
  const [printed, setPrinted] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setPrinted(true), PRINT_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, []);
  if (printed && order) return <Receipt order={order} onClose={onClose} />;
  return (
    <Modal title="Order completed" onClose={onClose}>
      <div role="status" className="grid justify-items-center gap-4 py-6 text-center">
        <span className="size-12 animate-spin rounded-full border-4 border-sand border-t-mustard" />
        <b>Receipt is printing…</b>
        <p className="text-sm text-muted">Please wait a few seconds.</p>
      </div>
    </Modal>
  );
}

export function Receipt({ order, onClose }: { order: Order; onClose: () => void }) {
  const { address } = useDb().store;
  const slip = useRef<HTMLDivElement>(null);
  // Also covers Ctrl+P while the receipt is open.
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    const before = () => { cleanup?.(); cleanup = slip.current ? preparePrint(slip.current) : undefined; };
    const after = () => { cleanup?.(); cleanup = undefined; };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      after();
    };
  }, []);
  return (
    <Modal title="Receipt" onClose={onClose}>
      <div className="receipt-paper">
        <div className="receipt" ref={slip}>
          <div className="receipt-head">
            <b className="receipt-brand">DAILY MOODS</b>
            {address && <p>{address}</p>}
            <p>*** {TYPE_LABEL[order.orderType]} ***</p>
          </div>
          <hr />
          <p className="receipt-row"><span>Order</span><span>{order.number}</span></p>
          <p className="receipt-row"><span>Date</span><span>{when(order.createdAt)}</span></p>
          <p className="receipt-row"><span>Customer</span><span>{order.customerName}</span></p>
          {order.cashierName && <p className="receipt-row"><span>Cashier</span><span>{order.cashierName}</span></p>}
          <hr />
          <p className="receipt-item receipt-columns"><span>QTY</span><span>ITEM</span><span>AMOUNT</span></p>
          {order.lines.map((l) => (
            <p key={l.id} className="receipt-item">
              <span>{l.qty}</span>
              <span>{l.name}{l.qty > 1 && <small>@ {money(l.price)}</small>}</span>
              <span>{money(l.qty * l.price)}</span>
            </p>
          ))}
          <hr />
          <p className="receipt-row"><span>Items</span><span>{order.lines.reduce((sum, l) => sum + l.qty, 0)}</span></p>
          <p className="receipt-row receipt-total"><span>TOTAL</span><span>{money(order.total)}</span></p>
          {order.method && <p className="receipt-row"><span>Paid by</span><span>{METHOD_LABEL[order.method]}</span></p>}
          {order.cashReceived !== undefined && (
            <>
              <p className="receipt-row"><span>Cash</span><span>{money(order.cashReceived)}</span></p>
              <p className="receipt-row"><span>Change</span><span>{money(order.cashReceived - order.total)}</span></p>
            </>
          )}
          <hr />
          <div className="receipt-head">
            <b>THANK YOU, COME AGAIN!</b>
            <div className="receipt-barcode" aria-hidden="true" />
            <small className="receipt-note">Sample, not an official receipt</small>
          </div>
        </div>
      </div>
      <button className="btn btn-soft mt-4 w-full print:hidden" onClick={() => window.print()}>Print</button>
    </Modal>
  );
}

/* ---------- This account's transactions ---------- */
export function History() {
  const db = useDb();
  const me = useAccount();
  const [receipt, setReceipt] = useState<Order>();
  const mine = mySales(db.orders, me?.id ?? "");
  const today = mine.filter((o) => o.payment === "paid" && new Date(o.createdAt).toDateString() === new Date().toDateString());
  return (
    <>
      <PageHead eyebrow="Your sales" title="Transaction history" text={`Only transactions handled by this account. Today: ${today.length} paid, ${money(today.reduce((sum, o) => sum + o.total, 0))}.`} />
      {!mine.length ? <Empty title="No transactions yet" /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Time</th><th>Customer</th><th>Type</th><th>Total</th><th>Payment</th><th>Kitchen</th><th /></tr></thead>
            <tbody>
              {mine.map((o) => (
                <tr key={o.id}>
                  <td><b>{o.number}</b></td><td>{when(o.createdAt)}</td><td>{o.customerName}</td><td>{TYPE_LABEL[o.orderType]}</td>
                  <td>{money(o.total)}</td><td>{paymentText(o)}</td><td><StatusBadge status={o.status} /></td>
                  <td>{o.payment === "paid" && <button className="btn btn-soft" onClick={() => setReceipt(o)}>Receipt</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {receipt && <Receipt order={receipt} onClose={() => setReceipt(undefined)} />}
    </>
  );
}
