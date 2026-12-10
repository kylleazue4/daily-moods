/* App data, loaded from Supabase. Screens read it with useDb() / useAccount()
   and change it only through `api`; every change reloads what is on screen. */
import { useSyncExternalStore } from "react";
import { createClient, type Client } from "./supabase.ts";
import type { Sale } from "./analytics.ts";
import { productPhoto } from "./photo.ts";
import type { Db, EmployeeRole, Ingredient, PayMethod, Role, StockItem, StoreInfo, User } from "./types.ts";

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;
export const isConfigured = Boolean(URL_ && KEY);

export type Portal = "customer" | "employee";

const EMPTY: Db = { store: { address: "", hours: "", heroImage: "", deliveryFee: 0 }, products: [], bestSellers: [], orders: [], stock: [], restocks: [], dumps: [], users: [], locations: [] };
type State = { ready: boolean; loaded: boolean; error: string; user?: User; db: Db };

let state: State = { ready: false, loaded: false, error: "", db: EMPTY };
let portal: Portal = "customer";
let client: Client;
let latest = 0;
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/* How many changes (orders, saves, sign-ins) are in flight, for the top progress bar. */
let pending = 0;
const busyListeners = new Set<() => void>();
const bump = (by: number) => {
  pending += by;
  busyListeners.forEach((l) => l());
};
export const useBusy = () =>
  useSyncExternalStore((l) => { busyListeners.add(l); return () => void busyListeners.delete(l); }, () => pending > 0);

export const useData = () => useSyncExternalStore(subscribe, () => state);
export const useDb = () => useData().db;
export const useAccount = () => useData().user;

/* eslint-disable @typescript-eslint/no-explicit-any */
const toUser = (r: any): User => ({
  id: r.id, role: r.role, name: r.name, email: r.email, phone: r.phone,
  blocked: r.blocked, mustChangePassword: r.must_change_password, createdAt: r.created_at, onDuty: Boolean(r.on_duty),
});
const inPortal = (role: Role) => (role === "customer") === (portal === "customer");

async function profile(): Promise<User | undefined> {
  const id = client.userId();
  if (!id) return undefined;
  const rows = await client.rest<any[]>(`profiles?select=*&id=eq.${id}`);
  return rows[0] && toUser(rows[0]);
}

