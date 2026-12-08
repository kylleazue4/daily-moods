/** front = counter and POS, back = kitchen. */
export type Role = "customer" | "front" | "back" | "admin";
export type EmployeeRole = Exclude<Role, "customer">;
export type PayMethod = "cash" | "card" | "gcash" | "maya";

export type User = {
  id: string;
  role: Role;
  name: string;
  email: string;
  phone: string;
  /** Suspended (employee) or banned (customer). */
  blocked: boolean;
  mustChangePassword: boolean;
  createdAt: string;
};

export type Ingredient = { stockId: string; qty: number };

export type Product = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  image: string;
  /** false = temporarily hidden from ordering. */
  active: boolean;
  /** How many can be made from current stock (999 = not tracked). */
  maxQty: number;
  /** Stock used per piece. Only loaded for admins. */
  recipe: Ingredient[];
};

export type StockItem = {
  id: string;
  name: string;
  unit: string;
  qty: number;
  reorderLevel: number;
  unitCost: number;
  supplier: string;
};

export type Restock = {
  id: string;
  stockId: string;
  qty: number;
  cost: number;
  status: "ordered" | "received" | "cancelled";
  createdAt: string;
};

export type StockDump = {
  id: string;
  stockId: string;
  qty: number;
  cost: number;
  reason: string;
  dumpedBy: string;
  createdAt: string;
};

export type OrderStatus = "placed" | "preparing" | "ready" | "cancelled";

export type OrderLine = {
  id: string;
  productId: string | null;
  name: string;
  category: string;
  price: number;
  qty: number;
};

export type Order = {
  id: string;
  number: string;
  channel: "online" | "walk_in";
  customerId?: string;
  customerName: string;
  cashierName?: string;
  cashierId?: string;
  preparedBy?: string;
  preparedAt?: string;
  orderType: "pickup" | "dine_in" | "take_out";
  lines: OrderLine[];
  total: number;
  /** Unset until a pay-at-pickup order is collected. */
  method?: PayMethod;
  payment: "unpaid" | "paid" | "refunded";
  cashReceived?: number;
  status: OrderStatus;
  pickupAt?: string;
  note: string;
  createdAt: string;
};

export type StoreInfo = { address: string; hours: string; heroImage: string };

export type Db = {
  store: StoreInfo;
  products: Product[];
  bestSellers: string[];
  orders: Order[];
  stock: StockItem[];
  restocks: Restock[];
  dumps: StockDump[];
  users: User[];
};
