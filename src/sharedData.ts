import { useEffect, useState } from "react";

/* =====================================================================
   SHARED DATA
   Data that more than one login needs to see at the same time:
     - the staff accounts (the Admin creates them, Staff and Riders log in)
     - the deliveries (the Admin assigns riders, Riders see and update them)
     - the rider notifications (sent when the Admin assigns a rider)
   It is kept in the browser's localStorage and shared between browser tabs, so
   you can open the Admin in one tab and a Rider in another tab and watch a new
   assignment arrive live. A real database (Supabase) will replace this later.
   ===================================================================== */

export const STORE_KEYS = {
  staff: "dm.staff",
  deliveries: "dm.deliveries",
  riderNotes: "dm.riderNotes",
};

const memory = new Map<string, string>();

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key) ?? memory.get(key) ?? null;
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  const raw = JSON.stringify(value);
  memory.set(key, raw);
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    // Storage is not available (for example private mode): keep it in memory only.
  }
  window.dispatchEvent(new CustomEvent("dm-shared", { detail: key }));
}

// Like useState, but the value is saved and every open tab sees the change.
export function useSharedState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => read(key, initial));
  useEffect(() => {
    const refresh = () => setValue(read(key, initial));
    const onStorage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) refresh();
    };
    const onLocal = (e: Event) => {
      if ((e as CustomEvent).detail === key) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("dm-shared", onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("dm-shared", onLocal);
    };
  }, [key]);
  const update = (next: T | ((previous: T) => T)) => {
    const current = read(key, initial);
    write(key, typeof next === "function" ? (next as (previous: T) => T)(current) : next);
  };
  return [value, update] as const;
}

// Put a saved value back to its starting data.
export function resetShared(key: string, initial: unknown) {
  write(key, initial);
}

/* ---------- Remembered after a refresh (this browser only) ---------- */

// Where the app remembers who is signed in and what is in the cart.
// A real login (Supabase) will replace the sign-in part later.
export const SAVED_KEYS = {
  loggedIn: "dm.customer.loggedIn",
  googleOnly: "dm.customer.googleOnly",
  cart: "dm.customer.cart",
  orderItems: "dm.customer.orderItems",
  orderTotal: "dm.customer.orderTotal",
  orderType: "dm.customer.orderType",
  orderPayment: "dm.customer.orderPayment",
  orderTime: "dm.customer.orderTime",
  orderStatus: "dm.customer.orderStatus",
  admin: "dm.admin.signedIn",
  team: "dm.team.user",
  rider: "dm.rider.user",
};

export function loadSaved<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

// Works exactly like useState, but the value is kept when the page is refreshed.
export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => loadSaved(key, initial));
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage is full or blocked: the app still works, it just forgets on refresh.
    }
  }, [key, value]);
  return [value, setValue] as const;
}

export const timeNow = () =>
  new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/* ---------- Staff accounts: [name, role, status, email] ---------- */

export const staffSeed: string[][] = [
  ["Alex Rivera", "Admin / Owner", "Active", "alex@dailymoods.ph"],
  ["Mika Cruz", "Staff", "Active", "mika@dailymoods.ph"],
  ["Jon Reyes", "Staff", "Active", "jon@dailymoods.ph"],
  ["Marco Reyes", "Delivery Rider", "Active", "marco@dailymoods.ph"],
  ["Nico Ramos", "Delivery Rider", "Active", "nico@dailymoods.ph"],
  ["Lea Ramos", "Staff", "Inactive", "lea@dailymoods.ph"],
];

/* ---------- Deliveries ---------- */

export type DeliveryStatus = "Ready" | "Out for Delivery" | "Delivered";

export type Delivery = {
  id: string;
  customer: string;
  phone: string;
  address: string;
  items: string;
  total: number; // order total in pesos (what the customer pays)
  fee: number; // delivery fee in pesos
  payment: "GCash (paid)" | "Cash on delivery";
  status: DeliveryStatus;
  rider: string; // "" = not assigned yet
  assignedAt: string;
  deliveredAt: string;
};

export const deliveriesSeed: Delivery[] = [
  {
    id: "DM-1046",
    customer: "Carlo Lim",
    phone: "0917 555 0142",
    address: "88 Rizal Blvd., Brgy. Tagapo, Sta. Rosa",
    items: "2× Crispy Chicken Rice, 1× Fresh Orange Fizz",
    total: 446,
    fee: 49,
    payment: "Cash on delivery",
    status: "Ready",
    rider: "",
    assignedAt: "",
    deliveredAt: "",
  },
  {
    id: "DM-1049",
    customer: "Ana Villanueva",
    phone: "0918 220 7731",
    address: "Blk 4 Lot 12, Greenfield Ave., Sta. Rosa",
    items: "1× Mood Booster Burger, 1× Coke Float",
    total: 317,
    fee: 49,
    payment: "GCash (paid)",
    status: "Ready",
    rider: "",
    assignedAt: "",
    deliveredAt: "",
  },
  {
    id: "DM-1050",
    customer: "Ramon Dizon",
    phone: "0927 884 1156",
    address: "22 Mabini St., Brgy. Pulong Sta. Cruz",
    items: "3× Brown Sugar Milk Tea",
    total: 376,
    fee: 49,
    payment: "Cash on delivery",
    status: "Ready",
    rider: "",
    assignedAt: "",
    deliveredAt: "",
  },
  {
    id: "DM-1043",
    customer: "Bea Cruz",
    phone: "0915 340 9902",
    address: "Nuvali, Sta. Rosa, Laguna",
    items: "1× Sunshine Club Sandwich, 2× Classic Milk Tea",
    total: 396,
    fee: 69,
    payment: "GCash (paid)",
    status: "Out for Delivery",
    rider: "Marco Reyes",
    assignedAt: "9:58 AM",
    deliveredAt: "",
  },
  {
    id: "DM-1039",
    customer: "Joel Tan",
    phone: "0919 612 4478",
    address: "Brgy. Balibago, Sta. Rosa",
    items: "2× Classic Cheeseburger",
    total: 327,
    fee: 49,
    payment: "Cash on delivery",
    status: "Delivered",
    rider: "Nico Ramos",
    assignedAt: "9:12 AM",
    deliveredAt: "9:41 AM",
  },
];

/* ---------- Rider notifications ---------- */

export type RiderNote = {
  id: number;
  rider: string;
  orderId: string;
  text: string;
  time: string;
  read: boolean;
};

export const riderNotesSeed: RiderNote[] = [];