async function load(): Promise<Pick<State, "user" | "db">> {
  let user = await profile();
  if (user && (user.blocked || !inPortal(user.role))) {
    await client.signOut();
    user = undefined;
  }
  const active = user && !user.mustChangePassword;
  const admin = active && user!.role === "admin";
  // Employees only need recent and unfinished orders; customers see their whole history.
  const since = new Date(Date.now() - 31 * 86400000).toISOString();
  const recent = portal === "employee" ? `&or=(created_at.gte.${since},status.in.(placed,preparing,out_for_delivery),and(status.eq.ready,payment.eq.unpaid),and(status.eq.ready,order_type.eq.delivery))` : "";

  const [store, products, best, orders, stock, restocks, recipes, users, dumps, locations] = await Promise.all([
    client.rest<any[]>("store_settings?select=*"),
    client.rpc<any[]>("catalog", {}),
    client.rpc<any[]>("best_sellers", {}),
    active ? client.all<any>(`orders?select=*,order_lines(*)&order=created_at.desc,id${recent}`) : [],
    admin ? client.all<any>("stock_items?select=*&order=name,id") : [],
    admin ? client.rest<any[]>("restocks?select=*&order=created_at.desc&limit=100") : [],
    admin ? client.all<any>("recipe_items?select=*&order=product_id,stock_id") : [],
    admin ? client.all<any>("profiles?select=*&order=created_at,id") : [],
    // Empty rather than failing on a database without supabase/add-stock-dumps.sql.
    admin ? client.rest<any[]>("stock_dumps?select=*&order=created_at.desc&limit=100").catch(() => []) : [],
    // Same for supabase/add-delivery.sql.
    admin || (active && user!.role === "rider") ? client.rest<any[]>("rider_locations?select=*").catch(() => []) : [],
  ]);

  return {
    user,
    db: {
      store: { address: store[0]?.address ?? "", hours: store[0]?.hours ?? "", heroImage: store[0]?.hero_image ?? "", deliveryFee: Number(store[0]?.delivery_fee ?? 0) },
      products: products.map((p) => ({
        id: p.id, name: p.name, category: p.category, description: p.description, price: Number(p.price),
        image: productPhoto(p.image, p.category), active: p.active, maxQty: p.max_qty,
        recipe: (recipes as any[]).filter((r) => r.product_id === p.id).map((r) => ({ stockId: r.stock_id, qty: Number(r.qty) })),
      })),
      bestSellers: best.map((b) => b.product_id),
      orders: (orders as any[]).map((o) => ({
        id: o.id, number: o.number, channel: o.channel, customerId: o.customer_id ?? undefined, customerName: o.customer_name,
        cashierName: o.cashier_name ?? undefined, cashierId: o.cashier_id ?? undefined,
        preparedBy: o.prepared_by ?? undefined, preparedAt: o.prepared_at ?? undefined, orderType: o.order_type, total: Number(o.total), method: o.method ?? undefined,
        payment: o.payment, cashReceived: o.cash_received === null ? undefined : Number(o.cash_received), status: o.status,
        pickupAt: o.pickup_at ?? undefined, note: o.note, createdAt: o.created_at,
        address: o.delivery_address ?? undefined, contactPhone: o.delivery_phone ?? undefined,
        spot: o.delivery_lat == null ? undefined : { lat: o.delivery_lat, lng: o.delivery_lng }, deliveryFee: Number(o.delivery_fee ?? 0),
        riderId: o.rider_id ?? undefined, riderName: o.rider_name ?? undefined, riderPhone: o.rider_phone ?? undefined, offeredAt: o.offered_at ?? undefined,
        deliveredAt: o.delivered_at ?? undefined, proofPhoto: o.proof_photo ?? undefined,
        lines: o.order_lines.map((l: any) => ({ id: l.id, productId: l.product_id, name: l.name, category: l.category, price: Number(l.price), qty: l.qty })),
      })),
      stock: (stock as any[]).map((s) => ({
        id: s.id, name: s.name, unit: s.unit, qty: Number(s.qty), reorderLevel: Number(s.reorder_level), unitCost: Number(s.unit_cost), supplier: s.supplier,
      })),
      restocks: (restocks as any[]).map((r) => ({ id: r.id, stockId: r.stock_id, qty: Number(r.qty), cost: Number(r.cost), status: r.status, createdAt: r.created_at })),
      dumps: (dumps as any[]).map((d) => ({ id: d.id, stockId: d.stock_id, qty: Number(d.qty), cost: Number(d.cost), reason: d.reason, dumpedBy: d.dumped_by, createdAt: d.created_at })),
      users: (users as any[]).map(toUser),
      locations: (locations as any[]).map((l) => ({ riderId: l.rider_id, lat: l.lat, lng: l.lng, accuracy: l.accuracy, updatedAt: l.updated_at })),
    },
  };
}

/** Reloads the screen's data. An older, slower reload never overwrites a newer one. */
export async function refresh() {
  const mine = ++latest;
  try {
    const result = await load();
    if (mine === latest) set({ ready: true, loaded: true, error: "", ...result });
  } catch (error) {
    if (mine === latest) set({ ...state, ready: true, error: error instanceof Error ? error.message : "Could not reach the database." });
  }
}

/** Call once before rendering. */
export function connect(which: Portal) {
  if (!isConfigured) return;
  portal = which;
  client = createClient({ url: URL_!, key: KEY!, storageKey: `dm-auth-${which}`, storage: localStorage });
  void refresh();
  const quietly = () => { if (document.visibilityState === "visible" && client.userId()) void refresh(); };
  // Employees check more often, so new orders reach the counter and kitchen quickly.
  window.setInterval(quietly, which === "employee" ? 5000 : 15000);
  window.addEventListener("focus", quietly);
  window.addEventListener("storage", (e) => { if (e.key === `dm-auth-${which}`) void refresh(); });
}

/** Runs a change, then reloads even if it failed (stock or status may have moved). */
async function change<T>(action: () => Promise<T>): Promise<T> {
  bump(1);
  try {
    return await action();
  } finally {
    await refresh();
    bump(-1);
  }
}

