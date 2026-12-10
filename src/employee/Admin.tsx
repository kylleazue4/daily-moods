import { useState, type ReactNode } from "react";
import { api, useAccount, useDb } from "../lib/data.ts";
import type { EmployeeRole, Ingredient, Order, Product, Role, StockItem, User } from "../lib/types.ts";
import { TYPE_LABEL } from "./Staff.tsx";
import { shrinkPhoto } from "../lib/shrink.ts";
import { DeliveryTracker } from "../customer/Delivery.tsx";
import {
  Confirm, Empty, ErrorNote, Field, formValues, METHOD_LABEL, MIN_PASSWORD, Modal, money, OkNote, PageHead, PasswordForm, paymentText,
  Icon, Img, ProfileForm, ProofButton, StatusBadge, useAction, when,
} from "../ui.tsx";

const ROLE_LABEL: Record<Role, string> = { customer: "Customer", front: "Front staff", back: "Back staff", rider: "Rider", admin: "Admin" };
const isLow = (s: StockItem) => s.qty <= s.reorderLevel;
const day = (d: Date) => d.toLocaleDateString("en-PH", { month: "short", day: "numeric" });

export const Stat = ({ label, value, note, icon }: { label: string; value: string; note: string; icon?: string }) => (
  <div className="card flex items-start justify-between gap-3">
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </div>
    {icon && <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-mustard/25 text-mustard-ink"><Icon name={icon} size={18} /></span>}
  </div>
);

/* ---------- Orders (recent, with cancel) ---------- */
export function Orders() {
  const db = useDb();
  const [tab, setTab] = useState<"open" | "all">("open");
  const [cancelling, setCancelling] = useState<Order>();
  const { error, attempt } = useAction();
  const [tracking, setTracking] = useState<string>();
  const tracked = db.orders.find((o) => o.id === tracking && o.status === "out_for_delivery");
  const open = (o: Order) => o.status === "placed" || o.status === "preparing" || o.status === "out_for_delivery" || (o.status === "ready" && (o.payment === "unpaid" || o.orderType === "delivery"));
  const shown = db.orders.filter((o) => tab === "all" || open(o));
  return (
    <>
      <PageHead eyebrow="Last 31 days" title="Orders" text="Every order, online and walk-in. Cancelling puts the ingredients back and refunds a paid order." />
      <div className="tabs mb-4">
        <button className={`tab ${tab === "open" ? "tab-on" : ""}`} onClick={() => setTab("open")}>Open ({db.orders.filter(open).length})</button>
        <button className={`tab ${tab === "all" ? "tab-on" : ""}`} onClick={() => setTab("all")}>All ({db.orders.length})</button>
      </div>
      <div className="mb-3"><ErrorNote message={error} /></div>
      {!shown.length ? <Empty title={tab === "open" ? "No open orders" : "No orders yet"} /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Time</th><th>Customer</th><th>Type</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th /></tr></thead>
            <tbody>
              {shown.map((o) => (
                <tr key={o.id}>
                  <td><b>{o.number}</b></td><td>{when(o.createdAt)}</td>
                  <td>{o.customerName}{o.address && <span className="block text-xs text-muted">{o.address} · {o.contactPhone}</span>}</td>
                  <td>{TYPE_LABEL[o.orderType]}{o.orderType === "delivery" && <span className="block text-xs text-muted">{o.status === "ready" ? (o.riderName ? `Offered to ${o.riderName}` : "Waiting for a rider") : o.riderName}</span>}</td>
                  <td>{o.lines.map((l) => `${l.qty} × ${l.name}`).join(", ")}</td><td>{money(o.total)}</td><td>{paymentText(o)}</td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap">
                    {o.status === "out_for_delivery" && <button className="btn btn-soft mr-1" onClick={() => setTracking(o.id)}>Track</button>}
                    {o.proofPhoto && <ProofButton path={o.proofPhoto} />}
                    {o.status !== "cancelled" && o.status !== "delivered" && <button className="btn btn-ghost !text-danger" onClick={() => setCancelling(o)}>Cancel</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tracked && <Modal title={`${tracked.number} · on the way`} onClose={() => setTracking(undefined)}><DeliveryTracker order={tracked} /></Modal>}
      {cancelling && (
        <Confirm title={`Cancel ${cancelling.number}?`} action="Cancel order"
          text={cancelling.payment === "paid" ? "The order is marked refunded and its ingredients go back into stock. Give the money back yourself." : "The order is cancelled and its ingredients go back into stock."}
          onClose={() => setCancelling(undefined)} onYes={() => void attempt(() => api.cancelOrder(cancelling.id))} />
      )}
    </>
  );
}

/* ---------- Inventory ---------- */
export function Inventory() {
  const db = useDb();
  const [editing, setEditing] = useState<StockItem | "new">();
  const [restocking, setRestocking] = useState<StockItem>();
  const [dumping, setDumping] = useState<StockItem>();
  const [onlyLow, setOnlyLow] = useState(false);
  const { error, attempt } = useAction();
  const shown = db.stock.filter((s) => !onlyLow || isLow(s));
  const lowCount = db.stock.filter(isLow).length;
  const item = (id: string) => db.stock.find((s) => s.id === id);
  const usedBy = (id: string) => db.products.filter((p) => p.recipe.some((r) => r.stockId === id)).map((p) => p.name);

  return (
    <div className="space-y-6">
      <PageHead eyebrow="Raw materials" title="Inventory" text="Stock goes down with every order. A product is out of stock as soon as any one item it uses runs short.">
        <button className="btn btn-primary" onClick={() => setEditing("new")}>Add stock item</button>
      </PageHead>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total items" value={String(db.stock.length)} note="Ingredients and packaging" />
        <Stat label="In stock" value={String(db.stock.filter((s) => s.qty > 0).length)} note="Current status" />
        <Stat label="Low stock" value={String(lowCount)} note="At or below reorder level" />
        <Stat label="Out of stock" value={String(db.stock.filter((s) => s.qty === 0).length)} note="Current status" />
      </div>
      <div className="tabs">
        <button className={`tab ${!onlyLow ? "tab-on" : ""}`} onClick={() => setOnlyLow(false)}>All items ({db.stock.length})</button>
        <button className={`tab ${onlyLow ? "tab-on" : ""}`} onClick={() => setOnlyLow(true)}>Needs restock ({lowCount})</button>
      </div>
      <ErrorNote message={error} />
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th>Item</th><th>In stock</th><th>Reorder at</th><th>Unit cost</th><th>Supplier</th><th>Used by</th><th>Status</th><th /></tr></thead>
          <tbody>
            {shown.map((s) => (
              <tr key={s.id}>
                <td><b>{s.name}</b></td>
                <td>{s.qty.toLocaleString()} {s.unit}</td>
                <td>{s.reorderLevel.toLocaleString()} {s.unit}</td>
                <td>{money(s.unitCost)}</td>
                <td>{s.supplier || "—"}</td>
                <td className="min-w-40"><UsedBy names={usedBy(s.id)} /></td>
                <td><span className={`badge ${s.qty === 0 ? "badge-bad" : isLow(s) ? "badge-warn" : "badge-ok"}`}>{s.qty === 0 ? "Out of stock" : isLow(s) ? "Low" : "OK"}</span></td>
                <td className="whitespace-nowrap">
                  <button className="btn btn-soft mr-1" onClick={() => setRestocking(s)}>Restock</button>
                  <button className="btn btn-ghost !text-danger" disabled={!s.qty} onClick={() => setDumping(s)}>Dump</button>
                  <button className="btn btn-ghost" onClick={() => setEditing(s)}>Edit</button>
                </td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={8}>{db.stock.length ? "Nothing needs restocking." : "No stock items yet."}</td></tr>}
          </tbody>
        </table>
      </div>

      <section className="card table-wrap">
        <h2 className="mb-3 font-bold">Restock orders</h2>
        {!db.restocks.length ? <p className="text-sm text-muted">No restock orders yet.</p> : (
          <table className="table">
            <thead><tr><th>Ordered</th><th>Item</th><th>Quantity</th><th>Cost</th><th>Status</th><th /></tr></thead>
            <tbody>
              {db.restocks.map((r) => (
                <tr key={r.id}>
                  <td>{when(r.createdAt)}</td>
                  <td><b>{item(r.stockId)?.name}</b></td>
                  <td>{r.qty.toLocaleString()} {item(r.stockId)?.unit}</td>
                  <td>{money(r.cost)}</td>
                  <td><span className={`badge ${r.status === "received" ? "badge-ok" : r.status === "cancelled" ? "badge-bad" : "badge-warn"}`}><span className="capitalize">{r.status}</span></span></td>
                  <td className="whitespace-nowrap">
                    {r.status === "ordered" && (
                      <>
                        <button className="btn btn-soft mr-1" onClick={() => void attempt(() => api.closeRestock(r.id, "received"))}>Mark received</button>
                        <button className="btn btn-ghost !text-danger" onClick={() => void attempt(() => api.closeRestock(r.id, "cancelled"))}>Cancel</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card table-wrap">
        <h2 className="mb-3 font-bold">Dumped stock</h2>
        {!db.dumps.length ? <p className="text-sm text-muted">Nothing has been dumped.</p> : (
          <table className="table">
            <thead><tr><th>Date</th><th>Item</th><th>Quantity</th><th>Value lost</th><th>Reason</th><th>By</th></tr></thead>
            <tbody>
              {db.dumps.map((d) => (
                <tr key={d.id}>
                  <td>{when(d.createdAt)}</td><td><b>{item(d.stockId)?.name}</b></td><td>{d.qty.toLocaleString()} {item(d.stockId)?.unit}</td>
                  <td>{money(d.cost)}</td><td>{d.reason}</td><td>{d.dumpedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {dumping && <DumpForm item={dumping} onClose={() => setDumping(undefined)} />}
      {editing && <StockForm item={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {restocking && <RestockForm item={restocking} onClose={() => setRestocking(undefined)} />}
    </div>
  );
}

/** The first few product names, with the rest a click away. */
function UsedBy({ names }: { names: string[] }) {
  const [all, setAll] = useState(false);
  if (!names.length) return <span className="text-muted">Not used</span>;
  return (
    <span className="text-xs">
      {(all ? names : names.slice(0, 2)).join(", ")}
      {names.length > 2 && <> <button className="font-bold text-mustard-ink underline" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : `+${names.length - 2} more`}</button></>}
    </span>
  );
}

function DumpForm({ item, onClose }: { item: StockItem; onClose: () => void }) {
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("Spoiled");
  const [other, setOther] = useState("");
  const { error, busy, attempt } = useAction();
  return (
    <Modal title={`Dump ${item.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        if (await attempt(() => api.dumpStock(item.id, Number(qty), reason === "Other" ? other : reason))) onClose();
      }}>
        <p className="text-sm text-muted">{item.qty.toLocaleString()} {item.unit} in stock now. This removes stock and cannot be undone.</p>
        <Field label={`Quantity to dump (${item.unit})`}><input className="input" type="number" min="0.001" max={item.qty} step="any" required value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <Field label="Reason">
          <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
            {["Spoiled", "Expired", "Damaged", "Spilled or dropped", "Other"].map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        {reason === "Other" && <Field label="Describe the reason"><input className="input" required minLength={2} maxLength={200} value={other} onChange={(e) => setOther(e.target.value)} /></Field>}
        <p className="flex justify-between text-sm"><span>Value lost</span><b>{money((Number(qty) || 0) * item.unitCost)}</b></p>
        <ErrorNote message={error} />
        <button className="btn btn-danger w-full" disabled={busy}>Dump stock</button>
      </form>
    </Modal>
  );
}

function StockForm({ item, onClose }: { item?: StockItem; onClose: () => void }) {
  const { error, busy, attempt } = useAction();
  return (
    <Modal title={item ? `Edit ${item.name}` : "Add stock item"} onClose={onClose}>
      <form className="grid grid-cols-2 gap-3" onSubmit={async (e) => {
        const v = formValues(e);
        if (await attempt(() => api.saveStockItem({
          name: v.name, unit: v.unit.trim(), supplier: v.supplier.trim(), qty: Number(v.qty ?? item?.qty ?? 0), reorderLevel: Number(v.reorderLevel), unitCost: Number(v.unitCost),
        }, item?.id))) onClose();
      }}>
        <Field label="Name"><input className="input" name="name" defaultValue={item?.name} required /></Field>
        <Field label="Unit (pcs, ml, g…)"><input className="input" name="unit" defaultValue={item?.unit ?? "pcs"} required /></Field>
        {item
          ? <Field label="In stock"><input className="input" value={`${item.qty.toLocaleString()} ${item.unit}`} readOnly disabled title="Use Restock or Dump to change stock" /></Field>
          : <Field label="Starting stock"><input className="input" name="qty" type="number" min="0" step="any" defaultValue={0} required /></Field>}
        <Field label="Reorder at"><input className="input" name="reorderLevel" type="number" min="0" step="any" defaultValue={item?.reorderLevel ?? 0} required /></Field>
        <Field label="Unit cost (₱)"><input className="input" name="unitCost" type="number" min="0" step="any" defaultValue={item?.unitCost ?? 0} required /></Field>
        <Field label="Supplier"><input className="input" name="supplier" defaultValue={item?.supplier} /></Field>
        {item && <p className="col-span-2 text-xs text-muted">To change the amount in stock, use Restock (delivery) or Dump (spoilage) so every change is recorded.</p>}
        <div className="col-span-2 space-y-3"><ErrorNote message={error} /><button className="btn btn-primary w-full" disabled={busy}>Save</button></div>
      </form>
    </Modal>
  );
}

function RestockForm({ item, onClose }: { item: StockItem; onClose: () => void }) {
  const [qty, setQty] = useState(String(Math.max(1, Math.ceil(item.reorderLevel * 2 - item.qty))));
  const { error, busy, attempt } = useAction();
  return (
    <Modal title={`Restock ${item.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        if (await attempt(() => api.createRestock(item.id, Number(qty)))) onClose();
      }}>
        <p className="text-sm text-muted">Supplier: {item.supplier || "not set"} · {item.qty.toLocaleString()} {item.unit} in stock now</p>
        <Field label={`Quantity to order (${item.unit})`}><input className="input" type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} required /></Field>
        <p className="flex justify-between text-sm"><span>Estimated cost</span><b>{money((Number(qty) || 0) * item.unitCost)}</b></p>
        <ErrorNote message={error} />
        <button className="btn btn-primary w-full" disabled={busy}>Place restock order</button>
      </form>
    </Modal>
  );
}

/* ---------- Products ---------- */
export function Products() {
  const db = useDb();
  const [editing, setEditing] = useState<Product | "new">();
  const [removing, setRemoving] = useState<Product>();
  const [query, setQuery] = useState("");
  const { error, attempt } = useAction();
  const shown = db.products.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <PageHead eyebrow="Menu" title="Products" text="Inactive products are hidden from customers and the POS until you turn them back on.">
        <div className="flex gap-2">
          <input className="input" type="search" placeholder="Search products" aria-label="Search products" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className="btn btn-primary whitespace-nowrap" onClick={() => setEditing("new")}>Add product</button>
        </div>
      </PageHead>
      <ErrorNote message={error} />
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Status</th><th /></tr></thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="flex items-center gap-3">
                    {p.image ? <Img src={p.image} alt="" className="size-11 rounded-lg object-cover" /> : <span className="size-11 rounded-lg bg-sand" />}
                    <b>{p.name}</b>
                    {!p.recipe.length && <span className="badge badge-warn">No ingredients</span>}
                  </div>
                </td>
                <td>{p.category}</td>
                <td>{money(p.price)}</td>
                <td><span className={`badge ${p.active ? "badge-ok" : "badge-warn"}`}>{p.active ? "Active" : "Inactive"}</span></td>
                <td className="whitespace-nowrap">
                  <button className="btn btn-soft mr-1" onClick={() => setEditing(p)}>Edit</button>
                  <button className="btn btn-ghost mr-1" onClick={() => void attempt(() => api.setProductActive(p.id, !p.active))}>{p.active ? "Deactivate" : "Activate"}</button>
                  <button className="btn btn-ghost !text-danger" onClick={() => setRemoving(p)}>Remove</button>
                </td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={5}>{db.products.length ? "No products found." : "No products yet. Add your first one."}</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && <ProductForm product={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {removing && (
        <Confirm title={`Remove ${removing.name}?`} action="Remove product" text="This cannot be undone. Past orders keep their record of it. To hide it for a while, use Deactivate."
          onClose={() => setRemoving(undefined)} onYes={() => void attempt(() => api.removeProduct(removing.id))} />
      )}
    </>
  );
}

/** Shrinks a photo before uploading it. */
function PhotoField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const { error, busy, attempt } = useAction();
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        {value ? <img src={value} alt="Preview" className="size-16 rounded-xl object-cover" /> : <span className="grid size-16 place-items-center rounded-xl bg-sand text-xs">No photo</span>}
        <Field label={busy ? "Uploading…" : "Photo"}>
          <input type="file" accept="image/*" className="text-sm" disabled={busy} onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void attempt(async () => onChange(await api.uploadPhoto(await shrinkPhoto(file))));
          }} />
        </Field>
      </div>
      <ErrorNote message={error} />
    </div>
  );
}

function ProductForm({ product, onClose }: { product?: Product; onClose: () => void }) {
  const db = useDb();
  const [image, setImage] = useState(product?.image ?? "");
  const [recipe, setRecipe] = useState<Ingredient[]>(product?.recipe ?? []);
  const { error, busy, attempt } = useAction();
  const ready = recipe.length > 0 && recipe.every((r) => r.qty > 0);
  const change = (index: number, patch: Partial<Ingredient>) => setRecipe(recipe.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  return (
    <Modal wide title={product ? `Edit ${product.name}` : "Add product"} onClose={onClose}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
        const v = formValues(e);
        if (!ready) return;
        if (await attempt(() => api.saveProduct({ name: v.name, category: v.category, description: v.description, price: Number(v.price), image, recipe }, product?.id))) onClose();
      }}>
        <Field label="Name"><input className="input" name="name" defaultValue={product?.name} required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <input className="input" name="category" list="categories" defaultValue={product?.category} required maxLength={60} />
            <datalist id="categories">{[...new Set(db.products.map((p) => p.category))].map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Price (₱)"><input className="input" name="price" type="number" min="0" step="any" defaultValue={product?.price} required /></Field>
        </div>
        <div className="sm:col-span-2"><Field label="Description"><textarea className="input" name="description" rows={2} defaultValue={product?.description} /></Field></div>
        <div className="sm:col-span-2">
          <PhotoField value={image} onChange={setImage} />
          {!image && <p className="mt-1 text-xs text-muted">Optional. Without one, the default photo for its category is used.</p>}
        </div>
        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="mb-1 text-xs font-semibold text-muted">Ingredients used per piece (at least one is required)</legend>
          {recipe.map((r, i) => (
            <div key={i} className="flex gap-2">
              <select className="input" aria-label="Ingredient" value={r.stockId} onChange={(e) => change(i, { stockId: e.target.value })}>
                {db.stock.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.unit})</option>)}
              </select>
              <input className="input !w-28" aria-label="Quantity used" type="number" min="0.001" step="any" required value={r.qty} onChange={(e) => change(i, { qty: Number(e.target.value) })} />
              <button type="button" className="btn btn-ghost" onClick={() => setRecipe(recipe.filter((_, x) => x !== i))}>Remove</button>
            </div>
          ))}
          <button type="button" className="btn btn-soft" disabled={!db.stock.length} onClick={() => setRecipe([...recipe, { stockId: db.stock[0].id, qty: 1 }])}>Add ingredient</button>
          {!db.stock.length && <p className="text-sm text-danger">Add stock items in Inventory first, then create the product.</p>}
        </fieldset>
        <div className="space-y-3 sm:col-span-2"><ErrorNote message={error} />
          {!ready && <p className="text-sm text-muted">Add at least one ingredient with a quantity to save this product.</p>}
          <button className="btn btn-primary w-full" disabled={busy || !ready}>Save product</button></div>
      </form>
    </Modal>
  );
}

/* ---------- Account management ---------- */
export function Accounts({ user }: { user: User }) {
  const db = useDb();
  const [tab, setTab] = useState<"employees" | "customers">("employees");
  const [creating, setCreating] = useState(false);
  const [blocking, setBlocking] = useState<User>();
  const [numbering, setNumbering] = useState<User>();
  const { error, ok, attempt } = useAction();
  const duty = (u: User) => db.orders.some((o) => o.riderId === u.id && o.status === "out_for_delivery") ? "Delivering" : db.orders.some((o) => o.riderId === u.id && o.status === "ready") ? "Offered a delivery" : u.onDuty ? "On duty" : "Off duty";
  const shown = db.users.filter((u) => (u.role === "customer") === (tab === "customers"));
  const verb = tab === "employees" ? "Suspend" : "Ban";
  const setBlocked = (target: User, blocked: boolean) =>
    void attempt(() => api.setBlocked(target.id, blocked), `${target.name}'s account was ${blocked ? (tab === "employees" ? "suspended" : "banned") : "restored"}.`);
  return (
    <>
      <PageHead eyebrow="Staff & customers" title="Accounts" text="People edit their own details. Employee mobile numbers are managed here.">
        <button className="btn btn-primary" onClick={() => setCreating(true)}>New employee</button>
      </PageHead>
      <div className="tabs mb-4">
        {(["employees", "customers"] as const).map((t) => <button key={t} className={`tab capitalize ${tab === t ? "tab-on" : ""}`} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      <div className="mb-3 space-y-2"><ErrorNote message={error} /><OkNote message={ok} /></div>
      {!shown.length ? <Empty title="No accounts yet" /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Joined</th><th>Status</th><th /></tr></thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.id}>
                  <td><b>{u.name}</b>{u.id === user.id && <span className="text-muted"> (you)</span>}</td>
                  <td>{u.email}</td>
                  <td className="whitespace-nowrap">{u.phone || "—"}{u.role !== "customer" && <button className="btn btn-ghost !min-h-8 ml-1 text-xs" onClick={() => setNumbering(u)}>Edit</button>}</td>
                  <td>{ROLE_LABEL[u.role]}{u.role === "rider" && <span className="block text-xs text-muted">{duty(u)}</span>}</td>
                  <td>{day(new Date(u.createdAt))}</td>
                  <td>
                    <span className={`badge ${u.blocked ? "badge-bad" : u.mustChangePassword ? "badge-warn" : "badge-ok"}`}>
                      {u.blocked ? (u.role === "customer" ? "Banned" : "Suspended") : u.mustChangePassword ? "Temporary password" : "Active"}
                    </span>
                  </td>
                  <td>
                    {u.id !== user.id && (u.blocked
                      ? <button className="btn btn-soft" onClick={() => setBlocked(u, false)}>Restore</button>
                      : <button className="btn btn-ghost !text-danger" onClick={() => setBlocking(u)}>{verb}</button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <NewEmployee onClose={() => setCreating(false)} />}
      {numbering && <PhoneForm user={numbering} onClose={() => setNumbering(undefined)} />}
      {blocking && (
        <Confirm title={`${verb} ${blocking.name}?`} action={verb} text="They are signed out and cannot log in until you restore the account."
          onClose={() => setBlocking(undefined)} onYes={() => setBlocked(blocking, true)} />
      )}
    </>
  );
}

const RIDER_PHONE = "09[0-9]{9}";

function PhoneForm({ user, onClose }: { user: User; onClose: () => void }) {
  const { error, busy, attempt } = useAction();
  const rider = user.role === "rider";
  return (
    <Modal title={`Mobile number for ${user.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        const v = formValues(e);
        if (await attempt(() => api.setEmployeePhone(user.id, v.phone))) onClose();
      }}>
        <Field label="Mobile number"><input className="input" name="phone" type="tel" defaultValue={user.phone} required={rider} pattern={rider ? RIDER_PHONE : undefined} placeholder="09XXXXXXXXX" /></Field>
        <ErrorNote message={error} />
        <button className="btn btn-primary w-full" disabled={busy}>Save number</button>
      </form>
    </Modal>
  );
}

function NewEmployee({ onClose }: { onClose: () => void }) {
  const { error, busy, attempt } = useAction();
  const [role, setRole] = useState<EmployeeRole>("front");
  const rider = role === "rider";
  return (
    <Modal title="New employee account" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        const v = formValues(e);
        if (await attempt(() => api.createEmployee({ name: v.name, email: v.email, phone: v.phone, password: v.password, role: v.role as EmployeeRole }))) onClose();
      }}>
        <Field label="Full name"><input className="input" name="name" required /></Field>
        <Field label="Email"><input className="input" name="email" type="email" required autoComplete="off" /></Field>
        <Field label={rider ? "Mobile number (the rider cannot change it)" : "Mobile number"}><input className="input" name="phone" type="tel" required={rider} pattern={rider ? RIDER_PHONE : undefined} placeholder="09XXXXXXXXX" /></Field>
        <Field label="Role"><select className="input" name="role" value={role} onChange={(e) => setRole(e.target.value as EmployeeRole)}><option value="front">Front staff (POS)</option><option value="back">Back staff (kitchen)</option><option value="rider">Rider (delivery)</option><option value="admin">Admin</option></select></Field>
        <Field label="Temporary password"><input className="input" name="password" type="text" required minLength={MIN_PASSWORD} autoComplete="off" /></Field>
        <p className="text-xs text-muted">Give this password to the employee privately. They must change it the first time they sign in. If Supabase asks for email confirmation, they confirm first.</p>
        <ErrorNote message={error} />
        <button className="btn btn-primary w-full" disabled={busy}>Create account</button>
      </form>
    </Modal>
  );
}

/* ---------- Settings ---------- */
export function Settings({ user, children }: { user: User; children?: ReactNode }) {
  return (
    <>
      <PageHead eyebrow="Preferences" title="Settings" text="Your own account." />
      <div className="grid max-w-4xl items-start gap-6 md:grid-cols-2"><ProfileForm user={user} /><PasswordForm user={user} /></div>
      {children}
    </>
  );
}

export function StoreForm() {
  const { store } = useDb();
  const [heroImage, setHeroImage] = useState(store.heroImage);
  const { error, ok, busy, attempt } = useAction();
  return (
    <form className="card mt-6 max-w-4xl space-y-4" onSubmit={(e) => {
      const v = formValues(e);
      void attempt(() => api.saveStore({ address: v.address.trim(), hours: v.hours.trim(), heroImage, deliveryFee: Number(v.deliveryFee || 0) }), "Store details saved.");
    }}>
      <div>
        <h2 className="font-bold">Store details</h2>
        <p className="text-sm text-muted">Shown on the customer site and on receipts. Empty fields are hidden.</p>
      </div>
      <Field label="Pickup address"><input className="input" name="address" defaultValue={store.address} /></Field>
      <Field label="Opening hours"><input className="input" name="hours" defaultValue={store.hours} /></Field>
      <Field label="Delivery fee (₱, 0 for free)"><input className="input" name="deliveryFee" type="number" min="0" max="10000" step="any" defaultValue={store.deliveryFee} /></Field>
      <div><p className="mb-1.5 text-xs font-semibold text-muted">Home page picture</p><PhotoField value={heroImage} onChange={setHeroImage} /></div>
      <ErrorNote message={error} /><OkNote message={ok} />
      <button className="btn btn-primary" disabled={busy}>Save store details</button>
    </form>
  );
}
