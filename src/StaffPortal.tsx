import { FormEvent, Fragment, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import SalesPage from "./SalesPage";
import { drinkArt } from "./drinkArt";
import { RiderBell, RiderDeliveries, useRiderAlerts } from "./RiderDeliveries";
import {
  Delivery,
  RiderNote,
  STORE_KEYS,
  deliveriesSeed,
  resetShared,
  riderNotesSeed,
  staffSeed,
  timeNow,
  useSharedState,
} from "./sharedData";

type Role = "Admin / Owner" | "Staff" | "Delivery Rider";
type Module =
  | "Dashboard"
  | "Orders"
  | "POS"
  | "Kitchen Queue"
  | "Deliveries"
  | "Menu"
  | "Promos"
  | "Recipes"
  | "Inventory"
  | "Suppliers"
  | "Customers"
  | "Sales"
  | "Reports"
  | "Staff & Roles"
  | "Settings";

// A promo card shown in "Today's promos" on the customer Home page.
export type Promo = {
  id: number;
  label: string; // small heading, e.g. WEEKDAY TREAT
  title: string; // big text (Enter makes a new line)
  details: string; // small line under the title
  button: string; // button text
  photo: string; // picture address
  style: "mustard" | "cream";
  active: boolean; // shown on the Home page or not
};
export type PhotoOption = { label: string; src: string };

// Each staff module has its own web address, e.g. /staff/orders
const MODULE_SLUGS: Record<Module, string> = {
  Dashboard: "dashboard",
  Orders: "orders",
  POS: "pos",
  "Kitchen Queue": "kitchen-queue",
  Deliveries: "deliveries",
  Menu: "menu",
  Promos: "promos",
  Recipes: "recipes",
  Inventory: "inventory",
  Suppliers: "suppliers",
  Customers: "customers",
  Sales: "sales",
  Reports: "reports",
  "Staff & Roles": "staff-roles",
  Settings: "settings",
};
function moduleFromPath(pathname: string): Module | null {
  const slug = pathname.replace(/\/+$/, "").split("/")[2];
  return (Object.keys(MODULE_SLUGS) as Module[]).find((m) => MODULE_SLUGS[m] === slug) ?? null;
}

type Order = {
  id: string;
  customer: string;
  channel: "Walk-in" | "Online";
  type: string;
  items: string;
  total: number;
  payment: string;
  paymentStatus: string;
  status: string;
  time: string;
  address?: string;
};

type KitchenOrder = {
  id: string;
  channel: "Walk-in" | "Online";
  type: string;
  items: { name: string; qty: number; note?: string }[];
  elapsed: number;
  status: "New" | "Preparing" | "Ready";
};

type InventoryItem = {
  id: number;
  name: string;
  category: "Ingredient" | "Packaging";
  unit: string;
  stock: number;
  reorder: number;
  supplier: string;
  cost: number;
  expiry: string;
};

const food = {
  burger:
    "https://images.unsplash.com/photo-1648775170273-dcbe48fb12a0?auto=format&fit=crop&w=500&q=80",
  rice: "https://images.unsplash.com/photo-1679279726946-a158b8bcaa23?auto=format&fit=crop&w=500&q=80",
  sandwich:
    "https://images.unsplash.com/photo-1709689156424-16fe0e05b47b?auto=format&fit=crop&w=500&q=80",
  drink:
    "https://images.unsplash.com/photo-1602748707705-d886a98bbfc0?auto=format&fit=crop&w=500&q=80",
};

const allModules: Module[] = [
  "Dashboard",
  "Orders",
  "POS",
  "Kitchen Queue",
  "Deliveries",
  "Menu",
  "Promos",
  "Recipes",
  "Inventory",
  "Suppliers",
  "Customers",
  "Sales",
  "Reports",
  "Staff & Roles",
  "Settings",
];

const access: Record<Role, Module[]> = {
  "Admin / Owner": allModules,
  Staff: ["POS", "Kitchen Queue"],
  "Delivery Rider": ["Deliveries"],
};

const orders: Order[] = [
  {
    id: "DM-1048",
    customer: "Maria Jose",
    channel: "Online",
    type: "Pickup",
    items: "2 items",
    total: 317,
    payment: "GCash",
    paymentStatus: "Pending Verification",
    status: "Pending",
    time: "10:42 AM",
  },
  {
    id: "DM-1047",
    customer: "Walk-in Guest",
    channel: "Walk-in",
    type: "Dine-in",
    items: "3 items",
    total: 427,
    payment: "Cash",
    paymentStatus: "Paid",
    status: "Preparing",
    time: "10:36 AM",
  },
  {
    id: "DM-1046",
    customer: "Carlo Lim",
    channel: "Online",
    type: "Delivery",
    items: "4 items",
    total: 596,
    payment: "GCash",
    paymentStatus: "Paid",
    status: "Accepted",
    time: "10:28 AM",
    address: "88 Rizal Blvd., Brgy. Tagapo, Sta. Rosa",
  },
  {
    id: "DM-1045",
    customer: "Walk-in Guest",
    channel: "Walk-in",
    type: "Takeout",
    items: "1 item",
    total: 189,
    payment: "Cash",
    paymentStatus: "Unpaid",
    status: "Ready",
    time: "10:17 AM",
  },
  {
    id: "DM-1044",
    customer: "Ana Santos",
    channel: "Online",
    type: "Delivery",
    items: "2 items",
    total: 287,
    payment: "GCash",
    paymentStatus: "Refunded",
    status: "Cancelled",
    time: "9:55 AM",
    address: "Nuvali, Sta. Rosa, Laguna",
  },
];

const menuSeed = [
  { id: 1, name: "Mood Booster Burger", category: "Burgers", price: 189, image: food.burger },
  { id: 2, name: "Crispy Chicken Rice", category: "Rice Meals", price: 159, image: food.rice },
  {
    id: 3,
    name: "Sunshine Club Sandwich",
    category: "Sandwiches",
    price: 149,
    image: food.sandwich,
  },
  { id: 4, name: "Fresh Orange Fizz", category: "Drinks", price: 79, image: food.drink },
  { id: 5, name: "Classic Milk Tea", category: "Drinks", price: 89, image: drinkArt.classicMilkTea },
  {
    id: 6,
    name: "Brown Sugar Milk Tea",
    category: "Drinks",
    price: 109,
    image: drinkArt.brownSugarMilkTea,
  },
  {
    id: 7,
    name: "Iced Caramel Macchiato",
    category: "Drinks",
    price: 129,
    image: drinkArt.icedCaramelMacchiato,
  },
  { id: 8, name: "Iced Americano", category: "Drinks", price: 89, image: drinkArt.icedAmericano },
  { id: 9, name: "Coke Float", category: "Drinks", price: 79, image: drinkArt.cokeFloat },
  { id: 10, name: "Lemon Iced Tea", category: "Drinks", price: 69, image: drinkArt.lemonIcedTea },
  {
    id: 11,
    name: "Strawberry Milkshake",
    category: "Drinks",
    price: 119,
    image: drinkArt.strawberryMilkshake,
  },
  { id: 12, name: "Mocha Frappe", category: "Drinks", price: 129, image: drinkArt.mochaFrappe },
];

const inventorySeed: InventoryItem[] = [
  {
    id: 1,
    name: "Beef patties",
    category: "Ingredient",
    unit: "pcs",
    stock: 8,
    reorder: 20,
    supplier: "South Meat Supply",
    cost: 48,
    expiry: "2025-05-26",
  },
  {
    id: 2,
    name: "Chicken fillets",
    category: "Ingredient",
    unit: "pcs",
    stock: 34,
    reorder: 20,
    supplier: "South Meat Supply",
    cost: 42,
    expiry: "2025-05-27",
  },
  {
    id: 3,
    name: "Burger buns",
    category: "Ingredient",
    unit: "pcs",
    stock: 12,
    reorder: 24,
    supplier: "Bakehouse Buns Co.",
    cost: 12,
    expiry: "2025-05-24",
  },
  {
    id: 4,
    name: "Sandwich bread",
    category: "Ingredient",
    unit: "slices",
    stock: 42,
    reorder: 30,
    supplier: "Bakehouse Buns Co.",
    cost: 6,
    expiry: "2025-05-25",
  },
  {
    id: 5,
    name: "Lettuce",
    category: "Ingredient",
    unit: "g",
    stock: 680,
    reorder: 500,
    supplier: "Laguna Fresh Produce",
    cost: 0.18,
    expiry: "2025-05-24",
  },
  {
    id: 6,
    name: "Tomatoes",
    category: "Ingredient",
    unit: "pcs",
    stock: 18,
    reorder: 12,
    supplier: "Laguna Fresh Produce",
    cost: 9,
    expiry: "2025-05-25",
  },
  {
    id: 7,
    name: "Onions",
    category: "Ingredient",
    unit: "pcs",
    stock: 20,
    reorder: 10,
    supplier: "Laguna Fresh Produce",
    cost: 7,
    expiry: "2025-05-30",
  },
  {
    id: 8,
    name: "Cheese slices",
    category: "Ingredient",
    unit: "slices",
    stock: 10,
    reorder: 24,
    supplier: "Dairy Best Trading",
    cost: 11,
    expiry: "2025-06-10",
  },
  {
    id: 9,
    name: "Butter",
    category: "Ingredient",
    unit: "g",
    stock: 900,
    reorder: 400,
    supplier: "Dairy Best Trading",
    cost: 0.32,
    expiry: "2025-06-12",
  },
  {
    id: 10,
    name: "House sauce",
    category: "Ingredient",
    unit: "ml",
    stock: 1200,
    reorder: 600,
    supplier: "Kitchen Prep",
    cost: 0.22,
    expiry: "2025-05-29",
  },
  {
    id: 11,
    name: "Jasmine rice",
    category: "Ingredient",
    unit: "kg",
    stock: 14,
    reorder: 8,
    supplier: "Golden Grain Supply",
    cost: 64,
    expiry: "2025-10-01",
  },
  {
    id: 12,
    name: "Tea",
    category: "Ingredient",
    unit: "bags",
    stock: 55,
    reorder: 30,
    supplier: "Beverage Hub",
    cost: 8,
    expiry: "2026-01-15",
  },
  {
    id: 13,
    name: "Oranges",
    category: "Ingredient",
    unit: "pcs",
    stock: 22,
    reorder: 15,
    supplier: "Laguna Fresh Produce",
    cost: 14,
    expiry: "2025-05-25",
  },
  {
    id: 14,
    name: "Cooking oil",
    category: "Ingredient",
    unit: "L",
    stock: 6,
    reorder: 5,
    supplier: "Kitchen Essentials",
    cost: 92,
    expiry: "2025-12-01",
  },
  {
    id: 15,
    name: "Drink cups",
    category: "Packaging",
    unit: "pcs",
    stock: 88,
    reorder: 50,
    supplier: "PackRight",
    cost: 4,
    expiry: "—",
  },
  {
    id: 16,
    name: "Food boxes",
    category: "Packaging",
    unit: "pcs",
    stock: 16,
    reorder: 40,
    supplier: "PackRight",
    cost: 9,
    expiry: "—",
  },
  {
    id: 17,
    name: "Paper bags",
    category: "Packaging",
    unit: "pcs",
    stock: 60,
    reorder: 40,
    supplier: "PackRight",
    cost: 5,
    expiry: "—",
  },
  {
    id: 18,
    name: "Black tea leaves",
    category: "Ingredient",
    unit: "g",
    stock: 1800,
    reorder: 800,
    supplier: "Beverage Hub",
    cost: 0.9,
    expiry: "2025-09-30",
  },
  {
    id: 19,
    name: "Fresh milk",
    category: "Ingredient",
    unit: "L",
    stock: 24,
    reorder: 10,
    supplier: "Dairy Best Trading",
    cost: 85,
    expiry: "2025-06-02",
  },
  {
    id: 20,
    name: "Tapioca pearls",
    category: "Ingredient",
    unit: "g",
    stock: 4200,
    reorder: 1500,
    supplier: "Beverage Hub",
    cost: 0.35,
    expiry: "2025-07-15",
  },
  {
    id: 21,
    name: "Brown sugar syrup",
    category: "Ingredient",
    unit: "ml",
    stock: 5200,
    reorder: 2000,
    supplier: "Beverage Hub",
    cost: 0.25,
    expiry: "2025-08-30",
  },
  {
    id: 22,
    name: "Coffee beans",
    category: "Ingredient",
    unit: "g",
    stock: 2600,
    reorder: 1000,
    supplier: "Beverage Hub",
    cost: 1.1,
    expiry: "2025-09-12",
  },
  {
    id: 23,
    name: "Caramel syrup",
    category: "Ingredient",
    unit: "ml",
    stock: 1800,
    reorder: 600,
    supplier: "Beverage Hub",
    cost: 0.45,
    expiry: "2025-08-20",
  },
  {
    id: 24,
    name: "Chocolate syrup",
    category: "Ingredient",
    unit: "ml",
    stock: 1700,
    reorder: 600,
    supplier: "Beverage Hub",
    cost: 0.4,
    expiry: "2025-08-20",
  },
  {
    id: 25,
    name: "Cola",
    category: "Ingredient",
    unit: "L",
    stock: 36,
    reorder: 15,
    supplier: "Beverage Hub",
    cost: 70,
    expiry: "2025-07-30",
  },
  {
    id: 26,
    name: "Vanilla ice cream",
    category: "Ingredient",
    unit: "g",
    stock: 5400,
    reorder: 2000,
    supplier: "Dairy Best Trading",
    cost: 0.28,
    expiry: "2025-06-28",
  },
  {
    id: 27,
    name: "Whipped cream",
    category: "Ingredient",
    unit: "g",
    stock: 1200,
    reorder: 500,
    supplier: "Dairy Best Trading",
    cost: 0.5,
    expiry: "2025-06-05",
  },
  {
    id: 28,
    name: "Strawberry puree",
    category: "Ingredient",
    unit: "ml",
    stock: 2400,
    reorder: 800,
    supplier: "Laguna Fresh Produce",
    cost: 0.3,
    expiry: "2025-06-20",
  },
  {
    id: 29,
    name: "Lemons",
    category: "Ingredient",
    unit: "pcs",
    stock: 60,
    reorder: 20,
    supplier: "Laguna Fresh Produce",
    cost: 8,
    expiry: "2025-06-06",
  },
  {
    id: 30,
    name: "Ice",
    category: "Ingredient",
    unit: "kg",
    stock: 40,
    reorder: 15,
    supplier: "Beverage Hub",
    cost: 25,
    expiry: "—",
  },
  {
    id: 31,
    name: "Straws",
    category: "Packaging",
    unit: "pcs",
    stock: 420,
    reorder: 150,
    supplier: "PackRight",
    cost: 0.8,
    expiry: "—",
  },
];

function Glyph({ name }: { name: string }) {
  const symbols: Record<string, string> = {
    Dashboard: "▦",
    Orders: "▤",
    POS: "▣",
    "Kitchen Queue": "◫",
    Deliveries: "◇",
    Menu: "☷",
    Promos: "✦",
    Recipes: "▧",
    Inventory: "□",
    Suppliers: "⌂",
    Customers: "○",
    Sales: "◔",
    Reports: "⌁",
    "Staff & Roles": "◎",
    Settings: "⚙",
  };
  return (
    <span className="sp-glyph" aria-hidden>
      {symbols[name] || "•"}
    </span>
  );
}

function money(value: number) {
  return `₱${value.toLocaleString()}`;
}

function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={`sp-badge ${tone}`}>{children}</span>;
}