const minimal = { Prefer: "return=minimal" };
type Cart = { productId: string; qty: number }[];
const items = (cart: Cart) => cart.map((i) => ({ product_id: i.productId, qty: i.qty }));

export const api = {
  signIn: (email: string, password: string) =>
    change(async () => {
      await client.signIn(email, password);
      const user = await profile();
      const refuse = async (message: string) => {
        await client.signOut();
        throw new Error(message);
      };
      if (!user || !inPortal(user.role)) return refuse("Incorrect email or password.");
      if (user.blocked) return refuse(user.role === "customer" ? "This account has been banned." : "This account is suspended. Ask your administrator.");
      return user;
    }),

  /** Returns false when Supabase wants the email confirmed first. */
  register: (input: { name: string; email: string; phone: string; password: string }) =>
    change(async () => (await client.signUp(input, true)).signedIn),

  signOut: () =>
    change(async () => {
      await client.signOut();
      // Drop private data at once, even if the reload that follows fails.
      set({ ...state, user: undefined, db: { ...EMPTY, store: state.db.store, products: state.db.products } });
    }),

  changePassword: (current: string, next: string) =>
    change(async () => {
      if (current === next) throw new Error("Choose a password different from the current one.");
      await client.signIn(state.user!.email, current).catch(() => {
        throw new Error("Current password is incorrect.");
      });
      await client.updateUser({ password: next });
    }),

  /** Returns true when a confirmation email was needed for a new address. */
  updateProfile: (input: { name: string; email: string; phone: string }) =>
    change(async () => {
      await client.rpc("update_my_profile", { p_name: input.name, p_phone: input.phone });
      const email = input.email.trim().toLowerCase();
      if (email === state.user!.email) return false;
      await client.updateUser({ email });
      return true;
    }),

  createEmployee: (input: { name: string; email: string; phone: string; password: string; role: EmployeeRole }) =>
    change(async () => {
      const { id } = await client.signUp(input, false);
      await client.rpc("promote_employee", { p_user: id, p_role: input.role });
    }),

  setBlocked: (userId: string, blocked: boolean) => change(() => client.rpc("set_account_blocked", { p_user: userId, p_blocked: blocked })),

  placeOrder: (input: { items: Cart; timing: "pickup" | "online"; method?: PayMethod; pickupAt?: string; note: string; delivery?: { address: string; phone: string; lat: number; lng: number } }) =>
    change(() => client.rpc<string>("place_online_order", {
      p_items: items(input.items), p_timing: input.timing, p_method: input.method ?? null, p_pickup_at: input.pickupAt ?? null, p_note: input.note,
      // Left out for pickup, so ordering still works on a database without supabase/add-delivery.sql.
      ...(input.delivery && {
        p_fulfilment: "delivery", p_address: input.delivery.address, p_phone: input.delivery.phone, p_lat: input.delivery.lat, p_lng: input.delivery.lng,
      }),
    })),

  /* ---------- Delivery ---------- */
  setOnDuty: (on: boolean) => change(() => client.rpc("set_on_duty", { p_on: on })),
  respondDelivery: (orderId: string, accept: boolean) => change(() => client.rpc("respond_delivery", { p_order: orderId, p_accept: accept })),
  /** Sent every few seconds while a rider is on duty, so it does not reload the screen. */
  sendLocation: (at: { lat: number; lng: number; accuracy: number }) =>
    client.rpc("update_my_location", { p_lat: at.lat, p_lng: at.lng, p_accuracy: at.accuracy }),
  /** Sends the position and photo, then closes the delivery. */
  completeDelivery: (orderId: string, photo: Blob, at: { lat: number; lng: number; accuracy: number }) =>
    change(async () => {
      const path = await client.uploadProof(`${orderId}/${crypto.randomUUID()}.jpg`, photo);
      await client.rpc("update_my_location", { p_lat: at.lat, p_lng: at.lng, p_accuracy: at.accuracy });
      await client.rpc("complete_delivery", { p_order: orderId, p_photo: path });
    }),
  proofPhoto: (path: string) => client.downloadProof(path),
  /** Where the rider of this order is, if it is on the way. */
  tracking: async (orderId: string) => {
    const rows = await client.rpc<any[]>("delivery_tracking", { p_order: orderId });
    return rows[0] ? { lat: rows[0].lat as number, lng: rows[0].lng as number, updatedAt: rows[0].updated_at as string } : undefined;
  },
  setEmployeePhone: (userId: string, phone: string) => change(() => client.rpc("set_employee_phone", { p_user: userId, p_phone: phone })),

  /** Returns the new order's id. */
  walkInOrder: (input: { items: Cart; method: PayMethod; orderType: "dine_in" | "take_out"; customerName: string; cashReceived?: number }) =>
    change(() => client.rpc<string>("create_walk_in_order", {
      p_items: items(input.items), p_method: input.method, p_order_type: input.orderType, p_customer_name: input.customerName, p_cash: input.cashReceived ?? null,
    })),

  kitchenAdvance: (orderId: string) => change(() => client.rpc("kitchen_advance", { p_order: orderId })),
  collectPayment: (orderId: string, method: PayMethod, cash?: number) =>
    change(() => client.rpc("collect_payment", { p_order: orderId, p_method: method, p_cash: cash ?? null })),
  cancelOrder: (orderId: string) => change(() => client.rpc("cancel_order", { p_order: orderId })),

  /** Every order ever, for admin trend analysis. Loaded on request, not with the 5-second refresh. */
  salesHistory: async (): Promise<Sale[]> => {
    const rows = await client.all<any>("orders?select=id,created_at,channel,method,payment,status,total,order_lines(name,category,price,qty)&order=created_at,id");
    return rows.map((o) => ({
      id: o.id, createdAt: o.created_at, channel: o.channel, method: o.method ?? undefined, payment: o.payment, status: o.status, total: Number(o.total),
      lines: o.order_lines.map((l: any) => ({ name: l.name, category: l.category, price: Number(l.price), qty: l.qty })),
    }));
  },

  saveProduct: (input: { name: string; category: string; description: string; price: number; image: string; recipe: Ingredient[] }, id?: string) =>
    change(() => client.rpc("save_product", {
      p_id: id ?? null, p_name: input.name, p_category: input.category, p_description: input.description, p_price: input.price,
      p_image: input.image, p_recipe: input.recipe.map((r) => ({ stock_id: r.stockId, qty: r.qty })),
    })),
  setProductActive: (id: string, active: boolean) => change(() => client.rest(`products?id=eq.${id}`, { method: "PATCH", body: { active }, headers: minimal })),
  removeProduct: (id: string) => change(() => client.rest(`products?id=eq.${id}`, { method: "DELETE", headers: minimal })),

  saveStockItem: (s: Omit<StockItem, "id">, id?: string) =>
    change(async () => {
      if (!s.name.trim() || !s.unit.trim()) throw new Error("Enter a name and unit.");
      await client.rest(id ? `stock_items?id=eq.${id}` : "stock_items", {
        method: id ? "PATCH" : "POST",
        headers: minimal,
        // Quantity of an existing item changes only through orders, restocks and dumps, so the history stays complete.
        body: { name: s.name.trim(), unit: s.unit.trim(), ...(id ? {} : { qty: s.qty }), reorder_level: s.reorderLevel, unit_cost: s.unitCost, supplier: s.supplier },
      }).catch((error) => {
        throw error.status === 409 ? new Error("A stock item with that name already exists.") : error;
      });
    }),
  dumpStock: (stockId: string, qty: number, reason: string) =>
    change(() => client.rpc("dump_stock", { p_stock: stockId, p_qty: qty, p_reason: reason }).catch((error) => {
      throw error.status === 404 ? new Error("Run supabase/add-stock-dumps.sql in Supabase first.") : error;
    })),
  createRestock: (stockId: string, qty: number) => change(() => client.rpc("create_restock", { p_stock: stockId, p_qty: qty })),
  closeRestock: (id: string, result: "received" | "cancelled") => change(() => client.rpc("close_restock", { p_restock: id, p_result: result })),

  saveStore: (s: StoreInfo) =>
    change(() => client.rest("store_settings?id=eq.1", { method: "PATCH", headers: minimal, body: { address: s.address, hours: s.hours, hero_image: s.heroImage, delivery_fee: s.deliveryFee } })),

  uploadPhoto: (photo: Blob) => client.upload(`${crypto.randomUUID()}.jpg`, photo),
};