function Toggle({
  value,
  onChange,
  label,
}: {
  value: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button className={`sp-toggle ${value ? "on" : ""}`} onClick={onChange} aria-label={label}>
      <span />
    </button>
  );
}

function PageTitle({
  eyebrow,
  title,
  text,
  action,
}: {
  eyebrow: string;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="sp-page-title">
      <div>
        <span>{eyebrow}</span>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {action}
    </div>
  );
}

function Dashboard({ open }: { open: (module: Module) => void }) {
  const stats = [
    ["Today's Sales", "₱18,420", "+12.5% vs yesterday", "sales"],
    ["Orders Today", "86", "62 walk-in · 24 online", "orders"],
    ["Pending Online", "2", "Needs your action", "alert"],
    ["Low Stock", "5", "Ingredients below threshold", "stock"],
  ];
  const days = [
    ["Mon", 45, 24],
    ["Tue", 58, 32],
    ["Wed", 48, 40],
    ["Thu", 72, 46],
    ["Fri", 82, 55],
    ["Sat", 95, 68],
    ["Sun", 67, 43],
  ];
  return (
    <>
      <PageTitle
        eyebrow="OVERVIEW"
        title="Good morning, Alex"
        text="Here’s what’s happening at Daily Moods today."
        action={
          <button className="sp-primary" onClick={() => open("POS")}>
            + New walk-in order
          </button>
        }
      />
      <div className="sp-stats">
        {stats.map(([label, value, detail, tone]) => (
          <article className={`sp-stat ${tone}`} key={label}>
            <div>
              <span>{label}</span>
              <b>{value}</b>
              <small>{detail}</small>
            </div>
            <i>{tone === "sales" ? "₱" : tone === "orders" ? "↗" : tone === "alert" ? "!" : "↓"}</i>
          </article>
        ))}
      </div>
      <div className="sp-grid-2">
        <section className="sp-card sp-chart-card">
          <div className="sp-card-head">
            <div>
              <h2>Sales this week</h2>
              <p>Walk-in vs online revenue</p>
            </div>
            <b>₱96,580</b>
          </div>
          <div className="sp-legend">
            <span>
              <i className="orange" />
              Walk-in
            </span>
            <span>
              <i className="peach" />
              Online
            </span>
          </div>
          <div className="sp-bar-chart">
            {days.map(([day, walkin, online]) => (
              <div key={day as string}>
                <div>
                  <i style={{ height: `${walkin}%` }} />
                  <i style={{ height: `${online}%` }} />
                </div>
                <span>{day}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="sp-card sp-chart-card">
          <div className="sp-card-head">
            <div>
              <h2>Sales by category</h2>
              <p>Today’s category mix</p>
            </div>
          </div>
          <div className="sp-donut-wrap">
            <div className="sp-donut">
              <span>
                <b>₱18.4k</b>
                <small>Total sales</small>
              </span>
            </div>
            <div className="sp-category-legend">
              {[
                ["Burgers", "38%", "a"],
                ["Rice Meals", "31%", "b"],
                ["Sandwiches", "19%", "c"],
                ["Drinks", "12%", "d"],
              ].map(([name, value, cls]) => (
                <span key={name}>
                  <i className={cls} />
                  <b>{name}</b>
                  <small>{value}</small>
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>
      <div className="sp-grid-3">
        <section className="sp-card">
          <div className="sp-card-head">
            <div>
              <h2>Recent orders</h2>
              <p>Latest transactions</p>
            </div>
            <button onClick={() => open("Orders")}>View all</button>
          </div>
          <div className="sp-mini-list">
            {orders.slice(0, 4).map((order) => (
              <div key={order.id}>
                <span>
                  <b>#{order.id}</b>
                  <small>
                    {order.customer} · {order.time}
                  </small>
                </span>
                <span>
                  <b>{money(order.total)}</b>
                  <Badge tone={order.status === "Pending" ? "warning" : "success"}>
                    {order.status}
                  </Badge>
                </span>
              </div>
            ))}
          </div>
        </section>
        <section className="sp-card">
          <div className="sp-card-head">
            <div>
              <h2>Best sellers</h2>
              <p>Top items today</p>
            </div>
          </div>
          <div className="sp-best-list">
            {menuSeed.slice(0, 3).map((item, index) => (
              <div key={item.id}>
                <b>{index + 1}</b>
                <img src={item.image} alt="" />
                <span>
                  <strong>{item.name}</strong>
                  <small>{24 - index * 4} sold</small>
                </span>
                <em>{money((24 - index * 4) * item.price)}</em>
              </div>
            ))}
          </div>
        </section>
        <section className="sp-card">
          <div className="sp-card-head">
            <div>
              <h2>Low stock</h2>
              <p>Needs attention</p>
            </div>
            <button onClick={() => open("Inventory")}>Inventory</button>
          </div>
          <div className="sp-stock-list">
            {[
              ["Burger buns", "8 pcs", "20 pcs"],
              ["Chicken breast", "1.2 kg", "3 kg"],
              ["Cheddar cheese", "10 slices", "24 slices"],
              ["Orange syrup", "0.6 L", "1.5 L"],
            ].map(([name, left, reorder]) => (
              <div key={name}>
                <span>
                  <b>{name}</b>
                  <small>Reorder at {reorder}</small>
                </span>
                <Badge tone="danger">{left} left</Badge>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

function OrdersModule({
  liveStatus,
  liveOrderType,
  onLiveStatusChange,
}: {
  liveStatus: string;
  liveOrderType: "Pickup" | "Delivery";
  onLiveStatusChange: (status: string) => void;
}) {
  const [channel, setChannel] = useState("All channels");
  const [status, setStatus] = useState("All statuses");
  const [selected, setSelected] = useState<Order | null>(null);
  const [localOrders, setLocalOrders] = useState(orders);
  const [rejecting, setRejecting] = useState(false);
  const [cancel, setCancel] = useState(false);
  const displayOrders = localOrders.map((order) =>
    order.id === "DM-1048" ? { ...order, status: liveStatus, type: liveOrderType } : order,
  );
  const filtered = displayOrders.filter(
    (order) =>
      (channel === "All channels" || order.channel === channel) &&
      (status === "All statuses" || order.status === status),
  );
  const update = (next: string) => {
    if (!selected) return;
    if (selected.id === "DM-1048") onLiveStatusChange(next);
    setLocalOrders((items) =>
      items.map((item) => (item.id === selected.id ? { ...item, status: next } : item)),
    );
    setSelected({ ...selected, status: next });
  };
  return (
    <>
      <PageTitle
        eyebrow="OPERATIONS"
        title="Orders"
        text="Manage walk-in and online orders in one place."
      />
      <button
        className="sp-alert-banner"
        onClick={() => {
          setChannel("Online");
          setStatus("Pending");
        }}
      >
        <span>
          <b>2 new online orders need action</b>
          <small>Review and accept or reject them as soon as possible.</small>
        </span>
        <strong>Review orders →</strong>
      </button>
      <div className="sp-toolbar">
        <label>
          <span>Channel</span>
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option>All channels</option>
            <option>Walk-in</option>
            <option>Online</option>
          </select>
        </label>
        <label>
          <span>Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option>All statuses</option>
            {[
              "Pending",
              "Accepted",
              "Preparing",
              "Ready",
              "Ready for Pickup",
              "Out for Delivery",
              "Completed",
              "Rejected",
              "Cancelled",
            ].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Date</span>
          <input type="date" defaultValue="2025-05-22" />
        </label>
        <div className="sp-search">
          ⌕ <input placeholder="Search order or customer" />
        </div>
      </div>
      <section className="sp-card sp-table-card">
        <div className="sp-table-scroll">
          <table className="sp-table orders-table">
            <thead>
              <tr>
                {[
                  "Order #",
                  "Customer",
                  "Channel",
                  "Order Type",
                  "Items",
                  "Total",
                  "Payment",
                  "Payment Status",
                  "Order Status",
                  "Time",
                ].map((head) => (
                  <th key={head}>{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((order) => (
                <tr key={order.id} onClick={() => setSelected(order)}>
                  <td>
                    <b>#{order.id}</b>
                  </td>
                  <td>{order.customer}</td>
                  <td>
                    <Badge tone={order.channel === "Online" ? "info" : "neutral"}>
                      {order.channel}
                    </Badge>
                  </td>
                  <td>{order.type}</td>
                  <td>{order.items}</td>
                  <td>
                    <b>{money(order.total)}</b>
                  </td>
                  <td>{order.payment}</td>
                  <td>
                    <Badge
                      tone={
                        order.paymentStatus === "Paid"
                          ? "success"
                          : order.paymentStatus === "Refunded"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {order.paymentStatus}
                    </Badge>
                  </td>
                  <td>
                    <Badge
                      tone={
                        order.status === "Completed"
                          ? "success"
                          : order.status === "Cancelled"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {order.status}
                    </Badge>
                  </td>
                  <td>{order.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <div className="sp-empty">
            <b>No matching orders</b>
            <p>Try changing one of the filters.</p>
          </div>
        )}
      </section>
      {selected && (
        <div
          className="sp-drawer-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          <aside className="sp-order-drawer">
            <div className="sp-drawer-head">
              <div>
                <span>ORDER #{selected.id}</span>
                <h2>{selected.customer}</h2>
              </div>
              <button onClick={() => setSelected(null)}>×</button>
            </div>
            <div className="sp-drawer-status">
              <Badge tone={selected.channel === "Online" ? "info" : "neutral"}>
                {selected.channel}
              </Badge>
              <Badge tone="warning">{selected.status}</Badge>
              <Badge tone={selected.paymentStatus === "Paid" ? "success" : "warning"}>
                {selected.paymentStatus}
              </Badge>
            </div>
            <section>
              <h3>Order items</h3>
              <div className="sp-line-item">
                <img src={food.burger} alt="" />
                <span>
                  <b>1× Mood Booster Burger</b>
                  <small>Large · Extra cheese</small>
                </span>
                <strong>₱254</strong>
              </div>
              <div className="sp-line-item">
                <img src={food.drink} alt="" />
                <span>
                  <b>1× Fresh Orange Fizz</b>
                  <small>Regular</small>
                </span>
                <strong>₱79</strong>
              </div>
              <div className="sp-total-line">
                <span>Total</span>
                <b>{money(selected.total)}</b>
              </div>
            </section>
            <section>
              <h3>Order notes</h3>
              <p className="sp-note">No onions on the burger, please. Sauce on the side.</p>
            </section>
            <section>
              <h3>Customer information</h3>
              <div className="sp-info-lines">
                <span>
                  <small>Name</small>
                  <b>{selected.customer}</b>
                </span>
                <span>
                  <small>Mobile</small>
                  <b>+63 917 123 4567</b>
                </span>
                {selected.address && (
                  <span>
                    <small>Delivery address</small>
                    <b>{selected.address}</b>
                  </span>
                )}
              </div>
            </section>
            {selected.payment === "GCash" && selected.paymentStatus === "Pending Verification" && (
              <section className="sp-proof">
                <div>
                  <h3>GCash proof</h3>
                  <Badge tone="warning">Review required</Badge>
                </div>
                <div className="sp-proof-image">
                  GCash receipt
                  <br />
                  <b>₱{selected.total}</b>
                </div>
                <button
                  className="sp-primary"
                  onClick={() => {
                    setSelected({ ...selected, paymentStatus: "Paid" });
                    setLocalOrders((list) =>
                      list.map((item) =>
                        item.id === selected.id ? { ...item, paymentStatus: "Paid" } : item,
                      ),
                    );
                  }}
                >
                  Verify Payment
                </button>
              </section>
            )}
            <div className="sp-drawer-actions">
              {selected.status === "Pending" && (
                <>
                  <button className="sp-primary" onClick={() => update("Accepted")}>
                    Accept Order
                  </button>
                  <button className="sp-danger-outline" onClick={() => setRejecting(true)}>
                    Reject
                  </button>
                </>
              )}
              {selected.status === "Accepted" && (
                <button className="sp-primary" onClick={() => update("Preparing")}>
                  Mark Preparing
                </button>
              )}
              {selected.status === "Preparing" && (
                <button
                  className="sp-primary"
                  onClick={() =>
                    update(
                      selected.channel === "Online" && selected.type === "Pickup"
                        ? "Ready for Pickup"
                        : "Ready",
                    )
                  }
                >
                  Mark Ready
                </button>
              )}
              {selected.status === "Ready" && selected.type === "Delivery" && (
                <button className="sp-primary" onClick={() => update("Out for Delivery")}>
                  Assign Rider
                </button>
              )}
              {["Ready", "Ready for Pickup", "Out for Delivery"].includes(selected.status) && (
                <button className="sp-primary" onClick={() => update("Completed")}>
                  Mark Completed
                </button>
              )}
              {!["Completed", "Cancelled", "Rejected"].includes(selected.status) && (
                <button className="sp-secondary" onClick={() => setCancel(true)}>
                  Cancel order
                </button>
              )}
              <button className="sp-secondary" onClick={() => window.print()}>
                Print Receipt
              </button>
            </div>
          </aside>
        </div>
      )}
      {rejecting && (
        <ConfirmDialog
          title="Reject online order?"
          text="Choose a reason before notifying the customer."
          confirm="Reject order"
          onClose={() => setRejecting(false)}
          onConfirm={() => {
            update("Rejected");
            setRejecting(false);
          }}
          select
        />
      )}
      {cancel && (
        <ConfirmDialog
          title="Cancel this order?"
          text="This action will notify the customer and stop preparation."
          confirm="Cancel order"
          onClose={() => setCancel(false)}
          onConfirm={() => {
            update("Cancelled");
            setCancel(false);
          }}
        />
      )}
    </>
  );
}

function ConfirmDialog({
  title,
  text,
  confirm,
  onClose,
  onConfirm,
  select,
}: {
  title: string;
  text: string;
  confirm: string;
  onClose: () => void;
  onConfirm: () => void;
  select?: boolean;
}) {
  return (
    <div className="sp-modal-backdrop">
      <div className="sp-modal sp-confirm">
        <span className="sp-modal-icon">!</span>
        <h2>{title}</h2>
        <p>{text}</p>
        {select && (
          <label>
            <span>Reason</span>
            <select>
              <option>Item unavailable</option>
              <option>Store is too busy</option>
              <option>Outside delivery area</option>
              <option>Other</option>
            </select>
          </label>
        )}
        <div>
          <button className="sp-secondary" onClick={onClose}>
            Go back
          </button>
          <button className="sp-danger" onClick={onConfirm}>
            {confirm}
          </button>
        </div>
      </div>
    </div>
  );
}

function MenuModule({ autoSoldOut }: { autoSoldOut: boolean }) {
  const [items, setItems] = useState(
    menuSeed.map((item) => ({ ...item, available: true, soldOut: false })),
  );
  const [form, setForm] = useState<number | "new" | null>(null);
  const toggle = (id: number, field: "available" | "soldOut") =>
    setItems((list) =>
      list.map((item) => (item.id === id ? { ...item, [field]: !item[field] } : item)),
    );
  return (
    <>
      <PageTitle
        eyebrow="CATALOG"
        title="Menu management"
        text="Manage products, prices, availability, variants, and recipes."
        action={
          <button className="sp-primary" onClick={() => setForm("new")}>
            + Add menu item
          </button>
        }
      />
      <div className="sp-toolbar">
        <div className="sp-search">
          ⌕ <input placeholder="Search menu items" />
        </div>
        <label>
          <span>Category</span>
          <select>
            <option>All categories</option>
            <option>Burgers</option>
            <option>Rice Meals</option>
            <option>Sandwiches</option>
            <option>Drinks</option>
          </select>
        </label>
      </div>
      <section className="sp-card sp-table-card">
        <div className="sp-table-scroll">
          <table className="sp-table menu-admin-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>Price</th>
                <th>Available</th>
                <th>Sold Out Today</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="sp-product-cell">
                      <img src={item.image} alt="" />
                      <span>
                        <b>{item.name}</b>
                        <small>Made fresh when ordered</small>
                      </span>
                    </div>
                  </td>
                  <td>{item.category}</td>
                  <td>
                    <b>{money(item.price)}</b>
                  </td>
                  <td>
                    <Toggle
                      value={item.available}
                      onChange={() => toggle(item.id, "available")}
                      label="Toggle availability"
                    />
                  </td>
                  <td>
                    <Toggle
                      value={item.soldOut || (autoSoldOut && item.id === 1)}
                      onChange={() => toggle(item.id, "soldOut")}
                      label="Toggle sold out"
                    />
                  </td>
                  <td>
                    <button className="sp-table-action" onClick={() => setForm(item.id)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {form !== null && (
        <MenuItemForm
          editing={form !== "new"}
          close={() => setForm(null)}
          onSave={(value) => {
            if (form === "new") {
              setItems((list) => [
                ...list,
                {
                  id: Math.max(...list.map((item) => item.id)) + 1,
                  ...value,
                  image: food.burger,
                  available: true,
                  soldOut: false,
                },
              ]);
            } else {
              setItems((list) =>
                list.map((item) => (item.id === form ? { ...item, ...value } : item)),
              );
            }
            setForm(null);
          }}
        />
      )}
    </>
  );
}

function MenuItemForm({
  editing,
  close,
  onSave,
}: {
  editing: boolean;
  close: () => void;
  onSave: (value: { name: string; category: string; price: number }) => void;
}) {
  const [name, setName] = useState(editing ? "Mood Booster Burger" : "");
  const [category, setCategory] = useState("Burgers");
  const [price, setPrice] = useState(editing ? 189 : 0);
  const [variants, setVariants] = useState(editing ? ["Regular", "Large"] : ["Regular"]);
  const [addons, setAddons] = useState(editing ? ["Extra cheese"] : []);
  return (
    <div className="sp-modal-backdrop">
      <form
        className="sp-modal sp-item-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ name, category, price });
        }}
      >
        <div className="sp-modal-head">
          <div>
            <span>MENU ITEM</span>
            <h2>{editing ? "Edit menu item" : "Add menu item"}</h2>
          </div>
          <button type="button" onClick={close}>
            ×
          </button>
        </div>
        <div className="sp-form-grid">
          <label className="sp-photo-upload">
            <input type="file" accept="image/*" />
            <span>＋</span>
            <b>Upload food photo</b>
            <small>JPG or PNG</small>
          </label>
          <div className="sp-fields">
            <div className="sp-form-row">
              <label>
                <span>Item name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} required />
              </label>
              <label>
                <span>Category</span>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option>Burgers</option>
                  <option>Rice Meals</option>
                  <option>Sandwiches</option>
                  <option>Drinks</option>
                </select>
              </label>
            </div>
            <label>
              <span>Description</span>
              <textarea
                defaultValue={
                  editing ? "Double smashed beef, cheddar, pickles, and our mood sauce." : ""
                }
              />
            </label>
            <div className="sp-form-row">
              <label>
                <span>Base price</span>
                <input
                  type="number"
                  value={price || ""}
                  onChange={(e) => setPrice(Number(e.target.value))}
                  placeholder="0.00"
                />
              </label>
              <label>
                <span>Linked recipe</span>
                <select>
                  <option>Classic Burger Recipe</option>
                  <option>Crispy Chicken Recipe</option>
                  <option>No linked recipe</option>
                </select>
              </label>
            </div>
          </div>
        </div>
        <section className="sp-form-section">
          <div>
            <h3>Sizes / variants</h3>
            <button
              type="button"
              onClick={() => setVariants((items) => [...items, `Variant ${items.length + 1}`])}
            >
              + Add variant
            </button>
          </div>
          {variants.map((variant, index) => (
            <div className="sp-inline-fields" key={`${variant}-${index}`}>
              <input
                value={variant}
                onChange={(e) =>
                  setVariants((items) =>
                    items.map((item, itemIndex) => (itemIndex === index ? e.target.value : item)),
                  )
                }
              />
              <input defaultValue={index === 1 ? "40" : "0"} type="number" />
              <button
                type="button"
                onClick={() =>
                  variants.length > 1 &&
                  setVariants((items) => items.filter((_, itemIndex) => itemIndex !== index))
                }
              >
                ×
              </button>
            </div>
          ))}
        </section>
        <section className="sp-form-section">
          <div>
            <h3>Add-ons</h3>
            <button
              type="button"
              onClick={() => setAddons((items) => [...items, `Add-on ${items.length + 1}`])}
            >
              + Add add-on
            </button>
          </div>
          {addons.map((addon, index) => (
            <div className="sp-inline-fields" key={`${addon}-${index}`}>
              <input
                value={addon}
                onChange={(e) =>
                  setAddons((items) =>
                    items.map((item, itemIndex) => (itemIndex === index ? e.target.value : item)),
                  )
                }
              />
              <input defaultValue="25" type="number" />
              <button
                type="button"
                onClick={() =>
                  setAddons((items) => items.filter((_, itemIndex) => itemIndex !== index))
                }
              >
                ×
              </button>
            </div>
          ))}
        </section>
        <label className="sp-check">
          <input type="checkbox" defaultChecked />
          <span>Available for ordering</span>
        </label>
        <div className="sp-modal-actions">
          <button type="button" className="sp-secondary" onClick={close}>
            Cancel
          </button>
          <button className="sp-primary">Save item</button>
        </div>
      </form>
    </div>
  );
}

function PromoPreview({ promo }: { promo: Omit<Promo, "id" | "active"> }) {
  return (
    <article className={`promo ${promo.style === "mustard" ? "orange" : "cream"}`}>
      <div>
        <span>{(promo.label || "LABEL").toUpperCase()}</span>
        <h3>
          {(promo.title || "Your promo title").split("\n").map((line, index, lines) => (
            <Fragment key={index}>
              {line}
              {index < lines.length - 1 && <br />}
            </Fragment>
          ))}
        </h3>
        <p>{promo.details}</p>
        <button type="button" tabIndex={-1}>
          {promo.button || "Order now"} ›
        </button>
      </div>
      {promo.photo && <img src={promo.photo} alt="" />}
    </article>
  );
}

function PromosModule({
  promos,
  onChange,
  photos,
  notify,
}: {
  promos: Promo[];
  onChange: (promos: Promo[]) => void;
  photos: PhotoOption[];
  notify: (message: string) => void;
}) {
  const [form, setForm] = useState<number | "new" | null>(null);
  const [removing, setRemoving] = useState<Promo | null>(null);
  const activeCount = promos.filter((promo) => promo.active).length;
  const editing = typeof form === "number" ? promos.find((promo) => promo.id === form) : undefined;
  return (
    <>
      <PageTitle
        eyebrow="MARKETING"
        title="Promos"
        text={`${activeCount} of ${promos.length} promos are showing in “Today's promos” on the customer Home page.`}
        action={
          <button className="sp-primary" onClick={() => setForm("new")}>
            + New promo
          </button>
        }
      />
      {promos.length === 0 ? (
        <section className="sp-card sp-empty-card">
          <b>No promos yet</b>
          <p>Create a promo and it will appear on the customer Home page.</p>
          <button className="sp-primary" onClick={() => setForm("new")}>
            + New promo
          </button>
        </section>
      ) : (
        <section className="sp-card sp-table-card">
          <div className="sp-table-scroll">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Promo</th>
                  <th>Details</th>
                  <th>Color</th>
                  <th>Showing on Home</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {promos.map((promo) => (
                  <tr key={promo.id}>
                    <td>
                      <div className="sp-product-cell">
                        {promo.photo && <img src={promo.photo} alt="" />}
                        <span>
                          <b>{promo.title.replace(/\n/g, " ")}</b>
                          <small>{promo.label}</small>
                        </span>
                      </div>
                    </td>
                    <td>{promo.details}</td>
                    <td>
                      <Badge tone={promo.style === "mustard" ? "warning" : "neutral"}>
                        {promo.style === "mustard" ? "Mustard" : "Cream"}
                      </Badge>
                    </td>
                    <td>
                      <Toggle
                        value={promo.active}
                        onChange={() => {
                          onChange(
                            promos.map((item) =>
                              item.id === promo.id ? { ...item, active: !item.active } : item,
                            ),
                          );
                          notify(promo.active ? "Promo hidden from Home page" : "Promo is now live");
                        }}
                        label="Show on Home page"
                      />
                    </td>
                    <td>
                      <button className="sp-table-action" onClick={() => setForm(promo.id)}>
                        Edit
                      </button>{" "}
                      <button
                        className="sp-table-action sp-table-danger"
                        onClick={() => setRemoving(promo)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {form !== null && (
        <PromoForm
          key={String(form)}
          promo={editing}
          photos={photos}
          close={() => setForm(null)}
          onSave={(value) => {
            if (editing) {
              onChange(promos.map((item) => (item.id === editing.id ? { ...item, ...value } : item)));
              notify("Promo saved");
            } else {
              const id = promos.length ? Math.max(...promos.map((item) => item.id)) + 1 : 1;
              onChange([...promos, { id, ...value }]);
              notify("Promo created");
            }
            setForm(null);
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="Delete this promo?"
          text={`“${removing.title.replace(/\n/g, " ")}” will be removed from the Home page.`}
          confirm="Delete promo"
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            onChange(promos.filter((item) => item.id !== removing.id));
            setRemoving(null);
            notify("Promo deleted");
          }}
        />
      )}
    </>
  );
}

function PromoForm({
  promo,
  photos,
  close,
  onSave,
}: {
  promo?: Promo;
  photos: PhotoOption[];
  close: () => void;
  onSave: (value: Omit<Promo, "id">) => void;
}) {
  const [label, setLabel] = useState(promo?.label ?? "");
  const [title, setTitle] = useState(promo?.title ?? "");
  const [details, setDetails] = useState(promo?.details ?? "");
  const [button, setButton] = useState(promo?.button ?? "Order now");
  const [photo, setPhoto] = useState(promo?.photo ?? photos[0]?.src ?? "");
  const [style, setStyle] = useState<Promo["style"]>(promo?.style ?? "mustard");
  const [active, setActive] = useState(promo?.active ?? true);
  const [error, setError] = useState("");
  const ownPhoto = !photos.some((option) => option.src === photo);
  const upload = (file?: File) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError("Please choose a photo smaller than 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPhoto(String(reader.result));
      setError("");
    };
    reader.readAsDataURL(file);
  };
  return (
    <div className="sp-modal-backdrop">
      <form
        className="sp-modal sp-promo-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            label: label.trim().toUpperCase(),
            title: title.trim(),
            details: details.trim(),
            button: button.trim() || "Order now",
            photo,
            style,
            active,
          });
        }}
      >
        <div className="sp-modal-head">
          <div>
            <span>PROMO</span>
            <h2>{promo ? "Edit promo" : "New promo"}</h2>
          </div>
          <button type="button" onClick={close}>
            ×
          </button>
        </div>
        <div className="sp-promo-preview">
          <small>Preview: this is how customers will see it</small>
          <PromoPreview promo={{ label, title, details, button, photo, style }} />
        </div>
        <div className="sp-fields">
          <div className="sp-form-row">
            <label>
              <span>Small label</span>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. WEEKDAY TREAT"
                maxLength={28}
              />
            </label>
            <label>
              <span>Button text</span>
              <input
                value={button}
                onChange={(e) => setButton(e.target.value)}
                placeholder="Order now"
                maxLength={24}
              />
            </label>
          </div>
          <label>
            <span>Title (press Enter for a new line)</span>
            <textarea
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={"Free drink with\nany rice meal"}
              maxLength={60}
              required
            />
          </label>
          <label>
            <span>Details</span>
            <input
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="e.g. Monday to Thursday, 2–5 PM"
              maxLength={70}
            />
          </label>
          <div className="sp-form-row">
            <label>
              <span>Photo</span>
              <select
                value={ownPhoto ? "own" : photo}
                onChange={(e) => e.target.value !== "own" && setPhoto(e.target.value)}
              >
                {photos.map((option) => (
                  <option key={option.src} value={option.src}>
                    {option.label}
                  </option>
                ))}
                {ownPhoto && <option value="own">Your uploaded photo</option>}
              </select>
            </label>
            <label className="sp-upload-field">
              <span>Or use your own</span>
              <span className="sp-upload-btn">
                ＋ Upload photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => upload(e.target.files?.[0])}
                />
              </span>
            </label>
          </div>
          {error && <p className="sp-form-error">{error}</p>}
          <div>
            <span className="sp-field-label">Color</span>
            <div className="sp-look" role="radiogroup" aria-label="Promo color">
              {(["mustard", "cream"] as const).map((option) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={style === option}
                  key={option}
                  className={`${option} ${style === option ? "on" : ""}`}
                  onClick={() => setStyle(option)}
                >
                  {option === "mustard" ? "Mustard" : "Cream"}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label className="sp-check">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          <span>Show on the customer Home page</span>
        </label>
        <div className="sp-modal-actions">
          <button type="button" className="sp-secondary" onClick={close}>
            Cancel
          </button>
          <button className="sp-primary">Save promo</button>
        </div>
      </form>
    </div>
  );
}

function CustomersModule() {
  const [selected, setSelected] = useState<string | null>(null);
  const customers = [
    ["Maria Jose", "Online Registered", "Google", "18", "₱5,842", "Today"],
    ["Carlo Lim", "Online Registered", "Email", "9", "₱2,914", "Today"],
    ["Walk-in Guest #483", "Walk-in Guest", "—", "1", "₱427", "Today"],
    ["Ana Santos", "Online Registered", "Email", "6", "₱1,890", "May 20"],
    ["Walk-in Guest #462", "Walk-in Guest", "—", "1", "₱238", "May 19"],
  ];
  return (
    <>
      <PageTitle
        eyebrow="CUSTOMER DATA"
        title="Customers"
        text="View customer activity and purchase history."
      />
      <div className="sp-toolbar">
        <div className="sp-search">
          ⌕ <input placeholder="Search customer" />
        </div>
        <label>
          <span>Customer type</span>
          <select>
            <option>All customers</option>
            <option>Online Registered</option>
            <option>Walk-in Guest</option>
          </select>
        </label>
      </div>
      <section className="sp-card sp-table-card">
        <div className="sp-table-scroll">
          <table className="sp-table">
            <thead>
              <tr>
                {[
                  "Customer",
                  "Type",
                  "Sign-up",
                  "Total Orders",
                  "Total Spent",
                  "Last Order",
                  "",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {customers.map((row) => (
                <tr key={row[0]}>
                  <td>
                    <div className="sp-customer-cell">
                      <span>{row[0].slice(0, 2).toUpperCase()}</span>
                      <b>{row[0]}</b>
                    </div>
                  </td>
                  <td>
                    <Badge tone={row[1] === "Online Registered" ? "info" : "neutral"}>
                      {row[1]}
                    </Badge>
                  </td>
                  <td>{row[2]}</td>
                  <td>{row[3]}</td>
                  <td>
                    <b>{row[4]}</b>
                  </td>
                  <td>{row[5]}</td>
                  <td>
                    <button className="sp-table-action" onClick={() => setSelected(row[0])}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {selected && (
        <div className="sp-modal-backdrop">
          <div className="sp-modal sp-customer-modal">
            <div className="sp-modal-head">
              <div>
                <span>CUSTOMER PROFILE</span>
                <h2>{selected}</h2>
              </div>
              <button onClick={() => setSelected(null)}>×</button>
            </div>
            <div className="sp-customer-summary">
              <span>
                <small>Customer type</small>
                <b>{selected.includes("Guest") ? "Walk-in Guest" : "Online Registered"}</b>
              </span>
              <span>
                <small>Total orders</small>
                <b>18</b>
              </span>
              <span>
                <small>Total spent</small>
                <b>₱5,842</b>
              </span>
            </div>
            <h3>Order history</h3>
            <div className="sp-mini-list">
              {orders.slice(0, 3).map((order) => (
                <div key={order.id}>
                  <span>
                    <b>#{order.id}</b>
                    <small>
                      {order.type} · {order.time}
                    </small>
                  </span>
                  <span>
                    <b>{money(order.total)}</b>
                    <Badge tone="success">Completed</Badge>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function DeliveriesModule({ notify }: { notify: (message: string) => void }) {
  // Shared with the Rider logins: assigning a rider here notifies that rider.
  const [deliveries, setDeliveries] = useSharedState<Delivery[]>(STORE_KEYS.deliveries, deliveriesSeed);
  const [, setNotes] = useSharedState<RiderNote[]>(STORE_KEYS.riderNotes, riderNotesSeed);
  const [staff] = useSharedState<string[][]>(STORE_KEYS.staff, staffSeed);
  const riders = staff
    .filter(([, role, status]) => role === "Delivery Rider" && status === "Active")
    .map(([name]) => name);
  const assign = (item: Delivery, rider: string) => {
    const time = timeNow();
    setDeliveries((items) =>
      items.map((entry) => (entry.id === item.id ? { ...entry, rider, assignedAt: time } : entry)),
    );
    setNotes((items) => [
      ...items,
      {
        id: Date.now(),
        rider,
        orderId: item.id,
        text: `New delivery assigned: #${item.id} · ${item.customer}, ${item.address}`,
        time,
        read: false,
      },
    ]);
    notify(`#${item.id} assigned to ${rider}. They have been notified.`);
  };
  const readyToAssign = deliveries.filter((item) => item.status === "Ready" && !item.rider).length;
  const onTheRoad = deliveries.filter((item) => item.status === "Out for Delivery").length;
  const delivered = deliveries.filter((item) => item.status === "Delivered").length;
  return (
    <>
      <PageTitle
        eyebrow="FULFILLMENT"
        title="Deliveries"
        text="Assign riders and monitor delivery orders. Riders are notified as soon as you assign them."
        action={
          <button
            className="sp-secondary"
            onClick={() => {
              resetShared(STORE_KEYS.deliveries, deliveriesSeed);
              resetShared(STORE_KEYS.riderNotes, riderNotesSeed);
              notify("Demo deliveries reset");
            }}
          >
            Reset demo
          </button>
        }
      />
      <div className="sp-stats compact">
        <article className="sp-stat">
          <div>
            <span>Ready to assign</span>
            <b>{readyToAssign}</b>
            <small>Waiting for a rider</small>
          </div>
        </article>
        <article className="sp-stat">
          <div>
            <span>Out for delivery</span>
            <b>{onTheRoad}</b>
            <small>Currently on the road</small>
          </div>
        </article>
        <article className="sp-stat">
          <div>
            <span>Completed today</span>
            <b>{13 + delivered}</b>
            <small>Avg. 28 minutes</small>
          </div>
        </article>
      </div>
      <section className="sp-card sp-table-card">
        <div className="sp-table-scroll">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Delivery Address</th>
                <th>Fee</th>
                <th>Rider</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {deliveries.map((item) => (
                <tr key={item.id}>
                  <td>
                    <b>#{item.id}</b>
                  </td>
                  <td>{item.customer}</td>
                  <td>{item.address}</td>
                  <td>{money(item.fee)}</td>
                  <td>{item.rider || "Unassigned"}</td>
                  <td>
                    <Badge tone={item.status === "Delivered" ? "success" : "warning"}>
                      {item.status}
                    </Badge>
                  </td>
                  <td>
                    {!item.rider && (
                      <select
                        className="sp-assign"
                        value=""
                        onChange={(e) => e.target.value && assign(item, e.target.value)}
                      >
                        <option value="" disabled>
                          Assign rider
                        </option>
                        {riders.map((name) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function ReportsModule() {
  const tabs = [
    "Sales",
    "By Channel",
    "By Payment Method",
    "Best Sellers",
    "Ingredient Usage",
    "Wastage",
    "Supplier Purchases",
  ];
  const [tab, setTab] = useState("Sales");
  const values = [52, 68, 45, 82, 74, 95, 63, 78, 88, 70, 91, 84];
  const exportReport = (format: "PDF" | "Excel") => {
    const content = `Daily Moods Foods — ${tab} Report\nMay 1–22, 2025\nTotal: ₱384,920`;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
    link.download = `daily-moods-${tab.toLowerCase().replaceAll(" ", "-")}.${
      format === "PDF" ? "pdf" : "csv"
    }`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <>
      <PageTitle
        eyebrow="ANALYTICS"
        title="Reports"
        text="Measure sales, operations, and ingredient performance."
        action={
          <div className="sp-export">
            <button onClick={() => exportReport("PDF")}>Export PDF</button>
            <button onClick={() => exportReport("Excel")}>Export Excel</button>
          </div>
        }
      />
      <div className="sp-report-filters">
        <label>
          <span>From</span>
          <input type="date" defaultValue="2025-05-01" />
        </label>
        <label>
          <span>To</span>
          <input type="date" defaultValue="2025-05-22" />
        </label>
        <button className="sp-primary">Apply dates</button>
      </div>
      <div className="sp-tabs">
        {tabs.map((name) => (
          <button key={name} className={tab === name ? "active" : ""} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className="sp-stats compact">
        <article className="sp-stat">
          <div>
            <span>{tab} total</span>
            <b>{tab === "Sales" ? "₱384,920" : "1,284"}</b>
            <small>May 1–22, 2025</small>
          </div>
        </article>
        <article className="sp-stat">
          <div>
            <span>Average per day</span>
            <b>₱17,496</b>
            <small>+8.4% from last period</small>
          </div>
        </article>
        <article className="sp-stat">
          <div>
            <span>Top performer</span>
            <b>Burgers</b>
            <small>38% of total sales</small>
          </div>
        </article>
      </div>
      <section className="sp-card sp-report-chart">
        <div className="sp-card-head">
          <div>
            <h2>{tab} overview</h2>
            <p>Daily performance for selected period</p>
          </div>
        </div>
        <div className="sp-line-bars">
          {values.map((value, i) => (
            <i key={i} style={{ height: `${value}%` }}>
              <span>{value}</span>
            </i>
          ))}
        </div>
      </section>
      <section className="sp-card sp-table-card">
        <div className="sp-card-head padded">
          <div>
            <h2>{tab} breakdown</h2>
            <p>Detailed report data</p>
          </div>
        </div>
        <div className="sp-table-scroll">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Item / Source</th>
                <th>Orders</th>
                <th>Quantity</th>
                <th>Gross Sales</th>
                <th>Share</th>
              </tr>
            </thead>
            <tbody>
              {menuSeed.map((item, i) => (
                <tr key={item.id}>
                  <td>
                    <b>{item.name}</b>
                  </td>
                  <td>{124 - i * 17}</td>
                  <td>{148 - i * 19}</td>
                  <td>
                    <b>{money((124 - i * 17) * item.price)}</b>
                  </td>
                  <td>{38 - i * 7}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function StaffRolesModule({ role }: { role: Role }) {
  const [add, setAdd] = useState(false);
  // Shared with the Staff and Rider logins: only active accounts can sign in.
  const [staff, setStaff] = useSharedState<string[][]>(STORE_KEYS.staff, staffSeed);
  return (
    <>
      <PageTitle
        eyebrow="ACCESS CONTROL"
        title="Staff & roles"
        text="Create staff accounts and manage role-based access."
        action={
          <button className="sp-primary" onClick={() => setAdd(true)}>
            + Add staff
          </button>
        }
      />
      <section className="sp-card sp-table-card">
        <div className="sp-table-scroll">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Staff member</th>
                <th>Role</th>
                <th>Permissions</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {staff.map(([name, staffRole, status, email]) => (
                <tr key={email}>
                  <td>
                    <div className="sp-customer-cell">
                      <span>{name.slice(0, 2).toUpperCase()}</span>
                      <div>
                        <b>{name}</b>
                        <small>{email}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <b>{staffRole}</b>
                  </td>
                  <td>{(access[staffRole as Role] ?? []).join(", ")}</td>
                  <td>
                    <Badge tone={status === "Active" ? "success" : "neutral"}>{status}</Badge>
                  </td>
                  <td>
                    <button
                      className="sp-table-action"
                      onClick={() =>
                        setStaff((items) =>
                          items.map((item) =>
                            item[3] === email
                              ? [
                                  item[0],
                                  item[1],
                                  status === "Active" ? "Inactive" : "Active",
                                  item[3],
                                ]
                              : item,
                          ),
                        )
                      }
                    >
                      {status === "Active" ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="sp-permission-grid">
        {(Object.keys(access) as Role[]).map((name) => (
          <article className={`sp-card ${role === name ? "current" : ""}`} key={name}>
            <span>{name}</span>
            <h3>{name}</h3>
            <p>
              {name === "Admin / Owner"
                ? "Full access to every module and setting."
                : `Access to ${access[name].join(", ")}.`}
            </p>
            <div>
              {access[name].map((module) => (
                <Badge key={module}>{module}</Badge>
              ))}
            </div>
          </article>
        ))}
      </div>
      {add && (
        <div className="sp-modal-backdrop">
          <form
            className="sp-modal sp-staff-form"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              setStaff((items) => [
                ...items,
                [
                  String(data.get("name")),
                  String(data.get("role")),
                  "Active",
                  String(data.get("email")),
                ],
              ]);
              setAdd(false);
            }}
          >
            <div className="sp-modal-head">
              <div>
                <span>NEW STAFF ACCOUNT</span>
                <h2>Add staff member</h2>
              </div>
              <button type="button" onClick={() => setAdd(false)}>
                ×
              </button>
            </div>
            <label>
              <span>Full name</span>
              <input name="name" required placeholder="Staff member name" />
            </label>
            <label>
              <span>Email address</span>
              <input name="email" required type="email" placeholder="name@dailymoods.ph" />
            </label>
            <label>
              <span>Role</span>
              <select name="role">
                {(Object.keys(access) as Role[]).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Temporary password</span>
              <input required type="password" placeholder="At least 8 characters" />
            </label>
            <p>They’ll be asked to change this password after their first login.</p>
            <div className="sp-modal-actions">
              <button type="button" className="sp-secondary" onClick={() => setAdd(false)}>
                Cancel
              </button>
              <button className="sp-primary">Create account</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

function SettingsModule() {
  const [saved, setSaved] = useState(false);
  const [notices, setNotices] = useState({ orders: true, low: true, payment: true, email: false });
  const save = (e: FormEvent) => {
    e.preventDefault();
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  };
  return (
    <>
      <PageTitle
        eyebrow="CONFIGURATION"
        title="Settings"
        text="Manage store details, payments, and notifications."
      />
      {saved && <div className="sp-success-banner">✓ Settings saved successfully.</div>}
      <form className="sp-settings" onSubmit={save}>
        <section className="sp-card">
          <div className="sp-card-head">
            <div>
              <h2>Store information</h2>
              <p>Shown to customers in the storefront.</p>
            </div>
          </div>
          <div className="sp-form-row">
            <label>
              <span>Store name</span>
              <input defaultValue="Daily Moods Foods" />
            </label>
            <label>
              <span>Contact number</span>
              <input defaultValue="+63 917 555 0142" />
            </label>
          </div>
          <label>
            <span>Store address</span>
            <input defaultValue="Balibago Road, Sta. Rosa, Laguna" />
          </label>
          <div className="sp-form-row">
            <label>
              <span>Opening time</span>
              <input type="time" defaultValue="10:00" />
            </label>
            <label>
              <span>Closing time</span>
              <input type="time" defaultValue="22:00" />
            </label>
          </div>
        </section>
        <section className="sp-card">
          <div className="sp-card-head">
            <div>
              <h2>Delivery & payment</h2>
              <p>Set customer fees and GCash collection details.</p>
            </div>
          </div>
          <div className="sp-form-row">
            <label>
              <span>Default delivery fee</span>
              <input type="number" defaultValue="49" />
            </label>
            <label>
              <span>GCash number</span>
              <input defaultValue="0917 555 0142" />
            </label>
          </div>
          <label>
            <span>GCash account name</span>
            <input defaultValue="Daily Moods Foods" />
          </label>
          <label className="sp-photo-upload compact-upload">
            <input type="file" />
            <span>＋</span>
            <b>Upload GCash QR code</b>
          </label>
        </section>
        <section className="sp-card">
          <div className="sp-card-head">
            <div>
              <h2>Notifications</h2>
              <p>Choose which events alert your team.</p>
            </div>
          </div>
          <div className="sp-notification-list">
            {[
              ["orders", "New online orders", "Alert staff when an online order arrives."],
              ["low", "Low stock ingredients", "Notify admins when stock reaches its threshold."],
              ["payment", "GCash payment uploads", "Alert cashiers when proof needs verification."],
              ["email", "Daily email summary", "Send the owner an end-of-day report."],
            ].map(([key, title, text]) => (
              <div key={key}>
                <span>
                  <b>{title}</b>
                  <small>{text}</small>
                </span>
                <Toggle
                  value={notices[key as keyof typeof notices]}
                  onChange={() =>
                    setNotices({ ...notices, [key]: !notices[key as keyof typeof notices] })
                  }
                  label={title}
                />
              </div>
            ))}
          </div>
        </section>
        <section className="sp-card">
          <div className="sp-card-head">
            <div>
              <h2>Change password</h2>
              <p>Update your staff portal password.</p>
            </div>
          </div>
          <div className="sp-form-row">
            <label>
              <span>Current password</span>
              <input type="password" />
            </label>
            <label>
              <span>New password</span>
              <input type="password" />
            </label>
          </div>
        </section>
        <button className="sp-primary sp-save">Save settings</button>
      </form>
    </>
  );
}

function POSModule({
  onSend,
  burgerSoldOut,
}: {
  onSend: (order: KitchenOrder) => void;
  burgerSoldOut: boolean;
}) {
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<number, number>>({ 1: 1 });
  const [orderType, setOrderType] = useState<"Dine-in" | "Takeout">("Dine-in");
  const [payment, setPayment] = useState<"Cash" | "GCash" | "Card">("Cash");
  const [discount, setDiscount] = useState(0);
  const [tendered, setTendered] = useState("");
  const [receipt, setReceipt] = useState<string | null>(null);
  const [extraCheese, setExtraCheese] = useState(true);
  const categories = ["All", "Burgers", "Rice Meals", "Sandwiches", "Drinks"];
  const soldOut = burgerSoldOut ? [1, 4] : [4];
  const filtered = menuSeed.filter(
    (item) =>
      (category === "All" || item.category === category) &&
      item.name.toLowerCase().includes(search.toLowerCase()),
  );
  const subtotal =
    menuSeed.reduce((sum, item) => sum + item.price * (cart[item.id] || 0), 0) +
    (extraCheese ? (cart[1] || 0) * 25 : 0);
  const total = Math.max(0, subtotal - discount);
  const change = Math.max(0, Number(tendered || 0) - total);
  const place = () => {
    const id = `POS-${1060 + Math.floor(Math.random() * 30)}`;
    onSend({
      id,
      channel: "Walk-in",
      type: orderType,
      items: menuSeed
        .filter((item) => cart[item.id])
        .map((item) => ({
          name: item.name,
          qty: cart[item.id],
          note: item.id === 1 && extraCheese ? "Extra cheese" : undefined,
        })),
      elapsed: 0,
      status: "New",
    });
    setReceipt(id);
  };
  if (receipt)
    return (
      <>
        <PageTitle
          eyebrow="POINT OF SALE"
          title="Payment complete"
          text="The order was sent to the Kitchen Queue."
        />
        <section className="sp-card pos-receipt">
          <div className="receipt-check">✓</div>
          <h2>Daily Moods Foods</h2>
          <p>Official receipt · Order #{receipt}</p>
          <div className="receipt-lines">
            {menuSeed
              .filter((item) => cart[item.id])
              .map((item) => (
                <span key={item.id}>
                  <small>
                    {cart[item.id]}× {item.name}
                  </small>
                  <b>
                    {money(cart[item.id] * (item.price + (item.id === 1 && extraCheese ? 25 : 0)))}
                  </b>
                </span>
              ))}
            <hr />
            <span>
              <small>Discount</small>
              <b>−{money(discount)}</b>
            </span>
            <span>
              <strong>Total</strong>
              <strong>{money(total)}</strong>
            </span>
            <span>
              <small>{payment}</small>
              <b>{payment === "Cash" ? money(Number(tendered)) : "Paid"}</b>
            </span>
            {payment === "Cash" && (
              <span>
                <small>Change</small>
                <b>{money(change)}</b>
              </span>
            )}
          </div>
          <div className="pos-receipt-actions">
            <button className="sp-secondary" onClick={() => window.print()}>
              Print Receipt
            </button>
            <button
              className="sp-primary"
              onClick={() => {
                setCart({});
                setReceipt(null);
                setTendered("");
                setDiscount(0);
              }}
            >
              New Order
            </button>
          </div>
        </section>
      </>
    );
  return (
    <>
      <PageTitle
        eyebrow="WALK-IN SALES"
        title="Point of sale"
        text="Create a dine-in or takeout order and send it straight to the kitchen."
      />
      <div className="pos-layout">
        <section className="pos-menu">
          <div className="pos-tools">
            <div className="sp-search">
              ⌕{" "}
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search menu"
              />
            </div>
            <div className="pos-chips">
              {categories.map((item) => (
                <button
                  key={item}
                  className={category === item ? "active" : ""}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="pos-grid">
            {filtered.map((item) => {
              const unavailable = soldOut.includes(item.id);
              return (
                <button
                  key={item.id}
                  className={`pos-item ${unavailable ? "unavailable" : ""}`}
                  disabled={unavailable}
                  onClick={() =>
                    setCart((current) => ({ ...current, [item.id]: (current[item.id] || 0) + 1 }))
                  }
                >
                  <img src={item.image} alt="" />
                  {unavailable && <em>Sold out</em>}
                  <span>
                    <b>{item.name}</b>
                    <small>{item.category}</small>
                    <strong>{money(item.price)}</strong>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        <aside className="sp-card pos-order">
          <div className="pos-order-head">
            <h2>Current order</h2>
            <button onClick={() => setCart({})}>Clear</button>
          </div>
          <div className="pos-type">
            {(["Dine-in", "Takeout"] as const).map((item) => (
              <button
                key={item}
                className={orderType === item ? "active" : ""}
                onClick={() => setOrderType(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="pos-customer-row">
            <input
              placeholder={
                orderType === "Dine-in" ? "Customer name (optional)" : "Customer name (optional)"
              }
            />
            <input placeholder={orderType === "Dine-in" ? "Table #" : "Claim #"} />
          </div>
          <div className="pos-cart-lines">
            {menuSeed
              .filter((item) => cart[item.id])
              .map((item) => (
                <article key={item.id}>
                  <img src={item.image} alt="" />
                  <span>
                    <b>{item.name}</b>
                    <small>
                      {item.id === 1 && extraCheese ? "Regular · Extra cheese" : "Regular"}
                    </small>
                    {item.id === 1 && (
                      <label className="pos-addon">
                        <input
                          type="checkbox"
                          checked={extraCheese}
                          onChange={(e) => setExtraCheese(e.target.checked)}
                        />
                        + Extra cheese ₱25
                      </label>
                    )}
                  </span>
                  <div className="pos-qty">
                    <button
                      onClick={() =>
                        setCart((current) => ({
                          ...current,
                          [item.id]: Math.max(0, current[item.id] - 1),
                        }))
                      }
                    >
                      −
                    </button>
                    <b>{cart[item.id]}</b>
                    <button
                      onClick={() =>
                        setCart((current) => ({ ...current, [item.id]: current[item.id] + 1 }))
                      }
                    >
                      +
                    </button>
                  </div>
                  <strong>
                    {money((item.price + (item.id === 1 && extraCheese ? 25 : 0)) * cart[item.id])}
                  </strong>
                </article>
              ))}
            {!Object.keys(cart).length && (
              <div className="sp-empty compact-empty">
                <b>No items yet</b>
                <p>Choose something from the menu.</p>
              </div>
            )}
          </div>
          <label className="pos-note">
            <span>Order notes</span>
            <textarea placeholder="Special instructions for the kitchen" />
          </label>
          <div className="pos-discount">
            <span>Discount</span>
            <select onChange={(e) => setDiscount(Number(e.target.value))}>
              <option value="0">No discount</option>
              <option value="20">Senior / PWD − ₱20</option>
              <option value="50">Promo − ₱50</option>
            </select>
          </div>
          <div className="pos-totals">
            <span>
              <small>Subtotal</small>
              <b>{money(subtotal)}</b>
            </span>
            <span>
              <small>Discount</small>
              <b>−{money(discount)}</b>
            </span>
            <span>
              <strong>Total</strong>
              <strong>{money(total)}</strong>
            </span>
          </div>
          <h3>Payment method</h3>
          <div className="pos-payments">
            {(["Cash", "GCash", "Card"] as const).map((item) => (
              <button
                key={item}
                className={payment === item ? "active" : ""}
                onClick={() => setPayment(item)}
              >
                {item}
              </button>
            ))}
          </div>
          {payment === "Cash" && (
            <div className="cash-fields">
              <label>
                <span>Amount tendered</span>
                <input
                  type="number"
                  value={tendered}
                  onChange={(e) => setTendered(e.target.value)}
                  placeholder="0.00"
                />
              </label>
              <span>
                <small>Change</small>
                <b>{money(change)}</b>
              </span>
            </div>
          )}
          <button
            className="sp-primary pos-place"
            disabled={!Object.keys(cart).length || (payment === "Cash" && Number(tendered) < total)}
            onClick={place}
          >
            Place order · {money(total)}
          </button>
        </aside>
      </div>
    </>
  );
}

function KitchenQueueModule({
  orders,
  liveStatus,
  liveOrderType,
  onAdvance,
}: {
  orders: KitchenOrder[];
  liveStatus: string;
  liveOrderType: "Pickup" | "Delivery";
  onAdvance: (order: KitchenOrder, next: "Preparing" | "Ready") => void;
}) {
  const liveOrder: KitchenOrder | null = [
    "Accepted",
    "Preparing",
    "Ready for Pickup",
    "Ready",
  ].includes(liveStatus)
    ? {
        id: "DM-1048",
        channel: "Online",
        type: liveOrderType,
        items: [
          { name: "Mood Booster Burger", qty: 1, note: "No onions · Sauce on side" },
          { name: "Fresh Orange Fizz", qty: 1 },
        ],
        elapsed: 6,
        status:
          liveStatus === "Accepted" ? "New" : liveStatus === "Preparing" ? "Preparing" : "Ready",
      }
    : null;
  const allOrders = liveOrder ? [liveOrder, ...orders] : orders;
  return (
    <>
      <PageTitle
        eyebrow="KITCHEN DISPLAY"
        title="Kitchen queue"
        text="Made-to-order tickets move from new to preparing to ready."
      />
      <div className="kitchen-summary">
        <span>
          <i className="new" />
          {allOrders.filter((item) => item.status === "New").length} New
        </span>
        <span>
          <i className="preparing" />
          {allOrders.filter((item) => item.status === "Preparing").length} Preparing
        </span>
        <span>
          <i className="ready" />
          {allOrders.filter((item) => item.status === "Ready").length} Ready
        </span>
      </div>
      <div className="kitchen-board">
        {(["New", "Preparing", "Ready"] as const).map((column) => (
          <section className={`kitchen-column ${column.toLowerCase()}`} key={column}>
            <header>
              <span>
                <i />
                {column}
              </span>
              <b>{allOrders.filter((item) => item.status === column).length}</b>
            </header>
            <div>
              {allOrders
                .filter((item) => item.status === column)
                .map((order) => (
                  <article className="kitchen-ticket" key={order.id}>
                    <div className="ticket-head">
                      <span>
                        <b>#{order.id}</b>
                        <Badge tone={order.channel === "Online" ? "info" : "neutral"}>
                          {order.channel}
                        </Badge>
                      </span>
                      <time>{order.elapsed} min</time>
                    </div>
                    <small>{order.type}</small>
                    <div className="ticket-items">
                      {order.items.map((item) => (
                        <span key={item.name}>
                          <b>
                            {item.qty}× {item.name}
                          </b>
                          {item.note && <em>{item.note}</em>}
                        </span>
                      ))}
                    </div>
                    {column !== "Ready" && (
                      <button
                        className="sp-primary"
                        onClick={() => onAdvance(order, column === "New" ? "Preparing" : "Ready")}
                      >
                        {column === "New" ? "Start Preparing" : "Mark Ready"} →
                      </button>
                    )}
                  </article>
                ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

function RecipesModule() {
  const recipes = [
    {
      item: "Classic Burger",
      image: food.burger,
      cost: 93.4,
      ingredients: [
        ["Burger bun", "1 pc"],
        ["Beef patty", "1 pc"],
        ["Lettuce", "20 g"],
        ["Tomato", "2 slices"],
        ["House sauce", "10 ml"],
        ["Paper wrapper", "1 pc"],
      ],
    },
    {
      item: "Crispy Chicken Rice",
      image: food.rice,
      cost: 78.2,
      ingredients: [
        ["Chicken fillet", "1 pc"],
        ["Jasmine rice", "180 g"],
        ["Cooking oil", "20 ml"],
        ["House gravy", "40 ml"],
        ["Food box", "1 pc"],
      ],
    },
    {
      item: "Sunshine Club Sandwich",
      image: food.sandwich,
      cost: 69.7,
      ingredients: [
        ["Sandwich bread", "3 slices"],
        ["Chicken fillet", "0.5 pc"],
        ["Lettuce", "15 g"],
        ["Tomato", "2 slices"],
        ["Butter", "10 g"],
        ["Paper wrapper", "1 pc"],
      ],
    },
    {
      item: "Classic Milk Tea",
      image: drinkArt.classicMilkTea,
      cost: 51.3,
      ingredients: [
        ["Black tea leaves", "6 g"],
        ["Fresh milk", "150 ml"],
        ["Tapioca pearls", "50 g"],
        ["Brown sugar syrup", "15 ml"],
        ["Ice", "120 g"],
        ["Drink cup", "1 pc"],
        ["Straw", "1 pc"],
      ],
    },
    {
      item: "Brown Sugar Milk Tea",
      image: drinkArt.brownSugarMilkTea,
      cost: 58.9,
      ingredients: [
        ["Fresh milk", "200 ml"],
        ["Tapioca pearls", "60 g"],
        ["Brown sugar syrup", "40 ml"],
        ["Black tea leaves", "4 g"],
        ["Ice", "100 g"],
        ["Drink cup", "1 pc"],
        ["Straw", "1 pc"],
      ],
    },
    {
      item: "Iced Caramel Macchiato",
      image: drinkArt.icedCaramelMacchiato,
      cost: 62.4,
      ingredients: [
        ["Coffee beans", "18 g"],
        ["Fresh milk", "180 ml"],
        ["Caramel syrup", "20 ml"],
        ["Ice", "120 g"],
        ["Drink cup", "1 pc"],
        ["Straw", "1 pc"],
      ],
    },
    {
      item: "Iced Americano",
      image: drinkArt.icedAmericano,
      cost: 27.8,
      ingredients: [
        ["Coffee beans", "18 g"],
        ["Ice", "150 g"],
        ["Drink cup", "1 pc"],
        ["Straw", "1 pc"],
      ],
    },
    {
      item: "Coke Float",
      image: drinkArt.cokeFloat,
      cost: 36.2,
      ingredients: [
        ["Cola", "250 ml"],
        ["Vanilla ice cream", "80 g"],
        ["Ice", "80 g"],
        ["Drink cup", "1 pc"],
        ["Straw", "1 pc"],
      ],
    },
    {
      item: "Lemon Iced Tea",
      image: drinkArt.lemonIcedTea,
      cost: 24.6,
      ingredients: [
        ["Black tea leaves", "5 g"],
        ["Lemons", "0.5 pc"],
        ["Brown sugar syrup", "20 ml"],
        ["Ice", "150 g"],
        ["Drink cup", "1 pc"],
        ["Straw", "1 pc"],
      ],
    },
    {
      item: "Strawberry Milkshake",
      image: drinkArt.strawberryMilkshake,
      cost: 54.5,
      ingredients: [
        ["Strawberry puree", "60 ml"],
        ["Fresh milk", "150 ml"],
        ["Vanilla ice cream", "100 g"],
        ["Whipped cream", "20 g"],
        ["Drink cup", "1 pc"],
        ["Straw", "1 pc"],
      ],
    },
    {
      item: "Mocha Frappe",
      image: drinkArt.mochaFrappe,
      cost: 56.7,
      ingredients: [
        ["Coffee beans", "12 g"],
        ["Chocolate syrup", "25 ml"],
        ["Fresh milk", "120 ml"],
        ["Ice", "150 g"],
        ["Whipped cream", "20 g"],
        ["Drink cup", "1 pc"],
        ["Straw", "1 pc"],
      ],
    },
  ];
  const [open, setOpen] = useState(0);
  return (
    <>
      <PageTitle
        eyebrow="FOOD COSTING"
        title="Recipes"
        text="Define raw ingredients and packaging consumed per serving."
      />
      <div className="recipe-layout">
        <div className="recipe-list">
          {recipes.map((recipe, index) => (
            <button
              className={`sp-card ${open === index ? "active" : ""}`}
              key={recipe.item}
              onClick={() => setOpen(index)}
            >
              <img src={recipe.image} alt="" />
              <span>
                <b>{recipe.item}</b>
                <small>{recipe.ingredients.length} ingredients</small>
              </span>
              <strong>
                {money(recipe.cost)}
                <small>/ serving</small>
              </strong>
            </button>
          ))}
        </div>
        <section className="sp-card recipe-detail">
          <div className="sp-card-head">
            <div>
              <h2>{recipes[open].item}</h2>
              <p>Quantities required for one made-to-order serving</p>
            </div>
          </div>
          <table className="sp-table">
            <thead>
              <tr>
                <th>Raw material</th>
                <th>Quantity / serving</th>
                <th>Est. cost</th>
              </tr>
            </thead>
            <tbody>
              {recipes[open].ingredients.map(([name, qty], index) => (
                <tr key={name}>
                  <td>
                    <b>{name}</b>
                  </td>
                  <td>{qty}</td>
                  <td>{money(7.4 + index * 5.2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="recipe-total">
            <span>Estimated cost per serving</span>
            <b>{money(recipes[open].cost)}</b>
          </div>
          <p className="recipe-note">
            Finished food is never stored. Stock is deducted only when preparation starts.
          </p>
        </section>
      </div>
    </>
  );
}

function InventoryModule({
  items,
  setItems,
  onSoldOut,
}: {
  items: InventoryItem[];
  setItems: (updater: (items: InventoryItem[]) => InventoryItem[]) => void;
  onSoldOut: (soldOut: boolean) => void;
}) {
  const [tab, setTab] = useState<"Stock List" | "Movement Log" | "Low Stock & Expiry Alerts">(
    "Stock List",
  );
  const [action, setAction] = useState<"add" | "in" | "out" | "edit" | null>(null);
  const [selected, setSelected] = useState<InventoryItem | null>(null);
  const [movements, setMovements] = useState([
    ["10:48 AM", "Beef patties", "Stock Out", "−2 pcs", "POS-1072 · Production"],
    ["9:15 AM", "Burger buns", "Stock In", "+30 pcs", "Bakehouse delivery"],
    ["Yesterday", "Lettuce", "Adjustment", "−120 g", "Spoiled"],
  ]);
  const low = items.filter((item) => item.stock <= item.reorder);
  const out = items.filter((item) => item.stock <= 0);
  const expiring = items.filter((item) => item.expiry !== "—" && item.expiry <= "2025-05-26");
  const openAction = (next: typeof action, item?: InventoryItem) => {
    setSelected(item || null);
    setAction(next);
  };
  const applyMovement = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const quantity = Number(data.get("quantity") || 0);
    const id = Number(data.get("item") || selected?.id || 1);
    const isIn = action === "in";
    setItems((list) =>
      list.map((item) =>
        item.id === id
          ? { ...item, stock: Math.max(0, item.stock + (isIn ? quantity : -quantity)) }
          : item,
      ),
    );
    const item = items.find((entry) => entry.id === id);
    setMovements((list) => [
      [
        "Just now",
        item?.name || "Ingredient",
        isIn ? "Stock In" : "Adjustment",
        `${isIn ? "+" : "−"}${quantity} ${item?.unit || ""}`,
        String(data.get("reason") || "Supplier delivery"),
      ],
      ...list,
    ]);
    if (id === 1 && !isIn && (item?.stock || 0) - quantity <= 0) onSoldOut(true);
    if (id === 1 && isIn) onSoldOut(false);
    setAction(null);
  };
  const saveItem = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const value: InventoryItem = {
      id: selected?.id || Math.max(...items.map((item) => item.id)) + 1,
      name: String(data.get("name")),
      category: String(data.get("category")) as "Ingredient" | "Packaging",
      unit: String(data.get("unit")),
      stock: Number(data.get("stock") || 0),
      reorder: Number(data.get("reorder") || 0),
      supplier: String(data.get("supplier")),
      cost: Number(data.get("cost") || 0),
      expiry: String(data.get("expiry") || "—"),
    };
    setItems((list) =>
      selected ? list.map((item) => (item.id === selected.id ? value : item)) : [...list, value],
    );
    if (value.id === 1) onSoldOut(value.stock <= 0);
    setAction(null);
  };
  return (
    <>
      <PageTitle
        eyebrow="RAW MATERIALS ONLY"
        title="Inventory"
        text="Track ingredients and packaging—never finished food."
        action={
          <div className="inventory-actions">
            <button className="sp-secondary" onClick={() => openAction("in")}>
              Stock In
            </button>
            <button className="sp-secondary" onClick={() => openAction("out")}>
              Stock Out / Adjust
            </button>
            <button className="sp-primary" onClick={() => openAction("add")}>
              + Add Ingredient
            </button>
          </div>
        }
      />
      <div className="sp-stats inventory-stats">
        {[
          ["Total Ingredients", items.length],
          ["In Stock", items.filter((item) => item.stock > 0).length],
          ["Low Stock", low.length],
          ["Out of Stock", out.length],
          ["Expiring Soon", expiring.length],
        ].map(([label, value]) => (
          <article className="sp-stat" key={label}>
            <div>
              <span>{label}</span>
              <b>{value}</b>
              <small>
                {label === "Total Ingredients" ? "Raw materials & packaging" : "Current status"}
              </small>
            </div>
          </article>
        ))}
      </div>
      <div className="sp-tabs inventory-tabs">
        {(["Stock List", "Movement Log", "Low Stock & Expiry Alerts"] as const).map((name) => (
          <button className={tab === name ? "active" : ""} onClick={() => setTab(name)} key={name}>
            {name}
            {name !== "Movement Log" && (
              <span>{name === "Stock List" ? items.length : low.length + expiring.length}</span>
            )}
          </button>
        ))}
      </div>
      {tab === "Stock List" && (
        <section className="sp-card sp-table-card">
          <div className="sp-table-scroll">
            <table className="sp-table inventory-table">
              <thead>
                <tr>
                  {[
                    "Ingredient",
                    "Category",
                    "Unit",
                    "Current Stock",
                    "Reorder Level",
                    "Supplier",
                    "Cost / Unit",
                    "Expiry Date",
                    "Status",
                    "",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const state =
                    item.stock <= 0
                      ? "Out of Stock"
                      : item.stock <= item.reorder
                        ? "Low Stock"
                        : "In Stock";
                  return (
                    <tr key={item.id}>
                      <td>
                        <b>{item.name}</b>
                      </td>
                      <td>
                        <Badge tone={item.category === "Packaging" ? "info" : "neutral"}>
                          {item.category}
                        </Badge>
                      </td>
                      <td>{item.unit}</td>
                      <td>
                        <b>
                          {item.stock.toLocaleString()} {item.unit}
                        </b>
                      </td>
                      <td>
                        {item.reorder} {item.unit}
                      </td>
                      <td>{item.supplier}</td>
                      <td>{money(item.cost)}</td>
                      <td>{item.expiry}</td>
                      <td>
                        <Badge
                          tone={
                            state === "In Stock"
                              ? "success"
                              : state === "Low Stock"
                                ? "warning"
                                : "danger"
                          }
                        >
                          {state}
                        </Badge>
                      </td>
                      <td>
                        <button
                          className="sp-table-action"
                          onClick={() => openAction("edit", item)}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {tab === "Movement Log" && (
        <section className="sp-card sp-table-card">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Date / Time</th>
                <th>Ingredient</th>
                <th>Movement</th>
                <th>Quantity</th>
                <th>Reference / Reason</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((row, index) => (
                <tr key={`${row[0]}-${index}`}>
                  {row.map((cell) => (
                    <td key={cell}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {tab === "Low Stock & Expiry Alerts" && (
        <div className="inventory-alerts">
          {[...low, ...expiring.filter((item) => !low.includes(item))].map((item) => (
            <article className="sp-card" key={item.id}>
              <span className={item.stock <= item.reorder ? "low" : "expiry"}>
                {item.stock <= item.reorder ? "!" : "◷"}
              </span>
              <div>
                <b>{item.name}</b>
                <p>
                  {item.stock <= item.reorder
                    ? `${item.stock} ${item.unit} remaining · Reorder at ${item.reorder}`
                    : `Expires on ${item.expiry}`}
                </p>
              </div>
              <button className="sp-primary" onClick={() => openAction("in", item)}>
                Stock In
              </button>
            </article>
          ))}
        </div>
      )}
      {action && (
        <div className="sp-modal-backdrop">
          <form
            className="sp-modal inventory-modal"
            onSubmit={action === "add" || action === "edit" ? saveItem : applyMovement}
          >
            <div className="sp-modal-head">
              <div>
                <span>INVENTORY</span>
                <h2>
                  {action === "add"
                    ? "Add ingredient"
                    : action === "in"
                      ? "Stock in"
                      : action === "out"
                        ? "Stock out / adjust"
                        : "Edit ingredient"}
                </h2>
              </div>
              <button type="button" onClick={() => setAction(null)}>
                ×
              </button>
            </div>
            {action === "add" || action === "edit" ? (
              <>
                <div className="sp-form-row">
                  <label>
                    <span>Ingredient / packaging name</span>
                    <input name="name" defaultValue={selected?.name} required />
                  </label>
                  <label>
                    <span>Category</span>
                    <select name="category" defaultValue={selected?.category}>
                      <option>Ingredient</option>
                      <option>Packaging</option>
                    </select>
                  </label>
                </div>
                <div className="sp-form-row">
                  <label>
                    <span>Unit</span>
                    <select name="unit" defaultValue={selected?.unit}>
                      <option>pcs</option>
                      <option>g</option>
                      <option>kg</option>
                      <option>ml</option>
                      <option>L</option>
                    </select>
                  </label>
                  <label>
                    <span>Reorder level</span>
                    <input name="reorder" type="number" defaultValue={selected?.reorder} />
                  </label>
                </div>
                <label>
                  <span>Supplier</span>
                  <input name="supplier" defaultValue={selected?.supplier} />
                </label>
                <div className="sp-form-row">
                  <label>
                    <span>Current stock</span>
                    <input name="stock" type="number" step="0.01" defaultValue={selected?.stock} />
                  </label>
                  <label>
                    <span>Cost per unit</span>
                    <input name="cost" type="number" step="0.01" defaultValue={selected?.cost} />
                  </label>
                </div>
                <label>
                  <span>Expiry date</span>
                  <input
                    name="expiry"
                    type="date"
                    defaultValue={selected?.expiry === "—" ? "" : selected?.expiry}
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  <span>Ingredient / packaging</span>
                  <select name="item" defaultValue={selected?.id}>
                    {items.map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.name} · {item.stock} {item.unit}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="sp-form-row">
                  <label>
                    <span>Quantity</span>
                    <input name="quantity" type="number" min="0.01" step="0.01" required />
                  </label>
                  <label>
                    <span>{action === "in" ? "Supplier / reference" : "Reason"}</span>
                    <select name="reason">
                      {action === "in" ? (
                        <>
                          <option>Supplier delivery</option>
                          <option>Opening stock</option>
                          <option>Correction</option>
                        </>
                      ) : (
                        <>
                          <option>Spoiled</option>
                          <option>Wasted</option>
                          <option>Damaged</option>
                          <option>Correction</option>
                        </>
                      )}
                    </select>
                  </label>
                </div>
              </>
            )}
            <div className="sp-modal-actions">
              <button type="button" className="sp-secondary" onClick={() => setAction(null)}>
                Cancel
              </button>
              <button className="sp-primary">Save movement</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

function SuppliersModule() {
  const [suppliers, setSuppliers] = useState([
    {
      name: "Laguna Fresh Produce",
      contact: "Ana Dela Cruz",
      phone: "0917 440 2188",
      email: "orders@lagunafresh.ph",
      tags: ["Lettuce", "Tomatoes", "Onions", "Oranges"],
      deliveries: 18,
    },
    {
      name: "South Meat Supply",
      contact: "Rico Mendoza",
      phone: "0918 335 1102",
      email: "sales@southmeat.ph",
      tags: ["Beef patties", "Chicken fillets"],
      deliveries: 12,
    },
    {
      name: "PackRight",
      contact: "Mia Tan",
      phone: "0917 820 9921",
      email: "hello@packright.ph",
      tags: ["Drink cups", "Food boxes", "Paper bags", "Straws"],
      deliveries: 9,
    },
    {
      name: "Beverage Hub",
      contact: "Jun Reyes",
      phone: "0919 660 3047",
      email: "orders@beveragehub.ph",
      tags: ["Tea leaves", "Coffee beans", "Syrups", "Cola", "Tapioca pearls"],
      deliveries: 7,
    },
  ]);
  const [add, setAdd] = useState(false);
  const [history, setHistory] = useState<(typeof suppliers)[number] | null>(null);
  return (
    <>
      <PageTitle
        eyebrow="PURCHASING"
        title="Suppliers"
        text="Manage raw-material vendors and delivery history."
        action={
          <button className="sp-primary" onClick={() => setAdd(true)}>
            + Add Supplier
          </button>
        }
      />
      <div className="supplier-grid">
        {suppliers.map((supplier) => (
          <article className="sp-card supplier-card" key={supplier.name}>
            <div className="supplier-head">
              <span>{supplier.name.slice(0, 2).toUpperCase()}</span>
              <div>
                <h2>{supplier.name}</h2>
                <p>{supplier.contact}</p>
              </div>
              <Badge tone="success">Active</Badge>
            </div>
            <div className="supplier-contact">
              <span>
                <small>Phone</small>
                <b>{supplier.phone}</b>
              </span>
              <span>
                <small>Email</small>
                <b>{supplier.email}</b>
              </span>
            </div>
            <div className="supplier-tags">
              <small>SUPPLIES</small>
              <div>
                {supplier.tags.map((tag) => (
                  <Badge key={tag}>{tag}</Badge>
                ))}
              </div>
            </div>
            <button onClick={() => setHistory(supplier)}>
              View {supplier.deliveries} deliveries →
            </button>
          </article>
        ))}
      </div>
      {history && (
        <div className="sp-modal-backdrop">
          <div className="sp-modal supplier-history">
            <div className="sp-modal-head">
              <div>
                <span>DELIVERY HISTORY</span>
                <h2>{history.name}</h2>
              </div>
              <button onClick={() => setHistory(null)}>×</button>
            </div>
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Delivery</th>
                  <th>Items</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["May 20", "PO-0284", "4 ingredients", "₱8,420"],
                  ["May 13", "PO-0271", "3 ingredients", "₱6,180"],
                  ["May 06", "PO-0258", "5 ingredients", "₱9,340"],
                ].map((row) => (
                  <tr key={row[1]}>
                    {row.map((cell) => (
                      <td key={cell}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {add && (
        <div className="sp-modal-backdrop">
          <form
            className="sp-modal sp-staff-form"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              setSuppliers((items) => [
                ...items,
                {
                  name: String(data.get("name")),
                  contact: String(data.get("contact")),
                  phone: String(data.get("phone")),
                  email: String(data.get("email")),
                  tags: String(data.get("items"))
                    .split(",")
                    .map((item) => item.trim()),
                  deliveries: 0,
                },
              ]);
              setAdd(false);
            }}
          >
            <div className="sp-modal-head">
              <div>
                <span>NEW VENDOR</span>
                <h2>Add supplier</h2>
              </div>
              <button type="button" onClick={() => setAdd(false)}>
                ×
              </button>
            </div>
            <label>
              <span>Supplier name</span>
              <input name="name" required />
            </label>
            <label>
              <span>Contact person</span>
              <input name="contact" required />
            </label>
            <div className="sp-form-row">
              <label>
                <span>Phone</span>
                <input name="phone" required />
              </label>
              <label>
                <span>Email</span>
                <input name="email" type="email" required />
              </label>
            </div>
            <label>
              <span>Supplied ingredients (comma separated)</span>
              <input name="items" placeholder="Beef patties, chicken fillets" required />
            </label>
            <div className="sp-modal-actions">
              <button type="button" className="sp-secondary" onClick={() => setAdd(false)}>
                Cancel
              </button>
              <button className="sp-primary">Add supplier</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

export default function StaffPortal({
  onLogout,
  liveStatus,
  liveOrderType,
  onLiveStatusChange,
  soldOut,
  onSoldOutChange,
  promos,
  onPromosChange,
  photoOptions,
  mode = "admin",
  userName = "Alex Rivera",
  basePath = "/staff",
}: {
  // "admin" = the Admin portal, "staff" = POS + Kitchen Queue only, "rider" = Deliveries only
  mode?: "admin" | "staff" | "rider";
  userName?: string;
  basePath?: string;
  onLogout: () => void;
  liveStatus: string;
  liveOrderType: "Pickup" | "Delivery";
  onLiveStatusChange: (status: string) => void;
  soldOut: boolean;
  onSoldOutChange: (soldOut: boolean) => void;
  promos: Promo[];
  onPromosChange: (promos: Promo[]) => void;
  photoOptions: PhotoOption[];
}) {
  const startRole: Role =
    mode === "staff" ? "Staff" : mode === "rider" ? "Delivery Rider" : "Admin / Owner";
  const [role, setRole] = useState<Role>(startRole);
  const [module, setModule] = useState<Module>(() => {
    const fromPath = moduleFromPath(window.location.pathname);
    return fromPath && access[startRole].includes(fromPath) ? fromPath : access[startRole][0];
  });
  const riderName = mode === "rider" ? userName : "Marco Reyes"; // Admin preview uses a sample rider
  const moduleRef = useRef(module);
  moduleRef.current = module;
  const [sidebar, setSidebar] = useState(false);
  const [inventory, setInventory] = useState(inventorySeed);
  const [kitchenOrders, setKitchenOrders] = useState<KitchenOrder[]>([
    {
      id: "DM-1047",
      channel: "Walk-in",
      type: "Dine-in",
      items: [
        { name: "Crispy Chicken Rice", qty: 2 },
        { name: "Fresh Orange Fizz", qty: 1, note: "Less ice" },
      ],
      elapsed: 4,
      status: "Preparing",
    },
    {
      id: "DM-1045",
      channel: "Walk-in",
      type: "Takeout",
      items: [{ name: "Mood Booster Burger", qty: 1, note: "No pickles" }],
      elapsed: 9,
      status: "Ready",
    },
  ]);
  const [portalToast, setPortalToast] = useState("");
  const visible = access[role];
  const initials = userName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  // Module -> address bar
  useEffect(() => {
    const target = `${basePath}/${MODULE_SLUGS[module]}`;
    if (window.location.pathname !== target) window.history.pushState({ dm: true }, "", target);
  }, [module]);
  // Back/Forward buttons -> module
  useEffect(() => {
    const onPop = () => {
      const next = moduleFromPath(window.location.pathname);
      if (next && visible.includes(next)) setModule(next);
      else
        // This login is not allowed to open that page: stay where we are.
        window.history.replaceState({ dm: true }, "", `${basePath}/${MODULE_SLUGS[moduleRef.current]}`);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [visible]);
  const chooseRole = (next: Role) => {
    setRole(next);
    setModule(access[next][0]);
  };
  const open = (next: Module) => {
    setModule(next);
    setSidebar(false);
  };
  const notify = (message: string) => {
    setPortalToast(message);
    window.setTimeout(() => setPortalToast(""), message.startsWith("🔔") ? 7000 : 2600);
  };
  // Riders: pop up a message when the Admin assigns them a new delivery
  useRiderAlerts(riderName, role === "Delivery Rider", notify);
  const advanceKitchenOrder = (order: KitchenOrder, next: "Preparing" | "Ready") => {
    if (next === "Preparing") {
      setInventory((items) =>
        items.map((item) => {
          const burgerQty = order.items
            .filter((line) => line.name.includes("Burger"))
            .reduce((sum, line) => sum + line.qty, 0);
          const chickenQty = order.items
            .filter((line) => line.name.includes("Chicken"))
            .reduce((sum, line) => sum + line.qty, 0);
          const deduction =
            item.id === 1 || item.id === 3
              ? burgerQty
              : item.id === 2
                ? chickenQty
                : item.id === 17
                  ? 1
                  : 0;
          const stock = Math.max(0, item.stock - deduction);
          if (item.id === 1 && stock === 0) onSoldOutChange(true);
          return deduction ? { ...item, stock } : item;
        }),
      );
      setPortalToast("Ingredients deducted from inventory");
      window.setTimeout(() => setPortalToast(""), 2600);
    }
    if (order.id === "DM-1048") {
      onLiveStatusChange(
        next === "Preparing"
          ? "Preparing"
          : liveOrderType === "Delivery"
            ? "Ready"
            : "Ready for Pickup",
      );
    } else {
      setKitchenOrders((items) =>
        items.map((item) => (item.id === order.id ? { ...item, status: next } : item)),
      );
    }
  };
  const screen = useMemo(() => {
    if (module === "Dashboard") return <Dashboard open={open} />;
    if (module === "Orders")
      return (
        <OrdersModule
          liveStatus={liveStatus}
          liveOrderType={liveOrderType}
          onLiveStatusChange={onLiveStatusChange}
        />
      );
    if (module === "POS")
      return (
        <POSModule
          burgerSoldOut={soldOut}
          onSend={(order) => {
            setKitchenOrders((items) => [order, ...items]);
            setModule("Kitchen Queue");
          }}
        />
      );
    if (module === "Kitchen Queue")
      return (
        <KitchenQueueModule
          orders={kitchenOrders}
          liveStatus={liveStatus}
          liveOrderType={liveOrderType}
          onAdvance={advanceKitchenOrder}
        />
      );
    if (module === "Menu") return <MenuModule autoSoldOut={soldOut} />;
    if (module === "Promos")
      return (
        <PromosModule
          promos={promos}
          onChange={onPromosChange}
          photos={photoOptions}
          notify={notify}
        />
      );
    if (module === "Recipes") return <RecipesModule />;
    if (module === "Inventory")
      return (
        <InventoryModule items={inventory} setItems={setInventory} onSoldOut={onSoldOutChange} />
      );
    if (module === "Suppliers") return <SuppliersModule />;
    if (module === "Customers") return <CustomersModule />;
    if (module === "Deliveries")
      return role === "Delivery Rider" ? (
        <RiderDeliveries rider={riderName} notify={notify} />
      ) : (
        <DeliveriesModule notify={notify} />
      );
    if (module === "Sales") return <SalesPage />;
    if (module === "Reports") return <ReportsModule />;
    if (module === "Staff & Roles") return <StaffRolesModule role={role} />;
    if (module === "Settings") return <SettingsModule />;
    return <Dashboard open={open} />;
  }, [module, role, liveStatus, liveOrderType, soldOut, inventory, kitchenOrders, promos, photoOptions, riderName]);
  return (
    <div className="staff-portal">
      <aside className={`sp-sidebar ${sidebar ? "open" : ""}`}>
        <div className="sp-brand">
          <span>DM</span>
          <div>
            <b>
              Daily <em>Moods</em>
            </b>
            <small>{mode === "admin" ? "ADMIN PORTAL" : mode === "staff" ? "STAFF" : "DELIVERY RIDER"}</small>
          </div>
          <button onClick={() => setSidebar(false)}>×</button>
        </div>
        <nav>
          {visible.map((name) => (
            <button
              key={name}
              className={module === name ? "active" : ""}
              onClick={() => open(name)}
            >
              <Glyph name={name} />
              <span>{name}</span>
              {name === "Orders" && <i>2</i>}
            </button>
          ))}
        </nav>
        <div className="sp-sidebar-user">
          <span>{initials}</span>
          <div>
            <b>{userName}</b>
            <small>{role}</small>
          </div>
          <button onClick={onLogout}>↪</button>
        </div>
      </aside>
      {sidebar && (
        <button
          className="sp-sidebar-shade"
          onClick={() => setSidebar(false)}
          aria-label="Close navigation"
        />
      )}
      <div className="sp-main">
        <header className={`sp-topbar ${mode === "admin" ? "" : "simple"}`}>
          <button className="sp-menu-button" onClick={() => setSidebar(true)}>
            ☰
          </button>
          {mode === "admin" && (
            <div className="sp-top-search">
              ⌕ <input placeholder="Search orders, customers, menu…" />
            </div>
          )}
          <div className="sp-top-actions">
            {role === "Delivery Rider" ? (
              <RiderBell rider={riderName} />
            ) : (
              mode === "admin" && (
                <button className="sp-notification">
                  ♢<i>3</i>
                </button>
              )
            )}
            {mode === "admin" && (
              <label>
                <span>View as</span>
                <select value={role} onChange={(e) => chooseRole(e.target.value as Role)}>
                  {(Object.keys(access) as Role[]).map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            )}
            <span className="sp-avatar">{initials}</span>
          </div>
        </header>
        <main className="sp-content">{screen}</main>
      </div>
      {portalToast && (
        <div className="sp-toast">
          {portalToast.startsWith("🔔") ? portalToast : `✓ ${portalToast}`}
        </div>
      )}
    </div>
  );
}
