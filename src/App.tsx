import { FormEvent, Fragment, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import StaffPortal, { type PhotoOption, type Promo } from "./StaffPortal";
import { drinkArt } from "./drinkArt";
import {
  SAVED_KEYS,
  STORE_KEYS,
  loadSaved,
  staffSeed,
  usePersistentState,
  useSharedState,
} from "./sharedData";

type Page =
  | "home"
  | "menu"
  | "cart"
  | "checkout"
  | "gcash"
  | "confirmation"
  | "tracking"
  | "orders"
  | "account"
  | "login"
  | "register"
  | "profile"
  | "forgot"
  | "about"
  | "staff"
  | "staffPortal"
  | "teamLogin"
  | "teamPortal"
  | "riderLogin"
  | "riderPortal";

// Each screen has its own web address, so the browser Back/Forward buttons and Refresh work.
const PAGE_PATHS: Record<Page, string> = {
  home: "/",
  menu: "/menu",
  cart: "/cart",
  checkout: "/checkout",
  gcash: "/payment",
  confirmation: "/order-confirmed",
  tracking: "/track-order",
  orders: "/orders",
  account: "/account",
  login: "/login",
  register: "/register",
  profile: "/complete-profile",
  forgot: "/forgot-password",
  about: "/about",
  staff: "/staff/login", // Admin login
  staffPortal: "/staff/dashboard", // Admin portal
  teamLogin: "/team/login", // Staff login (POS + Kitchen Queue)
  teamPortal: "/team/pos",
  riderLogin: "/rider/login", // Delivery rider login
  riderPortal: "/rider/deliveries",
};
// Each portal lives under its own address prefix.
const PORTAL_PREFIX: Partial<Record<Page, string>> = {
  staffPortal: "/staff",
  teamPortal: "/team",
  riderPortal: "/rider",
};
// Screens that need a logged-in customer (login is not remembered after a refresh yet).
const MEMBER_ONLY: Page[] = ["cart", "checkout", "gcash", "confirmation", "tracking", "profile"];
const AUTH_PAGES: Page[] = ["login", "register", "profile", "forgot"];
const cleanPath = (path: string) => path.replace(/\/+$/, "") || "/";
function pageFromPath(pathname: string): Page {
  const path = cleanPath(pathname);
  if (path === "/staff/login") return "staff";
  if (path === "/staff" || path.startsWith("/staff/")) return "staffPortal";
  if (path === "/team/login") return "teamLogin";
  if (path === "/team" || path.startsWith("/team/")) return "teamPortal";
  if (path === "/rider/login") return "riderLogin";
  if (path === "/rider" || path.startsWith("/rider/")) return "riderPortal";
  return (Object.keys(PAGE_PATHS) as Page[]).find((key) => PAGE_PATHS[key] === path) ?? "home";
}
function urlMatches(page: Page, pathname: string) {
  const path = cleanPath(pathname);
  const prefix = PORTAL_PREFIX[page];
  if (prefix) return path.startsWith(`${prefix}/`) && path !== `${prefix}/login`;
  return path === PAGE_PATHS[page];
}
function initialPage(): Page {
  const page = pageFromPath(window.location.pathname);
  // What was remembered from the last visit (see SAVED_KEYS)
  const customerIn = loadSaved<boolean>(SAVED_KEYS.loggedIn, false);
  const adminIn = loadSaved<boolean>(SAVED_KEYS.admin, false);
  const teamIn = loadSaved<string | null>(SAVED_KEYS.team, null);
  const riderIn = loadSaved<string | null>(SAVED_KEYS.rider, null);
  if (MEMBER_ONLY.includes(page)) return customerIn && page !== "profile" ? page : "login";
  if (["login", "register", "forgot"].includes(page) && customerIn) return "menu";
  if (page === "staffPortal") return adminIn ? page : "staff";
  if (page === "teamPortal") return teamIn ? page : "teamLogin";
  if (page === "riderPortal") return riderIn ? page : "riderLogin";
  if (page === "staff" && adminIn) return "staffPortal";
  if (page === "teamLogin" && teamIn) return "teamPortal";
  if (page === "riderLogin" && riderIn) return "riderPortal";
  return page;
}

type Item = {
  id: number;
  name: string;
  category: string;
  description: string;
  price: number;
  image: string;
  available: boolean;
  tag?: string;
};

// Top 5 best-selling items, best first (sample sales ranking - the real one will come from orders).
const BEST_SELLER_IDS = [1, 2, 3, 4, 5];
// Best sellers in the Drinks category (its own section on the Home page), best first.
const DRINK_BEST_SELLER_IDS = [10, 4, 9, 13, 14];
const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th"];
const isBestSeller = (id: number) => BEST_SELLER_IDS.includes(id);
// The label shown on the Menu page and in the product popup.
const bestSellerLabel = (id: number) =>
  isBestSeller(id)
    ? "Bestseller"
    : DRINK_BEST_SELLER_IDS.includes(id)
      ? "Drinks bestseller"
      : undefined;

const photos = {
  hero: "https://images.unsplash.com/photo-1790356316623-75d958f790d5?auto=format&fit=crop&w=1800&q=88",
  burger:
    "https://images.unsplash.com/photo-1648775170273-dcbe48fb12a0?auto=format&fit=crop&w=1200&q=85",
  burger2:
    "https://images.unsplash.com/photo-1778221489553-9730e52f46fe?auto=format&fit=crop&w=1000&q=85",
  chicken:
    "https://images.unsplash.com/photo-1679279726946-a158b8bcaa23?auto=format&fit=crop&w=1000&q=85",
  chicken2:
    "https://images.unsplash.com/photo-1788090485545-26c4d90f9c9f?auto=format&fit=crop&w=1000&q=85",
  sandwich:
    "https://images.unsplash.com/photo-1709689156424-16fe0e05b47b?auto=format&fit=crop&w=1000&q=85",
  sandwich2:
    "https://images.unsplash.com/photo-1709689155464-90d6ca1e9f62?auto=format&fit=crop&w=1000&q=85",
  drink:
    "https://images.unsplash.com/photo-1602748707705-d886a98bbfc0?auto=format&fit=crop&w=1000&q=85",
  drink2:
    "https://images.unsplash.com/photo-1697479815895-23ea2934711a?auto=format&fit=crop&w=1000&q=85",
};

// Promo cards on the Home page. Staff can add, edit, hide, or delete them in Staff Portal > Promos.
const initialPromos: Promo[] = [
  {
    id: 1,
    label: "WEEKDAY TREAT",
    title: "Free drink with\nany rice meal",
    details: "Monday to Thursday, 2–5 PM",
    button: "Order a meal",
    photo: photos.drink,
    style: "mustard",
    active: true,
  },
  {
    id: 2,
    label: "SHARE THE MOOD",
    title: "2 burgers for ₱299",
    details: "Perfect for sharing. Or not.",
    button: "Get the deal",
    photo: photos.burger2,
    style: "cream",
    active: true,
  },
];
const promoPhotoOptions: PhotoOption[] = [
  { label: "Orange drink", src: photos.drink },
  { label: "Fruity drink", src: photos.drink2 },
  { label: "Two burgers", src: photos.burger2 },
  { label: "Burger stack", src: photos.burger },
  { label: "Chicken rice bowl", src: photos.chicken },
  { label: "Fried chicken meal", src: photos.chicken2 },
  { label: "Grilled sandwich", src: photos.sandwich },
  { label: "Sandwich", src: photos.sandwich2 },
];

const menuItems: Item[] = [
  {
    id: 1,
    name: "Mood Booster Burger",
    category: "Burgers",
    description: "Double smashed beef, cheddar, pickles, and our mood sauce.",
    price: 189,
    image: photos.burger,
    available: true,
  },
  {
    id: 2,
    name: "Crispy Chicken Rice",
    category: "Rice Meals",
    description: "Crunchy chicken, steamed rice, egg, and savory gravy.",
    price: 159,
    image: photos.chicken,
    available: true,
  },
  {
    id: 3,
    name: "Sunshine Club Sandwich",
    category: "Sandwiches",
    description: "Chicken, bacon, egg, lettuce, tomato, and house mayo.",
    price: 149,
    image: photos.sandwich,
    available: true,
  },
  {
    id: 4,
    name: "Fresh Orange Fizz",
    category: "Drinks",
    description: "Fresh orange, soda, and a bright citrus finish.",
    price: 79,
    image: photos.drink,
    available: true,
  },
  {
    id: 5,
    name: "Classic Cheeseburger",
    category: "Burgers",
    description: "Beef patty, melted cheese, onions, and burger sauce.",
    price: 139,
    image: photos.burger2,
    available: true,
  },
  {
    id: 6,
    name: "Chicken Teriyaki Bowl",
    category: "Rice Meals",
    description: "Grilled chicken, teriyaki glaze, sesame, and rice.",
    price: 169,
    image: photos.chicken2,
    available: false,
  },
  {
    id: 7,
    name: "Grilled Cheese Melt",
    category: "Sandwiches",
    description: "Golden sourdough with a three-cheese center.",
    price: 119,
    image: photos.sandwich2,
    available: true,
  },
  {
    id: 8,
    name: "Mango Citrus Cooler",
    category: "Drinks",
    description: "Mango, fresh citrus, and crushed ice.",
    price: 89,
    image: photos.drink2,
    available: false,
  },
  {
    id: 9,
    name: "Classic Milk Tea",
    category: "Drinks",
    description: "Creamy black tea with fresh milk and chewy tapioca pearls.",
    price: 89,
    image: drinkArt.classicMilkTea,
    available: true,
  },
  {
    id: 10,
    name: "Brown Sugar Milk Tea",
    category: "Drinks",
    description: "Fresh milk, caramelized brown sugar, and warm tapioca pearls.",
    price: 109,
    image: drinkArt.brownSugarMilkTea,
    available: true,
  },
  {
    id: 11,
    name: "Iced Caramel Macchiato",
    category: "Drinks",
    description: "Espresso over cold milk, finished with a caramel drizzle.",
    price: 129,
    image: drinkArt.icedCaramelMacchiato,
    available: true,
  },
  {
    id: 12,
    name: "Iced Americano",
    category: "Drinks",
    description: "Bold espresso over ice. Simple, strong, and refreshing.",
    price: 89,
    image: drinkArt.icedAmericano,
    available: true,
  },
  {
    id: 13,
    name: "Coke Float",
    category: "Drinks",
    description: "Ice-cold cola topped with a scoop of vanilla ice cream.",
    price: 79,
    image: drinkArt.cokeFloat,
    available: true,
  },
  {
    id: 14,
    name: "Lemon Iced Tea",
    category: "Drinks",
    description: "Brewed black tea, fresh lemon, and just enough sweetness.",
    price: 69,
    image: drinkArt.lemonIcedTea,
    available: true,
  },
  {
    id: 15,
    name: "Strawberry Milkshake",
    category: "Drinks",
    description: "Creamy strawberry shake topped with whipped cream.",
    price: 119,
    image: drinkArt.strawberryMilkshake,
    available: true,
  },
  {
    id: 16,
    name: "Mocha Frappe",
    category: "Drinks",
    description: "Blended coffee and chocolate with whipped cream on top.",
    price: 129,
    image: drinkArt.mochaFrappe,
    available: true,
  },
];

const money = (n: number) => `₱${n.toLocaleString()}`;

const iconPaths: Record<string, ReactNode> = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  cart: (
    <>
      <path d="M3 4h2l2.2 10.1a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L20 7H6" />
      <circle cx="10" cy="20" r="1" />
      <circle cx="18" cy="20" r="1" />
    </>
  ),
  home: (
    <>
      <path d="m3 11 9-8 9 8" />
      <path d="M5 10v10h14V10M9 20v-6h6v6" />
    </>
  ),
  menu: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  map: (
    <>
      <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  chevron: <path d="m9 18 6-6-6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  eye: (
    <>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  eyeoff: (
    <>
      <path d="m3 3 18 18" />
      <path d="M10.6 6.2A10 10 0 0 1 12 6c6.5 0 10 6 10 6a16 16 0 0 1-2.1 2.9M6.6 6.6A15 15 0 0 0 2 12s3.5 6 10 6c1.5 0 2.8-.3 3.9-.7" />
    </>
  ),
  back: <path d="m15 18-6-6 6-6" />,
  check: <path d="m5 12 4 4L19 6" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  sort: <path d="M8 6h12M8 12h9M8 18h6M4 4v16m0 0-2-2m2 2 2-2" />,
  trash: (
    <>
      <path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14" />
    </>
  ),
  logout: (
    <>
      <path d="M10 5H5v14h5M13 8l4 4-4 4M8 12h9" />
    </>
  ),
};

function Icon({
  name,
  size = 21,
  className = "",
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {iconPaths[name]}
    </svg>
  );
}

function Logo({ onClick, compact = false }: { onClick?: () => void; compact?: boolean }) {
  return (
    <button onClick={onClick} className="logo" aria-label="Daily Moods home">
      <span className="logo-mark">
        <span>DM</span>
      </span>
      {!compact && (
        <span className="logo-name">
          Daily <b>Moods</b>
        </span>
      )}
    </button>
  );
}

function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "green";
}) {
  return (
    <button className={`btn btn-${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}

function Header({
  page,
  go,
  cartCount,
  loggedIn,
  logout,
}: {
  page: Page;
  go: (p: Page) => void;
  cartCount: number;
  loggedIn: boolean;
  logout: () => void;
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  return (
    <header className="topbar">
      <div className="nav-inner">
        <Logo onClick={() => go("home")} />
        <nav className="desktop-links">
          <button className={page === "home" ? "active" : ""} onClick={() => go("home")}>
            Home
          </button>
          <button className={page === "menu" ? "active" : ""} onClick={() => go("menu")}>
            Menu
          </button>
        </nav>
        <div className="nav-actions">
          {loggedIn && (
            <button
              className={`cart-button ${page === "cart" ? "active" : ""}`}
              onClick={() => go("cart")}
              aria-label={`Cart with ${cartCount} items`}
            >
              <Icon name="cart" />
              <span className="cart-label">Cart</span>
              {cartCount > 0 && <span className="badge">{cartCount}</span>}
            </button>
          )}
          {!loggedIn ? (
            <div className="guest-actions">
              <Button className="nav-login" onClick={() => go("login")}>
                Log In
              </Button>
              <Button className="nav-signup" onClick={() => go("register")}>
                Sign Up
              </Button>
            </div>
          ) : (
            <div className="profile-wrap">
              <button
                className="avatar"
                onClick={() => setProfileOpen(!profileOpen)}
                aria-label="Open account menu"
              >
                MJ
              </button>
              {profileOpen && (
                <div className="profile-menu">
                  <div className="profile-line">
                    <span className="avatar small">MJ</span>
                    <span>
                      <b>Maria Jose</b>
                      <small>maria@example.com</small>
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      go("account");
                      setProfileOpen(false);
                    }}
                  >
                    <Icon name="user" size={18} /> My account
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      setProfileOpen(false);
                    }}
                  >
                    <Icon name="logout" size={18} /> Log out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function BottomNav({
  page,
  go,
  count,
  loggedIn,
}: {
  page: Page;
  go: (p: Page) => void;
  count: number;
  loggedIn: boolean;
}) {
  const allLinks: [Page, string, string][] = [
    ["home", "home", "Home"],
    ["menu", "menu", "Menu"],
    ["cart", "cart", "Cart"],
    ["orders", "receipt", "Orders"],
    ["account", "user", "Account"],
  ];
  const links = loggedIn ? allLinks : allLinks.filter(([p]) => p !== "cart");
  return (
    <nav className="bottom-nav" style={{ gridTemplateColumns: `repeat(${links.length}, 1fr)` }}>
      {links.map(([p, icon, label]) => (
        <button key={p} className={page === p ? "active" : ""} onClick={() => go(p)}>
          <span className="bottom-icon">
            <Icon name={icon} size={21} />
            {p === "cart" && count > 0 && <span className="mini-badge">{count}</span>}
          </span>
          <small>{label}</small>
        </button>
      ))}
    </nav>
  );
}

function CategoryChips({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="chips" role="tablist">
      {["All", "Burgers", "Rice Meals", "Sandwiches", "Drinks"].map((c) => (
        <button key={c} className={value === c ? "active" : ""} onClick={() => onChange(c)}>
          {c}
        </button>
      ))}
    </div>
  );
}

function ProductCard({
  item,
  open,
  add,
  order,
  hideTag = false,
}: {
  item: Item;
  open: () => void;
  add: () => void;
  order: () => void;
  hideTag?: boolean;
}) {
  const label = bestSellerLabel(item.id) ?? item.tag;
  return (
    <article className={`product-card ${!item.available ? "sold" : ""}`}>
      <button className="product-image" onClick={open} disabled={!item.available}>
        <img src={item.image} alt={item.name} />
        {!hideTag && label && item.available && <span className="item-tag">{label}</span>}
        <span className={`availability ${item.available ? "" : "unavailable"}`}>
          {item.available ? "Available" : "Sold out"}
        </span>
      </button>
      <div className="product-body">
        <button className="product-title" onClick={open} disabled={!item.available}>
          {item.name}
        </button>
        <p>{item.description}</p>
        <div className="product-footer">
          <strong>{money(item.price)}</strong>
        </div>
        <div className="product-actions">
          <Button onClick={order} disabled={!item.available}>
            Order Now
          </Button>
          <Button variant="outline" onClick={add} disabled={!item.available}>
            Add to Cart
          </Button>
        </div>
      </div>
    </article>
  );
}

function SectionTitle({
  eyebrow,
  title,
  action,
}: {
  eyebrow?: string;
  title: string;
  action?: () => void;
}) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <small>{eyebrow}</small>}
        <h2>{title}</h2>
      </div>
      {action && (
        <button onClick={action}>
          See all <Icon name="chevron" size={17} />
        </button>
      )}
    </div>
  );
}

function Home({
  go,
  open,
  add,
  order,
  burgerSoldOut,
  promos,
}: {
  go: (p: Page) => void;
  open: (i: Item) => void;
  add: (i: Item) => void;
  order: (i: Item) => void;
  burgerSoldOut: boolean;
  promos: Promo[];
}) {
  const livePromos = promos.filter((promo) => promo.active);
  // One row of ranked cards: big number beside each card (1 = best).
  const renderRanked = (ids: number[], what: string) =>
    ids.map((id, index) => {
      const base = menuItems.find((m) => m.id === id)!;
      const i = base.id === 1 && burgerSoldOut ? { ...base, available: false } : base;
      return (
        <div className="rank-item" key={i.id}>
          <span className="rank-number" role="img" aria-label={`${ORDINALS[index]} ${what}`}>
            {index + 1}
          </span>
          <ProductCard
            item={i}
            hideTag
            open={() => open(i)}
            add={() => add(i)}
            order={() => order(i)}
          />
        </div>
      );
    });
  // The numbers count the real menu items, so they always match the Menu page.
  const countOf = (category: string) => menuItems.filter((m) => m.category === category).length;
  const categories = [
    { name: "Burgers", detail: `${countOf("Burgers")} favorites`, image: photos.burger },
    { name: "Rice Meals", detail: `${countOf("Rice Meals")} hearty meals`, image: photos.chicken },
    { name: "Sandwiches", detail: `${countOf("Sandwiches")} fresh picks`, image: photos.sandwich },
    { name: "Drinks", detail: `${countOf("Drinks")} cool drinks`, image: photos.drink },
  ];
  return (
    <>
      <main className="home-page">
        <div className="hero-composition">
          <section className="hero">
            <div
              className="hero-visual"
              role="img"
              aria-label="A table filled with freshly prepared Daily Moods food"
              style={{ backgroundImage: `url(${photos.hero})` }}
            >
              <div className="hero-shade" />
              <div className="hero-content">
                <span className="hero-kicker">FRESHLY MADE · EVERY DAY</span>
                <h1>
                  GOOD FOOD FOR
                  <br />
                  EVERY MOOD.
                </h1>
                <p>
                  Crave-worthy burgers, satisfying rice meals, stacked sandwiches, and refreshing
                  drinks—made fresh when you order.
                </p>
                <Button onClick={() => go("menu")}>
                  ORDER NOW <Icon name="chevron" size={18} />
                </Button>
              </div>
            </div>
          </section>
          <section className="quick-info">
            <div>
              <span className="info-icon">
                <Icon name="clock" />
              </span>
              <span>
                <small>Store hours</small>
                <b>10:00 AM – 10:00 PM</b>
                <em>Open now</em>
              </span>
            </div>
            <div>
              <span className="info-icon">
                <Icon name="map" />
              </span>
              <span>
                <small>Our location</small>
                <b>Sta. Rosa, Laguna</b>
                <button>
                  Get directions <Icon name="chevron" size={13} />
                </button>
              </span>
            </div>
          </section>
        </div>
        <section className="content-section category-section">
          <SectionTitle eyebrow="WHAT ARE YOU CRAVING?" title="Browse by category" />
          <div className="category-cards">
            {categories.map((category) => (
              <button key={category.name} className="category-card" onClick={() => go("menu")}>
                <img src={category.image} alt="" />
                <span>
                  <b>{category.name}</b>
                  <small>{category.detail}</small>
                </span>
                <i>
                  <Icon name="chevron" size={18} />
                </i>
              </button>
            ))}
          </div>
        </section>
        <section className="content-section">
          <SectionTitle eyebrow="CUSTOMER FAVORITES" title="Top 5 best sellers" />
          <div className="horizontal-products">{renderRanked(BEST_SELLER_IDS, "best seller")}</div>
        </section>
        <section className="content-section">
          <SectionTitle eyebrow="COOL PICKS" title="Best sellers in drinks" />
          <div className="horizontal-products">
            {renderRanked(DRINK_BEST_SELLER_IDS, "best selling drink")}
          </div>
        </section>
        {livePromos.length > 0 && (
          <section className="content-section promo-section">
            <SectionTitle eyebrow="SAVE A LITTLE, ENJOY A LOT" title="Today's promos" />
            <div className={`promo-grid ${livePromos.length === 1 ? "single" : ""}`}>
              {livePromos.map((promo) => (
                <article
                  className={`promo ${promo.style === "mustard" ? "orange" : "cream"}`}
                  key={promo.id}
                >
                  <div>
                    <span>{promo.label}</span>
                    <h3>
                      {promo.title.split("\n").map((line, index, lines) => (
                        <Fragment key={index}>
                          {line}
                          {index < lines.length - 1 && <br />}
                        </Fragment>
                      ))}
                    </h3>
                    <p>{promo.details}</p>
                    <button onClick={() => go("menu")}>
                      {promo.button} <Icon name="chevron" size={16} />
                    </button>
                  </div>
                  {promo.photo && <img src={promo.photo} alt="" />}
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}

function MenuPage({
  open,
  add,
  order,
  burgerSoldOut,
}: {
  open: (i: Item) => void;
  add: (i: Item) => void;
  order: (i: Item) => void;
  burgerSoldOut: boolean;
}) {
  const [cat, setCat] = useState("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("Featured");
  const filtered = useMemo(
    () =>
      menuItems
        .map((item) => (item.id === 1 && burgerSoldOut ? { ...item, available: false } : item))
        .filter(
          (i) =>
            (cat === "All" || i.category === cat) &&
            `${i.name} ${i.description}`.toLowerCase().includes(search.toLowerCase()),
        )
        .sort((a, b) =>
          sort === "Price: Low to high"
            ? a.price - b.price
            : sort === "Price: High to low"
              ? b.price - a.price
              : a.id - b.id,
        ),
    [cat, search, sort, burgerSoldOut],
  );
  return (
    <main className="page-shell menu-page">
      <div className="page-heading">
        <div>
          <span>MADE FRESH WHEN YOU ORDER</span>
          <h1>Our menu</h1>
          <p>There’s something delicious for every mood.</p>
        </div>
      </div>
      <CategoryChips value={cat} onChange={setCat} />
      <div className="menu-tools">
        <label className="menu-search">
          <Icon name="search" size={19} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search our menu"
          />
        </label>
        <label className="sort-select">
          <Icon name="sort" size={18} />
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option>Featured</option>
            <option>Price: Low to high</option>
            <option>Price: High to low</option>
          </select>
        </label>
      </div>
      <div className="results-line">
        <b>{cat}</b>
        <span>{filtered.length} items</span>
      </div>
      {filtered.length ? (
        <div className="product-grid">
          {filtered.map((i) => (
            <ProductCard key={i.id} item={i} open={() => open(i)} add={() => add(i)} order={() => order(i)} />
          ))}
        </div>
      ) : (
        <Empty icon="search" title="No dishes found" text="Try another search or category." />
      )}
    </main>
  );
}

function ItemModal({
  item,
  close,
  add,
  order,
}: {
  item: Item;
  close: () => void;
  add: (item: Item, quantity: number) => void;
  order: (item: Item, quantity: number) => void;
}) {
  const [qty, setQty] = useState(1);
  const [size, setSize] = useState("Regular");
  const [addons, setAddons] = useState<string[]>([]);
  const addonPrice = addons.length * 25 + (size === "Large" ? 40 : 0);
  const toggle = (x: string) =>
    setAddons((a) => (a.includes(x) ? a.filter((v) => v !== x) : [...a, x]));
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.currentTarget === e.target && close()}>
      <div className="item-modal" role="dialog" aria-modal="true">
        <button className="modal-close" onClick={close}>
          <Icon name="close" />
        </button>
        <div className="modal-photo">
          <img src={item.image} alt={item.name} />
          {bestSellerLabel(item.id) && <span className="item-tag">{bestSellerLabel(item.id)}</span>}
        </div>
        <div className="modal-content">
          <small>{item.category}</small>
          <h2>{item.name}</h2>
          <p className="modal-desc">{item.description} Prepared fresh when you order.</p>
          <strong className="modal-price">{money(item.price)}</strong>
          <fieldset>
            <legend>
              Choose your size <span>Required</span>
            </legend>
            {["Regular", "Large"].map((s) => (
              <label key={s} className={size === s ? "selected" : ""}>
                <input type="radio" checked={size === s} onChange={() => setSize(s)} />
                <span>{s}</span>
                <b>{s === "Large" ? "+₱40" : "Included"}</b>
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>
              Add something extra <em>Optional</em>
            </legend>
            {(item.category === "Drinks"
              ? ["Extra tapioca pearls", "Extra espresso shot", "Whipped cream"]
              : ["Extra cheese", "Sunny-side egg", "Crispy bacon"]
            ).map((a) => (
              <label key={a} className={addons.includes(a) ? "selected" : ""}>
                <input type="checkbox" checked={addons.includes(a)} onChange={() => toggle(a)} />
                <span>{a}</span>
                <b>+₱25</b>
              </label>
            ))}
          </fieldset>
          <label className="instructions">
            <span>
              Special instructions <em>Optional</em>
            </span>
            <textarea placeholder="e.g. No onions, sauce on the side..." />
          </label>
          <div className="modal-action">
            <div className="stepper">
              <button onClick={() => setQty(Math.max(1, qty - 1))}>
                <Icon name="minus" size={17} />
              </button>
              <b>{qty}</b>
              <button onClick={() => setQty(qty + 1)}>
                <Icon name="plus" size={17} />
              </button>
            </div>
            <div className="modal-buttons">
              <Button variant="outline" onClick={() => add(item, qty)}>
                Add to cart
              </Button>
              <Button onClick={() => order(item, qty)}>
                Order now · {money((item.price + addonPrice) * qty)}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CartPage({
  cart,
  update,
  remove,
  checkout,
  go,
}: {
  cart: Record<number, number>;
  update: (id: number, n: number) => void;
  remove: (id: number) => void;
  checkout: () => void;
  go: (p: Page) => void;
}) {
  const [notes, setNotes] = useState("");
  const lines = menuItems.filter((i) => cart[i.id]);
  const subtotal = lines.reduce((s, i) => s + i.price * cart[i.id], 0);
  if (!lines.length)
    return (
      <main className="page-shell">
        <Empty
          icon="cart"
          title="Your cart is waiting"
          text="Add something delicious from our menu."
          action={<Button onClick={() => go("menu")}>Browse the menu</Button>}
        />
      </main>
    );
  return (
    <main className="page-shell cart-page">
      <div className="page-heading">
        <div>
          <span>ALMOST THERE</span>
          <h1>Your cart</h1>
          <p>Review your order before checkout.</p>
        </div>
      </div>
      <div className="cart-layout">
        <section className="cart-list">
          <div className="cart-list-head">
            <b>Your order</b>
            <span>{lines.reduce((a, i) => a + cart[i.id], 0)} items</span>
          </div>
          {lines.map((i) => (
            <article className="cart-row" key={i.id}>
              <img src={i.image} alt="" />
              <div className="cart-name">
                <b>{i.name}</b>
                <span>
                  Regular
                  {i.id === 1 ? " · Extra cheese · Crispy bacon" : " · No add-ons"}
                </span>
                <button onClick={() => remove(i.id)}>
                  <Icon name="trash" size={15} /> Remove
                </button>
              </div>
              <div className="stepper">
                <button onClick={() => update(i.id, cart[i.id] - 1)}>
                  <Icon name="minus" size={15} />
                </button>
                <b>{cart[i.id]}</b>
                <button onClick={() => update(i.id, cart[i.id] + 1)}>
                  <Icon name="plus" size={15} />
                </button>
              </div>
              <strong>{money(i.price * cart[i.id])}</strong>
            </article>
          ))}
          <button className="add-more" onClick={() => go("menu")}>
            <Icon name="plus" size={17} /> Add more items
          </button>
          <label className="cart-notes">
            <span>
              Order notes <em>Optional</em>
            </span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anything we should know about your order?"
            />
          </label>
        </section>
        <aside className="summary">
          <h3>Order summary</h3>
          <div>
            <span>Subtotal</span>
            <b>{money(subtotal)}</b>
          </div>
          <hr />
          <div className="total">
            <span>Subtotal</span>
            <b>{money(subtotal)}</b>
          </div>
          <Button onClick={checkout}>Proceed to checkout</Button>
          <p>
            <Icon name="check" size={15} /> Secure checkout · Made fresh
          </p>
        </aside>
      </div>
      <div className="mobile-checkout">
        <span>
          <small>Subtotal</small>
          <b>{money(subtotal)}</b>
        </span>
        <Button onClick={checkout}>Checkout</Button>
      </div>
    </main>
  );
}

function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: string;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span>
        <Icon name={icon} size={32} />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  );
}

function CheckoutPrompt({ close, go }: { close: () => void; go: (p: Page) => void }) {
  return (
    <div className="modal-backdrop">
      <div className="prompt-modal">
        <button className="modal-close" onClick={close}>
          <Icon name="close" />
        </button>
        <span className="prompt-icon">
          <Icon name="user" size={28} />
        </span>
        <h2>Log in needed</h2>
        <p>
          Please log in or create an account to order. Your pick will be added right after you log
          in, and you can keep browsing the full menu anytime.
        </p>
        <Button onClick={() => go("login")}>Log in to continue</Button>
        <Button variant="outline" onClick={() => go("register")}>
          Create an account
        </Button>
        <button className="text-link" onClick={close}>
          Keep browsing
        </button>
      </div>
    </div>
  );
}

function GooglePopup({ close, choose }: { close: () => void; choose: (fresh: boolean) => void }) {
  return (
    <div className="modal-backdrop google-backdrop">
      <div className="google-popup">
        <div className="google-head">
          <GoogleG />
          <span>Sign in with Google</span>
          <button onClick={close}>
            <Icon name="close" size={19} />
          </button>
        </div>
        <div className="google-body">
          <h2>Choose an account</h2>
          <p>
            to continue to <b>Daily Moods</b>
          </p>
          <button className="google-account" onClick={() => choose(false)}>
            <span className="g-avatar purple">MJ</span>
            <span>
              <b>Maria Jose</b>
              <small>maria.jose@gmail.com</small>
            </span>
          </button>
          <button className="google-account" onClick={() => choose(true)}>
            <span className="g-avatar photo">CL</span>
            <span>
              <b>Carlo Lim</b>
              <small>carlo.lim@gmail.com</small>
            </span>
          </button>
          <button className="google-account" onClick={() => choose(true)}>
            <span className="g-avatar outline">
              <Icon name="user" size={19} />
            </span>
            <span>
              <b>Use another account</b>
            </span>
          </button>
        </div>
        <div className="google-foot">
          Before using this app, you can review Daily Moods’ privacy policy and terms of service.
        </div>
      </div>
    </div>
  );
}

function GoogleG() {
  return (
    <svg className="google-g" width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function AuthLayout({
  mode,
  go,
  onSuccess,
  openGoogle,
}: {
  mode: "login" | "register";
  go: (p: Page) => void;
  onSuccess: (name: string) => void;
  openGoogle: () => void;
}) {
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState("");
  const [firstName, setFirstName] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) return setError("Please enter a valid email address.");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    if (mode === "login" && password.toLowerCase() === "wrongpass")
      return setError("That password is incorrect. Please try again.");
    if (mode === "register" && email.toLowerCase() === "maria@example.com")
      return setError("This email is already registered. Log in instead.");
    if (mode === "register" && password !== confirm)
      return setError("Passwords do not match. Please try again.");
    setError("");
    onSuccess(mode === "login" ? "Maria" : firstName || "Friend");
  };
  return (
    <main className="auth-page">
      <div className="auth-brand">
        <Logo onClick={() => go("home")} />
        <h1>
          {mode === "login" ? "Fresh food, made just for you." : "Good moods start with good food."}
        </h1>
        <p>
          {mode === "login"
            ? "Your favorites, made fresh and delivered with care."
            : "Create your account for faster checkout and easy order tracking."}
        </p>
        <div className="brand-pills">
          <span>
            <Icon name="check" size={15} /> Made to order
          </span>
          <span>
            <Icon name="check" size={15} /> Easy checkout
          </span>
        </div>
      </div>
      <div className="auth-card-wrap">
        <form className="auth-card" onSubmit={submit}>
          <div className="auth-card-head">
            <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
            <p>
              {mode === "login"
                ? "Log in to order your Daily Moods favorites."
                : "It only takes a minute."}
            </p>
          </div>
          {error && (
            <div className="form-error">
              <Icon name="info" size={18} />
              <span>
                {error}{" "}
                {error.includes("registered") && (
                  <button type="button" onClick={() => go("login")}>
                    Log in instead
                  </button>
                )}
              </span>
            </div>
          )}
          {mode === "register" && (
            <div className="form-row">
              <label>
                <span>First name</span>
                <input
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                />
              </label>
              <label>
                <span>Last name</span>
                <input required placeholder="Last name" />
              </label>
            </div>
          )}
          <label>
            <span>Email address</span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="you@example.com"
              required
            />
          </label>
          {mode === "register" && (
            <label>
              <span>Mobile number</span>
              <div className="phone-input">
                <b>+63</b>
                <input required inputMode="numeric" placeholder="917 123 4567" />
              </div>
            </label>
          )}
          <label>
            <span>Password</span>
            <div className="password-input">
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type={show ? "text" : "password"}
                placeholder={mode === "login" ? "Enter your password" : "At least 8 characters"}
                required
              />
              <button type="button" onClick={() => setShow(!show)}>
                <Icon name={show ? "eyeoff" : "eye"} size={19} />
              </button>
            </div>
            {mode === "register" && password && (
              <div className="strength">
                <span className={password.length >= 3 ? "on" : ""} />
                <span className={password.length >= 6 ? "on" : ""} />
                <span className={password.length >= 9 ? "on" : ""} />
                <small>
                  {password.length >= 9 ? "Strong" : password.length >= 6 ? "Good" : "Too short"}
                </small>
              </div>
            )}
          </label>
          {mode === "login" ? (
            <button type="button" className="forgot-link" onClick={() => go("forgot")}>
              Forgot password?
            </button>
          ) : (
            <label>
              <span>Confirm password</span>
              <input
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                type="password"
                placeholder="Re-enter your password"
                required
              />
            </label>
          )}
          {mode === "register" && (
            <label className="terms">
              <input type="checkbox" required />
              <span>
                I agree to the <a>Terms</a> and <a>Privacy Policy</a>.
              </span>
            </label>
          )}
          <Button type="submit">{mode === "login" ? "Log In" : "Sign Up"}</Button>
          <div className="divider">
            <span>or</span>
          </div>
          <Button type="button" variant="secondary" className="google-btn" onClick={openGoogle}>
            <GoogleG />
            {mode === "login" ? "Continue" : "Sign up"} with Google
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => go(mode === "login" ? "register" : "login")}
          >
            {mode === "login" ? "Create new account" : "Already have an account? Log in"}
          </Button>
          {mode === "login" && (
            <button type="button" className="text-link browse" onClick={() => go("home")}>
              Continue browsing as guest
            </button>
          )}
        </form>
        <button className="back-store" onClick={() => go("home")}>
          <Icon name="back" size={17} /> Back to store
        </button>
      </div>
    </main>
  );
}

function CompleteProfile({ finish, go }: { finish: () => void; go: (p: Page) => void }) {
  return (
    <main className="auth-page centered">
      <div className="auth-card-wrap">
        <form
          className="auth-card profile-card"
          onSubmit={(e) => {
            e.preventDefault();
            finish();
          }}
        >
          <div className="auth-card-head">
            <div className="profile-photo">CL</div>
            <h2>Complete your profile</h2>
            <p>Just a few more details and you’re all set.</p>
          </div>
          <div className="prefilled">
            <span>
              <small>Name</small>
              <b>Carlo Lim</b>
            </span>
            <span>
              <small>Email</small>
              <b>carlo.lim@gmail.com</b>
            </span>
            <Icon name="check" size={20} />
          </div>
          <label>
            <span>Mobile number</span>
            <div className="phone-input">
              <b>+63</b>
              <input required placeholder="917 123 4567" />
            </div>
          </label>
          <label>
            <span>
              Default delivery address <em>Optional</em>
            </span>
            <textarea placeholder="House / Unit no., Street, Barangay, City" />
          </label>
          <Button type="submit">Finish Sign Up</Button>
          <button type="button" className="text-link" onClick={() => go("home")}>
            Cancel
          </button>
        </form>
      </div>
    </main>
  );
}

function ForgotPassword({ go }: { go: (p: Page) => void }) {
  const [step, setStep] = useState(0);
  const [show, setShow] = useState(false);
  const content = [
    {
      icon: "back",
      title: "Forgot your password?",
      text: "Enter your email and we'll send you a reset link.",
    },
    {
      icon: "check",
      title: "Check your email",
      text: "We sent a password reset link to maria@example.com.",
    },
    {
      icon: "user",
      title: "Create a new password",
      text: "Choose a strong password you haven’t used before.",
    },
    {
      icon: "check",
      title: "Password reset!",
      text: "Your password has been updated successfully.",
    },
  ][step];
  return (
    <main className="auth-page centered">
      <div className="auth-card-wrap">
        <div className="auth-card forgot-card">
          <span className={`forgot-icon ${step === 1 || step === 3 ? "success" : ""}`}>
            <Icon name={content.icon} size={25} />
          </span>
          <div className="auth-card-head">
            <h2>{content.title}</h2>
            <p>{content.text}</p>
          </div>
          {step === 0 && (
            <>
              <label>
                <span>Email address</span>
                <input type="email" defaultValue="maria@example.com" />
              </label>
              <Button onClick={() => setStep(1)}>Send reset link</Button>
            </>
          )}
          {step === 1 && (
            <>
              <div className="email-note">
                <b>Didn’t get the email?</b>
                <span>Check your spam folder or try again.</span>
              </div>
              <Button onClick={() => setStep(2)}>Open reset link</Button>
              <button className="text-link">Resend email</button>
            </>
          )}
          {step === 2 && (
            <>
              <label>
                <span>New password</span>
                <div className="password-input">
                  <input type={show ? "text" : "password"} placeholder="At least 8 characters" />
                  <button onClick={() => setShow(!show)}>
                    <Icon name="eye" size={18} />
                  </button>
                </div>
              </label>
              <label>
                <span>Confirm new password</span>
                <input type="password" placeholder="Re-enter new password" />
              </label>
              <Button onClick={() => setStep(3)}>Reset password</Button>
            </>
          )}
          {step === 3 && <Button onClick={() => go("login")}>Back to log in</Button>}
        </div>
        {step < 3 && (
          <button className="back-store" onClick={() => go("login")}>
            <Icon name="back" size={17} /> Back to log in
          </button>
        )}
      </div>
    </main>
  );
}

type PortalKind = "admin" | "staff" | "rider";
const PORTAL_LOGIN: Record<
  PortalKind,
  { top: string; title: string; text: string; placeholder: string; note: string; role: string }
> = {
  admin: {
    top: "Admin Portal",
    title: "Admin sign in",
    text: "Access the Daily Moods admin dashboard.",
    placeholder: "admin@dailymoods.ph",
    note: "Admin access is for the owner and managers only.",
    role: "Admin / Owner",
  },
  staff: {
    top: "Staff",
    title: "Staff sign in",
    text: "Open the POS and the Kitchen Queue.",
    placeholder: "staff@dailymoods.ph",
    note: "Staff accounts are created by the administrator.",
    role: "Staff",
  },
  rider: {
    top: "Delivery Rider",
    title: "Rider sign in",
    text: "See your deliveries and new assignments.",
    placeholder: "rider@dailymoods.ph",
    note: "Rider accounts are created by the administrator.",
    role: "Delivery Rider",
  },
};
const LOGIN_PAGE: Record<PortalKind, Page> = {
  admin: "staff",
  staff: "teamLogin",
  rider: "riderLogin",
};
const LOGIN_NAME: Record<PortalKind, string> = {
  admin: "Admin login",
  staff: "Staff login",
  rider: "Rider login",
};

// The three sign-in pages (Admin, Staff, Rider) share this one layout.
function PortalLogin({
  kind,
  go,
  onLogin,
}: {
  kind: PortalKind;
  go: (p: Page) => void;
  onLogin: (name: string) => void;
}) {
  const copy = PORTAL_LOGIN[kind];
  const [accounts] = useSharedState<string[][]>(STORE_KEYS.staff, staffSeed);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const demo =
    kind === "admin"
      ? []
      : accounts.filter(([, role, status]) => role === copy.role && status === "Active");
  const others = (Object.keys(LOGIN_NAME) as PortalKind[]).filter((name) => name !== kind);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (kind === "admin") {
      onLogin("Alex Rivera"); // the Admin login stays as it was: no checks yet
      return;
    }
    const address = email.trim().toLowerCase();
    if (!address || !password) {
      setError("Please enter your email and password.");
      return;
    }
    const account = accounts.find(([, , , mail]) => mail.toLowerCase() === address);
    if (!account) {
      setError("We couldn't find an account with that email.");
      return;
    }
    if (account[1] !== copy.role) {
      const right = (Object.keys(PORTAL_LOGIN) as PortalKind[]).find(
        (name) => PORTAL_LOGIN[name].role === account[1],
      );
      setError(
        `That is a ${account[1]} account. Please use the ${right ? LOGIN_NAME[right] : "correct login"} page instead.`,
      );
      return;
    }
    if (account[2] !== "Active") {
      setError("This account is inactive. Please ask the administrator.");
      return;
    }
    setError("");
    onLogin(account[0]);
  };
  return (
    <main className="staff-page">
      <div className="staff-top">
        <Logo onClick={() => go("home")} />
        <span>{copy.top}</span>
      </div>
      <form className="staff-card" onSubmit={submit}>
        <span className="staff-lock">
          <Icon name="user" size={25} />
        </span>
        <h1>{copy.title}</h1>
        <p>{copy.text}</p>
        <label>
          <span>Email address</span>
          <input
            type="email"
            placeholder={copy.placeholder}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          <span>Password</span>
          <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="staff-error" role="alert">
            {error}
          </p>
        )}
        <Button>Log In</Button>
        {demo.length > 0 && (
          <div className="staff-demo">
            <small>Demo accounts (any password works). Tap one to fill it in:</small>
            <div>
              {demo.map(([name, , , mail]) => (
                <button
                  type="button"
                  key={mail}
                  onClick={() => {
                    setEmail(mail);
                    setPassword("demo1234");
                    setError("");
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="staff-note">
          <Icon name="info" size={17} />
          <span>{copy.note}</span>
        </div>
        <div className="staff-switch">
          {others.map((name) => (
            <button type="button" key={name} onClick={() => go(LOGIN_PAGE[name])}>
              {LOGIN_NAME[name]}
            </button>
          ))}
        </div>
        <button type="button" className="back-store" onClick={() => go("home")}>
          <Icon name="back" size={17} /> Back to customer store
        </button>
      </form>
    </main>
  );
}

function CheckoutPage({
  cart,
  go,
  complete,
}: {
  cart: Record<number, number>;
  go: (p: Page) => void;
  complete: (type: "pickup" | "delivery", payment: "gcash" | "cash", total: number) => void;
}) {
  const [type, setType] = useState<"pickup" | "delivery">("pickup");
  const [time, setTime] = useState("ASAP");
  const [address, setAddress] = useState("home");
  const [newAddress, setNewAddress] = useState(false);
  const [payment, setPayment] = useState<"gcash" | "cash">("gcash");
  const [loading, setLoading] = useState(false);
  const lines = menuItems.filter((i) => cart[i.id]);
  const subtotal = lines.reduce((sum, item) => sum + item.price * cart[item.id], 0);
  const fee = type === "delivery" ? 49 : 0;
  const place = () => {
    setLoading(true);
    window.setTimeout(() => complete(type, payment, subtotal + fee), 700);
  };
  if (!lines.length)
    return (
      <main className="page-shell">
        <Empty
          icon="cart"
          title="Nothing to check out yet"
          text="Add a meal to your cart before starting checkout."
          action={<Button onClick={() => go("menu")}>Browse Menu</Button>}
        />
      </main>
    );
  return (
    <main className="page-shell customer-page">
      <button className="page-back" onClick={() => go("cart")}>
        <Icon name="back" size={18} /> Back to cart
      </button>
      <div className="page-heading">
        <span>CHECKOUT</span>
        <h1>How would you like your order?</h1>
        <p>Choose your order details and payment method.</p>
      </div>
      <div className="checkout-layout">
        <div className="checkout-sections">
          <section className="flow-card">
            <div className="flow-card-title">
              <span>1</span>
              <div>
                <h2>Order type</h2>
                <p>Pickup from the store or deliver to your door.</p>
              </div>
            </div>
            <div className="choice-grid">
              <button
                className={`choice-card ${type === "pickup" ? "selected" : ""}`}
                onClick={() => setType("pickup")}
              >
                <span className="choice-icon">
                  <Icon name="home" />
                </span>
                <span>
                  <b>Pickup</b>
                  <small>Ready in 20–30 minutes</small>
                </span>
                <i>{type === "pickup" && <Icon name="check" size={15} />}</i>
              </button>
              <button
                className={`choice-card ${type === "delivery" ? "selected" : ""}`}
                onClick={() => setType("delivery")}
              >
                <span className="choice-icon">
                  <Icon name="map" />
                </span>
                <span>
                  <b>Delivery</b>
                  <small>Delivered in 35–50 minutes</small>
                </span>
                <i>{type === "delivery" && <Icon name="check" size={15} />}</i>
              </button>
            </div>
            {type === "pickup" ? (
              <div className="subsection">
                <h3>Pickup time</h3>
                <div className="inline-options">
                  {["ASAP", "Schedule"].map((option) => (
                    <button
                      key={option}
                      className={time === option ? "selected" : ""}
                      onClick={() => setTime(option)}
                    >
                      {option}
                    </button>
                  ))}
                  {time === "Schedule" && <input type="datetime-local" />}
                </div>
                <div className="address-preview">
                  <Icon name="map" size={19} />
                  <span>
                    <small>PICKUP AT</small>
                    <b>Daily Moods Foods — Sta. Rosa</b>
                    <p>Balibago Road, Sta. Rosa, Laguna</p>
                  </span>
                </div>
              </div>
            ) : (
              <div className="subsection">
                <div className="subsection-heading">
                  <h3>Delivery address</h3>
                  <button onClick={() => setNewAddress(!newAddress)}>
                    <Icon name="plus" size={15} /> Add new
                  </button>
                </div>
                {!newAddress ? (
                  <div className="saved-address-options">
                    <label className={address === "home" ? "selected" : ""}>
                      <input
                        type="radio"
                        checked={address === "home"}
                        onChange={() => setAddress("home")}
                      />
                      <span>
                        <b>
                          Home <em>Default</em>
                        </b>
                        <small>24 Sampaguita St., Brgy. Balibago, Sta. Rosa, Laguna</small>
                      </span>
                    </label>
                    <label className={address === "work" ? "selected" : ""}>
                      <input
                        type="radio"
                        checked={address === "work"}
                        onChange={() => setAddress("work")}
                      />
                      <span>
                        <b>Work</b>
                        <small>Nuvali Business Center, Sta. Rosa, Laguna</small>
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="address-form">
                    <label>
                      <span>Street / House number</span>
                      <input placeholder="24 Sampaguita St." />
                    </label>
                    <div className="form-row">
                      <label>
                        <span>Barangay</span>
                        <input placeholder="Balibago" />
                      </label>
                      <label>
                        <span>City</span>
                        <input defaultValue="Sta. Rosa" />
                      </label>
                    </div>
                    <label>
                      <span>
                        Landmark <em>Optional</em>
                      </span>
                      <input placeholder="Near the basketball court" />
                    </label>
                  </div>
                )}
                <label className="field-label">
                  <span>Contact number</span>
                  <input defaultValue="+63 917 123 4567" />
                </label>
              </div>
            )}
          </section>
          <section className="flow-card">
            <div className="flow-card-title">
              <span>2</span>
              <div>
                <h2>Payment method</h2>
                <p>Choose how you’d like to pay.</p>
              </div>
            </div>
            <div className="payment-options">
              <button
                className={payment === "gcash" ? "selected" : ""}
                onClick={() => setPayment("gcash")}
              >
                <span className="pay-logo gcash-logo">G</span>
                <span>
                  <b>GCash</b>
                  <small>Send payment and upload your receipt</small>
                </span>
                <i>{payment === "gcash" && <Icon name="check" size={15} />}</i>
              </button>
              <button
                className={payment === "cash" ? "selected" : ""}
                onClick={() => setPayment("cash")}
              >
                <span className="pay-logo cash-logo">₱</span>
                <span>
                  <b>Cash on {type === "pickup" ? "Pickup" : "Delivery"}</b>
                  <small>Pay when you receive your order</small>
                </span>
                <i>{payment === "cash" && <Icon name="check" size={15} />}</i>
              </button>
            </div>
          </section>
        </div>
        <aside className="summary checkout-summary">
          <h3>Order summary</h3>
          <div className="summary-items">
            {lines.map((item) => (
              <span key={item.id}>
                <small>
                  {cart[item.id]}× {item.name}
                </small>
                <b>{money(item.price * cart[item.id])}</b>
              </span>
            ))}
          </div>
          <hr />
          <div>
            <span>Subtotal</span>
            <b>{money(subtotal)}</b>
          </div>
          <div>
            <span>Delivery fee</span>
            <b>{fee ? money(fee) : "Free"}</b>
          </div>
          <hr />
          <div className="total">
            <span>Total</span>
            <b>{money(subtotal + fee)}</b>
          </div>
          <Button onClick={place} disabled={loading}>
            {loading ? <span className="spinner" /> : "Place Order"}
          </Button>
          <p>
            <Icon name="check" size={15} /> Your order details are secure
          </p>
        </aside>
      </div>
      <div className="mobile-place-order">
        <span>
          <small>Total</small>
          <b>{money(subtotal + fee)}</b>
        </span>
        <Button onClick={place} disabled={loading}>
          {loading ? "Placing…" : "Place Order"}
        </Button>
      </div>
    </main>
  );
}

function GCashPayment({ amount, go }: { amount: number; go: (p: Page) => void }) {
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState("");
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const submit = () => {
    if (!reference.trim() || !proof) {
      setError("Add your GCash reference number and proof of payment.");
      return;
    }
    setError("");
    setWaiting(true);
  };
  if (waiting)
    return (
      <main className="page-shell state-page">
        <div className="state-card">
          <span className="state-icon waiting-icon">
            <Icon name="clock" size={31} />
          </span>
          <span className="status-badge pending">Pending verification</span>
          <h1>Waiting for verification</h1>
          <p>
            We received your proof of payment. The store will verify it before accepting your order.
          </p>
          <div className="state-detail">
            <span>Amount sent</span>
            <b>{money(amount)}</b>
          </div>
          <Button onClick={() => go("confirmation")}>View order confirmation</Button>
        </div>
      </main>
    );
  return (
    <main className="page-shell customer-page narrow-page">
      <button className="page-back" onClick={() => go("checkout")}>
        <Icon name="back" size={18} /> Back to checkout
      </button>
      <div className="page-heading">
        <span>GCASH PAYMENT</span>
        <h1>Complete your payment</h1>
        <p>Send the exact amount, then share your payment details below.</p>
      </div>
      <section className="flow-card gcash-card">
        <div className="gcash-top">
          <div>
            <span className="pay-logo gcash-logo">G</span>
            <small>SEND PAYMENT TO</small>
            <h2>0917 555 0142</h2>
            <p>Daily Moods Foods</p>
          </div>
          <div className="qr-placeholder">
            <div />
            <span>GCash QR</span>
          </div>
        </div>
        <div className="amount-panel">
          <span>Amount to pay</span>
          <b>{money(amount)}</b>
        </div>
        {error && (
          <div className="form-error">
            <Icon name="info" size={17} /> {error}
          </div>
        )}
        <label className="field-label">
          <span>GCash reference number</span>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Enter 13-digit reference number"
            inputMode="numeric"
          />
        </label>
        <label className="upload-box">
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setProof(e.target.files?.[0]?.name || "")}
          />
          <span className="choice-icon">
            <Icon name={proof ? "check" : "plus"} />
          </span>
          <b>{proof || "Upload proof of payment"}</b>
          <small>{proof ? "Tap to replace file" : "JPG or PNG, up to 10 MB"}</small>
        </label>
        <Button onClick={submit}>Submit Payment</Button>
      </section>
    </main>
  );
}

function OrderConfirmation({
  items,
  total,
  orderType,
  go,
}: {
  items: Record<number, number>;
  total: number;
  orderType: "pickup" | "delivery";
  go: (p: Page) => void;
}) {
  const lines = menuItems.filter((item) => items[item.id]);
  return (
    <main className="page-shell state-page">
      <div className="state-card confirmation-card">
        <span className="state-icon success-icon">
          <Icon name="check" size={34} />
        </span>
        <span className="eyebrow">ORDER CONFIRMED</span>
        <h1>Thank you, Maria!</h1>
        <p>Your order has been sent to the store. We’ll update you as it moves along.</p>
        <div className="order-number">
          <span>Order number</span>
          <b>#DM-1048</b>
        </div>
        <div className="confirmation-summary">
          {lines.map((item) => (
            <span key={item.id}>
              <small>
                {items[item.id]}× {item.name}
              </small>
              <b>{money(item.price * items[item.id])}</b>
            </span>
          ))}
          <hr />
          <span>
            <b>Total</b>
            <b>{money(total)}</b>
          </span>
        </div>
        <div className="estimate">
          <Icon name="clock" />
          <span>
            <small>ESTIMATED {orderType === "pickup" ? "PICKUP" : "DELIVERY"}</small>
            <b>{orderType === "pickup" ? "20–30 minutes" : "35–50 minutes"}</b>
          </span>
        </div>
        <Button onClick={() => go("tracking")}>Track My Order</Button>
        <button className="text-link" onClick={() => go("home")}>
          Back to home
        </button>
      </div>
    </main>
  );
}

function OrderTracking({
  orderType,
  payment,
  status,
  placedAt,
  onStatusChange,
  go,
}: {
  orderType: "pickup" | "delivery";
  payment: "gcash" | "cash";
  status: string;
  placedAt: string;
  onStatusChange: (status: string) => void;
  go: (p: Page) => void;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancelled = status === "Cancelled" || status === "Rejected";
  const statusIndex =
    status === "Completed"
      ? 4
      : ["Ready", "Ready for Pickup", "Out for Delivery"].includes(status)
        ? 3
        : status === "Preparing"
          ? 2
          : status === "Accepted"
            ? 1
            : 0;
  const steps = [
    ["Order Placed", "We received your order.", placedAt],
    ["Accepted", "The store is reviewing your order.", ""],
    ["Preparing", "Your food is being made fresh.", ""],
    [orderType === "pickup" ? "Ready for Pickup" : "Out for Delivery", "", ""],
    ["Completed", "", ""],
  ];
  return (
    <main className="page-shell customer-page">
      <button className="page-back" onClick={() => go("orders")}>
        <Icon name="back" size={18} /> My orders
      </button>
      <div className="tracking-heading">
        <div>
          <span className="eyebrow">ORDER #DM-1048</span>
          <h1>
            {status === "Rejected"
              ? "Order rejected"
              : cancelled
                ? "Order cancelled"
                : status === "Completed"
                  ? "Order completed"
                  : "We’ve got your order"}
          </h1>
          <p>{cancelled ? "This order will no longer be prepared." : "Follow your order here."}</p>
        </div>
        <span className={`status-badge ${payment === "gcash" ? "pending" : "unpaid"}`}>
          {payment === "gcash" ? "Pending Verification" : "Unpaid"}
        </span>
      </div>
      {cancelled ? (
        <section className="flow-card cancelled-panel">
          <span className="state-icon error-icon">
            <Icon name="close" size={27} />
          </span>
          <div>
            <h2>Cancelled</h2>
            <p>
              <b>Reason:</b>{" "}
              {status === "Rejected"
                ? "An ingredient became unavailable before the order was accepted."
                : "Cancelled by customer before the store accepted the order."}
            </p>
          </div>
        </section>
      ) : (
        <div className="tracking-layout">
          <section className="flow-card tracker-card">
            <h2>Order status</h2>
            <div className="step-tracker">
              {steps.map(([title, description, time], index) => (
                <div
                  className={`track-step ${index === statusIndex ? "current" : ""} ${
                    index < statusIndex ? "done" : ""
                  }`}
                  key={title}
                >
                  <i>{index <= statusIndex ? <Icon name="check" size={15} /> : index + 1}</i>
                  <span>
                    <b>{title}</b>
                    {description && <small>{description}</small>}
                  </span>
                  <time>{time}</time>
                </div>
              ))}
            </div>
            {status === "Pending" && (
              <>
                <Button
                  variant="outline"
                  className="cancel-order"
                  onClick={() => setConfirmCancel(true)}
                >
                  Cancel Order
                </Button>
                <p className="cancel-note">You can cancel while your order is still pending.</p>
              </>
            )}
          </section>
          <aside className="flow-card order-side-card">
            <h3>{orderType === "pickup" ? "Pickup details" : "Delivery details"}</h3>
            <div className="address-preview">
              <Icon name="map" size={19} />
              <span>
                <b>
                  {orderType === "pickup" ? "Daily Moods Foods — Sta. Rosa" : "Home — Maria Jose"}
                </b>
                <p>
                  {orderType === "pickup"
                    ? "Balibago Road, Sta. Rosa, Laguna"
                    : "24 Sampaguita St., Brgy. Balibago"}
                </p>
              </span>
            </div>
            <hr />
            <span className="side-line">
              <small>Estimated time</small>
              <b>{orderType === "pickup" ? "20–30 min" : "35–50 min"}</b>
            </span>
            <span className="side-line">
              <small>Payment</small>
              <b>{payment === "gcash" ? "GCash" : "Cash"}</b>
            </span>
          </aside>
        </div>
      )}
      {confirmCancel && (
        <div className="modal-backdrop">
          <div className="prompt-modal">
            <span className="prompt-icon warning-icon">
              <Icon name="info" size={27} />
            </span>
            <h2>Cancel this order?</h2>
            <p>Once cancelled, the store will stop processing your order.</p>
            <Button
              onClick={() => {
                onStatusChange("Cancelled");
                setConfirmCancel(false);
              }}
            >
              Yes, cancel order
            </Button>
            <Button variant="secondary" onClick={() => setConfirmCancel(false)}>
              Keep my order
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}

function RatingDialog({ close }: { close: () => void }) {
  const [rating, setRating] = useState(0);
  const [sent, setSent] = useState(false);
  return (
    <div className="modal-backdrop">
      <div className="prompt-modal rating-dialog">
        <button className="modal-close" onClick={close}>
          <Icon name="close" />
        </button>
        {sent ? (
          <>
            <span className="state-icon success-icon">
              <Icon name="check" size={28} />
            </span>
            <h2>Thanks for your feedback!</h2>
            <p>Your rating helps us make every mood more delicious.</p>
            <Button onClick={close}>Done</Button>
          </>
        ) : (
          <>
            <span className="eyebrow">ORDER #DM-1048</span>
            <h2>Rate your order</h2>
            <p>How was your Daily Moods experience?</p>
            <div className="stars">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  className={star <= rating ? "active" : ""}
                  onClick={() => setRating(star)}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea placeholder="Tell us what you loved or what we can improve…" />
            <Button disabled={!rating} onClick={() => setSent(true)}>
              Submit rating
            </Button>
            <button className="text-link" onClick={close}>
              Maybe later
            </button>
          </>
        )}
      </div>
    </div>
  );
}

type PlacedOrder = {
  items: Record<number, number>;
  total: number;
  type: "pickup" | "delivery";
  payment: "gcash" | "cash";
  status: string;
  time: string;
};
type OrderRow = {
  id: string;
  date: string;
  status: string;
  items: string;
  total: string;
  detail: string;
  image: string;
  reason?: string;
};

function MyOrders({
  loggedIn,
  placed,
  go,
  reorder,
}: {
  loggedIn: boolean;
  placed: PlacedOrder | null;
  go: (p: Page) => void;
  reorder: () => void;
}) {
  const [tab, setTab] = useState<"Active" | "Completed" | "Cancelled">("Active");
  const [rating, setRating] = useState(false);
  if (!loggedIn)
    return (
      <main className="page-shell">
        <Empty
          icon="receipt"
          title="Log in to see your orders"
          text="Track active orders and quickly reorder your favorites."
          action={<Button onClick={() => go("login")}>Log in</Button>}
        />
      </main>
    );
  // Only the order the customer really placed is shown (no sample orders).
  // Later, with Supabase, this list will come from the customer's saved orders.
  const lines = placed ? menuItems.filter((m) => placed.items[m.id]) : [];
  const status = placed?.status ?? "";
  const group: "Active" | "Completed" | "Cancelled" | null = !placed
    ? null
    : status === "Completed"
      ? "Completed"
      : status === "Cancelled" || status === "Rejected"
        ? "Cancelled"
        : "Active";
  const row: OrderRow | null = placed
    ? {
        id: "#DM-1048",
        date: `Today, ${placed.time}`,
        status: status === "Pending" ? "Order placed" : status,
        items: lines.map((m) => `${placed.items[m.id]}× ${m.name}`).join(", "),
        total: money(placed.total),
        detail: `${placed.type === "pickup" ? "Pickup" : "Delivery"} · ${placed.payment === "gcash" ? "GCash" : "Cash"}`,
        image: lines[0]?.image ?? photos.burger,
        reason:
          status === "Rejected"
            ? "An ingredient became unavailable before the order was accepted."
            : status === "Cancelled"
              ? "Cancelled by customer before the store accepted the order."
              : undefined,
      }
    : null;
  const data: Record<"Active" | "Completed" | "Cancelled", OrderRow[]> = {
    Active: row && group === "Active" ? [row] : [],
    Completed: row && group === "Completed" ? [row] : [],
    Cancelled: row && group === "Cancelled" ? [row] : [],
  };
  return (
    <main className="page-shell customer-page">
      <div className="page-heading">
        <span>YOUR ORDERS</span>
        <h1>My orders</h1>
        <p>Track current orders or revisit an old favorite.</p>
      </div>
      <div className="order-tabs">
        {(["Active", "Completed", "Cancelled"] as const).map((name) => (
          <button className={tab === name ? "active" : ""} onClick={() => setTab(name)} key={name}>
            {name}
            <span>{data[name].length}</span>
          </button>
        ))}
      </div>
      {data[tab].length ? (
        <div className="orders-list">
          {data[tab].map((order) => (
            <article className="order-card" key={order.id}>
              <div className="order-card-head">
                <span>
                  <b>{order.id}</b>
                  <small>{order.date}</small>
                </span>
                <span
                  className={`status-badge ${tab === "Active" ? "pending" : tab === "Completed" ? "paid" : "error"}`}
                >
                  {tab === "Completed" ? "Paid" : order.status}
                </span>
              </div>
              <div className="order-card-body">
                <img src={order.image} alt="" />
                <span>
                  <b>{order.items}</b>
                  <small>{order.detail}</small>
                  {order.reason && <em>Reason: {order.reason}</em>}
                </span>
                <strong>{order.total}</strong>
              </div>
              <div className="order-card-actions">
                {tab === "Active" ? (
                  <Button onClick={() => go("tracking")}>Track order</Button>
                ) : (
                  <>
                    <Button variant="secondary" onClick={reorder}>
                      Reorder
                    </Button>
                    {tab === "Completed" && (
                      <Button variant="outline" onClick={() => setRating(true)}>
                        Rate order
                      </Button>
                    )}
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          icon="receipt"
          title={`No ${tab.toLowerCase()} orders`}
          text="Your orders will appear here."
          action={<Button onClick={() => go("menu")}>Browse Menu</Button>}
        />
      )}
      {rating && <RatingDialog close={() => setRating(false)} />}
    </main>
  );
}

type SavedAddress = { id: number; label: string; address: string; isDefault: boolean };

function AccountPage({
  loggedIn,
  googleOnly,
  go,
  logout,
}: {
  loggedIn: boolean;
  googleOnly: boolean;
  go: (p: Page) => void;
  logout: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("Maria Jose");
  const [mobile, setMobile] = useState("+63 917 123 4567");
  const [addresses, setAddresses] = useState<SavedAddress[]>([
    {
      id: 1,
      label: "Home",
      address: "24 Sampaguita St., Brgy. Balibago, Sta. Rosa, Laguna",
      isDefault: true,
    },
    {
      id: 2,
      label: "Work",
      address: "Nuvali Business Center, Sta. Rosa, Laguna",
      isDefault: false,
    },
  ]);
  const [addressModal, setAddressModal] = useState<number | "new" | null>(null);
  const [saved, setSaved] = useState(false);
  if (!loggedIn)
    return (
      <main className="page-shell">
        <Empty
          icon="user"
          title="Your account"
          text="Log in to manage your profile and saved addresses."
          action={<Button onClick={() => go("login")}>Log in</Button>}
        />
      </main>
    );
  const saveAddress = () => {
    if (addressModal === "new")
      setAddresses((items) => [
        ...items,
        {
          id: Date.now(),
          label: "New address",
          address: "New address, Sta. Rosa, Laguna",
          isDefault: false,
        },
      ]);
    setAddressModal(null);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  };
  return (
    <main className="page-shell customer-page account-page">
      <div className="page-heading">
        <span>ACCOUNT SETTINGS</span>
        <h1>My account</h1>
        <p>Keep your details and delivery addresses up to date.</p>
      </div>
      {saved && (
        <div className="inline-success">
          <Icon name="check" size={17} /> Changes saved successfully.
        </div>
      )}
      <div className="account-layout">
        <div className="account-main">
          <section className="flow-card profile-section">
            <div className="section-heading">
              <div>
                <h2>Profile</h2>
                <p>Your personal and contact information.</p>
              </div>
              <button onClick={() => setEditing(!editing)}>{editing ? "Cancel" : "Edit"}</button>
            </div>
            <div className="profile-details">
              <div className="profile-avatar">
                <span>MJ</span>
                {editing && <button aria-label="Change photo">+</button>}
              </div>
              <div className="profile-fields">
                <label>
                  <span>Full name</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={!editing}
                  />
                </label>
                <label>
                  <span>Mobile number</span>
                  <input
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    disabled={!editing}
                  />
                </label>
                <label>
                  <span>Email address</span>
                  <input value="maria.jose@gmail.com" disabled />
                </label>
              </div>
            </div>
            {editing && (
              <Button
                onClick={() => {
                  setEditing(false);
                  setSaved(true);
                  window.setTimeout(() => setSaved(false), 2200);
                }}
              >
                Save changes
              </Button>
            )}
          </section>
          <section className="flow-card">
            <div className="section-heading">
              <div>
                <h2>Saved addresses</h2>
                <p>Choose where you’d like your orders delivered.</p>
              </div>
              <button onClick={() => setAddressModal("new")}>
                <Icon name="plus" size={15} /> Add address
              </button>
            </div>
            <div className="address-list">
              {addresses.map((item) => (
                <article key={item.id}>
                  <span className="choice-icon">
                    <Icon name="map" size={19} />
                  </span>
                  <span>
                    <b>
                      {item.label}
                      {item.isDefault && <em>Default</em>}
                    </b>
                    <small>{item.address}</small>
                    {!item.isDefault && (
                      <button
                        onClick={() =>
                          setAddresses((list) =>
                            list.map((a) => ({ ...a, isDefault: a.id === item.id })),
                          )
                        }
                      >
                        Set as default
                      </button>
                    )}
                  </span>
                  <div>
                    <button onClick={() => setAddressModal(item.id)}>Edit</button>
                    <button
                      onClick={() => setAddresses((items) => items.filter((a) => a.id !== item.id))}
                      disabled={item.isDefault}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <section className="flow-card password-section">
            <div className="section-heading">
              <div>
                <h2>Password & sign-in</h2>
                <p>Manage how you access your account.</p>
              </div>
            </div>
            {googleOnly ? (
              <div className="google-signin-note">
                <GoogleG />
                <span>
                  <b>Signed in with Google</b>
                  <small>Your password is managed by your Google account.</small>
                </span>
              </div>
            ) : (
              <div className="password-form">
                <label>
                  <span>Current password</span>
                  <input type="password" placeholder="••••••••" />
                </label>
                <label>
                  <span>New password</span>
                  <input type="password" placeholder="At least 8 characters" />
                </label>
                <Button variant="secondary">Change password</Button>
              </div>
            )}
          </section>
        </div>
        <aside className="account-side">
          <Button variant="secondary" onClick={logout}>
            <Icon name="logout" size={17} /> Log Out
          </Button>
          <p>You’ll need to log in again to view your orders.</p>
        </aside>
      </div>
      {addressModal !== null && (
        <div className="modal-backdrop">
          <div className="prompt-modal address-dialog">
            <button className="modal-close" onClick={() => setAddressModal(null)}>
              <Icon name="close" />
            </button>
            <h2>{addressModal === "new" ? "Add a new address" : "Edit address"}</h2>
            <p>Enter the complete delivery details.</p>
            <label>
              <span>Label</span>
              <input placeholder="Home, Work, etc." />
            </label>
            <label>
              <span>Street / House number</span>
              <input placeholder="24 Sampaguita St." />
            </label>
            <div className="form-row">
              <label>
                <span>Barangay</span>
                <input placeholder="Balibago" />
              </label>
              <label>
                <span>City</span>
                <input defaultValue="Sta. Rosa" />
              </label>
            </div>
            <label>
              <span>Landmark</span>
              <input placeholder="Optional landmark" />
            </label>
            <Button onClick={saveAddress}>Save address</Button>
          </div>
        </div>
      )}
    </main>
  );
}

function AboutPage({ go }: { go: (p: Page) => void }) {
  const highlights: [string, string, string][] = [
    ["clock", "Made to order", "Every dish is prepared after you order, so it reaches you fresh."],
    [
      "menu",
      "A menu for every mood",
      "Burgers, rice meals, sandwiches, and refreshing drinks to choose from.",
    ],
    [
      "map",
      "Pickup or delivery",
      "Order online, then pick it up at the store or have it delivered to you.",
    ],
  ];
  return (
    <main className="page-shell about-page">
      <div className="page-heading">
        <div>
          <span>OUR STORY</span>
          <h1>About Daily Moods</h1>
          <p>Made-to-order comfort food for every mood.</p>
        </div>
      </div>
      <p className="about-intro">
        Daily Moods Foods is a food business in Sta. Rosa, Laguna. We don’t keep ready-made meals
        sitting around. Everything on our menu is cooked fresh once your order comes in, whether you
        walk in or order online.
      </p>
      <div className="about-grid">
        {highlights.map(([icon, title, text]) => (
          <div className="about-card" key={title}>
            <span className="about-icon">
              <Icon name={icon} />
            </span>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </div>
      <div className="about-visit">
        <div>
          <small>Visit us</small>
          <b>Sta. Rosa, Laguna</b>
        </div>
        <div>
          <small>Opening hours</small>
          <b>Monday – Sunday, 10:00 AM – 10:00 PM</b>
        </div>
        <a
          className="btn btn-outline"
          href="https://www.google.com/maps/search/?api=1&query=Sta.+Rosa,+Laguna"
          target="_blank"
          rel="noopener noreferrer"
        >
          Get directions <Icon name="chevron" size={14} />
        </a>
      </div>
      <div className="about-cta">
        <Button onClick={() => go("menu")}>
          Order now <Icon name="chevron" size={16} />
        </Button>
      </div>
    </main>
  );
}

function SocialIcon({ name }: { name: "facebook" | "instagram" | "x" }) {
  if (name === "facebook")
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
      </svg>
    );
  if (name === "instagram")
    return (
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" />
      </svg>
    );
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
    </svg>
  );
}

function Footer({ go }: { go: (p: Page) => void }) {
  return (
    <footer>
      <div className="footer-main">
        <div className="footer-brand">
          <Logo onClick={() => go("home")} />
          <p>Made-to-order comfort food for every mood.</p>
          <div className="socials">
            <button aria-label="Facebook" title="Facebook">
              <SocialIcon name="facebook" />
            </button>
            <button aria-label="Instagram" title="Instagram">
              <SocialIcon name="instagram" />
            </button>
            <button aria-label="X (Twitter)" title="X (Twitter)">
              <SocialIcon name="x" />
            </button>
          </div>
        </div>
        <div>
          <h4>Visit us</h4>
          <p>
            Sta. Rosa, Laguna
            <br />
            Philippines
          </p>
          <p>
            Monday – Sunday
            <br />
            <b>10:00 AM – 10:00 PM</b>
          </p>
        </div>
        <div>
          <h4>Contact</h4>
          <p>
            <a href="tel:+639175550142">+63 917 555 0142</a>
            <br />
            <a href="mailto:hello@dailymoods.ph">hello@dailymoods.ph</a>
          </p>
        </div>
        <div>
          <h4>Company</h4>
          <button onClick={() => go("about")}>About Us</button>
          <button onClick={() => go("menu")}>Our Menu</button>
          <button onClick={() => go("orders")}>Track Order</button>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Daily Moods Foods. All rights reserved.</span>
        <div className="footer-logins">
          <button onClick={() => go("teamLogin")}>Staff Login</button>
          <button onClick={() => go("riderLogin")}>Rider Login</button>
          <button onClick={() => go("staff")}>Admin Login</button>
        </div>
      </div>
    </footer>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>(initialPage);
  const [staffIn, setStaffIn] = usePersistentState(SAVED_KEYS.admin, false); // Admin signed in
  const [teamUser, setTeamUser] = usePersistentState<string | null>(SAVED_KEYS.team, null); // signed-in staff member
  const [riderUser, setRiderUser] = usePersistentState<string | null>(SAVED_KEYS.rider, null); // signed-in delivery rider
  const [promos, setPromos] = useState<Promo[]>(initialPromos);
  const [cart, setCart] = usePersistentState<Record<number, number>>(SAVED_KEYS.cart, {});
  const [selected, setSelected] = useState<Item | null>(null);
  const [checkoutPrompt, setCheckoutPrompt] = useState(false);
  const [google, setGoogle] = useState(false);
  const [loggedIn, setLoggedIn] = usePersistentState(SAVED_KEYS.loggedIn, false);
  const [googleOnly, setGoogleOnly] = usePersistentState(SAVED_KEYS.googleOnly, false);
  const [toast, setToast] = useState("");
  const [returnToCart, setReturnToCart] = useState(false);
  const [pending, setPending] = useState<{ item: Item; qty: number; order: boolean } | null>(
    null,
  );
  const [orderItems, setOrderItems] = usePersistentState<Record<number, number>>(
    SAVED_KEYS.orderItems,
    {},
  );
  const [orderTotal, setOrderTotal] = usePersistentState(SAVED_KEYS.orderTotal, 0);
  const [orderType, setOrderType] = usePersistentState<"pickup" | "delivery">(
    SAVED_KEYS.orderType,
    "pickup",
  );
  const [orderPayment, setOrderPayment] = usePersistentState<"gcash" | "cash">(
    SAVED_KEYS.orderPayment,
    "gcash",
  );
  const [liveOrderStatus, setLiveOrderStatus] = usePersistentState(SAVED_KEYS.orderStatus, "Pending");
  const [orderTime, setOrderTime] = usePersistentState(SAVED_KEYS.orderTime, "");

  // If the Admin deactivates a signed-in staff member or rider, they are signed out
  // (even if they are on another tab).
  const [accounts] = useSharedState<string[][]>(STORE_KEYS.staff, staffSeed);
  useEffect(() => {
    const active = (name: string | null, role: string) =>
      accounts.some(([n, r, status]) => n === name && r === role && status === "Active");
    if (teamUser && !active(teamUser, "Staff")) {
      setTeamUser(null);
      setPage((p) => (p === "teamPortal" ? "teamLogin" : p));
    }
    if (riderUser && !active(riderUser, "Delivery Rider")) {
      setRiderUser(null);
      setPage((p) => (p === "riderPortal" ? "riderLogin" : p));
    }
  }, [accounts, teamUser, riderUser]);
  const [burgerSoldOut, setBurgerSoldOut] = useState(false);
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  // What every portal (Admin, Staff, Rider) receives from the customer app.
  const portalProps = {
    liveStatus: liveOrderStatus,
    liveOrderType: (orderType === "pickup" ? "Pickup" : "Delivery") as "Pickup" | "Delivery",
    onLiveStatusChange: setLiveOrderStatus,
    soldOut: burgerSoldOut,
    onSoldOutChange: setBurgerSoldOut,
    promos,
    onPromosChange: setPromos,
    photoOptions: promoPhotoOptions,
  };
  const isAuth = [
    "login",
    "register",
    "profile",
    "forgot",
    "staff",
    "staffPortal",
    "teamLogin",
    "teamPortal",
    "riderLogin",
    "riderPortal",
  ].includes(page);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [page]);
  useEffect(() => {
    if (page === "confirmation" && Object.keys(orderItems).length) setCart({});
  }, [page, orderItems]);
  // Screen -> address bar: add a history entry whenever the screen changes.
  const firstRun = useRef(true);
  useEffect(() => {
    const isFirstRun = firstRun.current;
    firstRun.current = false;
    if (urlMatches(page, window.location.pathname)) return;
    // On the very first load we only tidy the address; afterwards every change is a new history entry.
    if (isFirstRun) window.history.replaceState({ dm: true }, "", PAGE_PATHS[page]);
    else window.history.pushState({ dm: true }, "", PAGE_PATHS[page]);
  }, [page]);
  // Back/Forward buttons -> screen.
  useEffect(() => {
    const onPop = () => {
      let next = pageFromPath(window.location.pathname);
      if (MEMBER_ONLY.includes(next) && !loggedIn) next = "login";
      else if (loggedIn && ["login", "register", "forgot"].includes(next)) next = "menu";
      else if (next === "staffPortal" && !staffIn) next = "staff";
      else if (next === "teamPortal" && !teamUser) next = "teamLogin";
      else if (next === "riderPortal" && !riderUser) next = "riderLogin";
      if (!urlMatches(next, window.location.pathname)) {
        window.history.replaceState({ dm: true }, "", PAGE_PATHS[next]);
      }
      if (!AUTH_PAGES.includes(next)) setPending(null);
      setSelected(null);
      setCheckoutPrompt(false);
      setGoogle(false);
      setPage(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [loggedIn, staffIn, teamUser, riderUser]);
  const go = (p: Page) => {
    // Guests cannot open the cart or checkout: show the "Log in needed" prompt instead.
    if (!loggedIn && (p === "cart" || p === "checkout")) {
      setReturnToCart(true);
      setCheckoutPrompt(true);
      return;
    }
    // Forget the pending item if the guest leaves the login/register screens.
    if (!["login", "register", "profile", "forgot"].includes(p)) setPending(null);
    setPage(p);
    setCheckoutPrompt(false);
    setGoogle(false);
  };
  const requireLogin = (action: { item: Item; qty: number; order: boolean }) => {
    setPending(action);
    setSelected(null);
    setCheckoutPrompt(true);
  };
  const add = (item: Item, quantity = 1) => {
    if (!loggedIn) {
      requireLogin({ item, qty: quantity, order: false });
      return;
    }
    setCart((c) => ({ ...c, [item.id]: (c[item.id] || 0) + quantity }));
    setSelected(null);
    setToast(`${item.name} added to cart`);
    setTimeout(() => setToast(""), 2600);
  };
  const order = (item: Item, quantity = 1) => {
    if (!loggedIn) {
      requireLogin({ item, qty: quantity, order: true });
      return;
    }
    setCart((c) => ({ ...c, [item.id]: (c[item.id] || 0) + quantity }));
    setSelected(null);
    go("checkout");
  };
  const authSuccess = (name: string, withGoogle = false) => {
    setLoggedIn(true);
    setGoogleOnly(withGoogle);
    setToast(`Welcome, ${name}!`);
    setTimeout(() => setToast(""), 2800);
    setCheckoutPrompt(false);
    setGoogle(false);
    if (pending) {
      const { item, qty, order: orderNow } = pending;
      setCart((c) => ({ ...c, [item.id]: (c[item.id] || 0) + qty }));
      setPending(null);
      setPage(orderNow ? "checkout" : "cart");
    } else {
      setPage(returnToCart ? "cart" : "menu");
    }
    setReturnToCart(false);
  };
  const checkout = () => {
    if (loggedIn) {
      go("checkout");
    } else {
      setReturnToCart(true);
      setCheckoutPrompt(true);
    }
  };
  return (
    <div className="app">
      {!isAuth && (
        <Header
          page={page}
          go={go}
          cartCount={cartCount}
          loggedIn={loggedIn}
          logout={() => {
            setLoggedIn(false);
            go("home");
          }}
        />
      )}
      {page === "home" && (
        <Home
          go={go}
          open={setSelected}
          add={add}
          order={order}
          burgerSoldOut={burgerSoldOut}
          promos={promos}
        />
      )}
      {page === "menu" && (
        <MenuPage open={setSelected} add={add} order={order} burgerSoldOut={burgerSoldOut} />
      )}
      {page === "about" && <AboutPage go={go} />}
      {page === "cart" && (
        <CartPage
          cart={cart}
          update={(id, n) =>
            n < 1
              ? setCart((c) => {
                  const x = { ...c };
                  delete x[id];
                  return x;
                })
              : setCart((c) => ({ ...c, [id]: n }))
          }
          remove={(id) =>
            setCart((c) => {
              const x = { ...c };
              delete x[id];
              return x;
            })
          }
          checkout={checkout}
          go={go}
        />
      )}
      {page === "checkout" && (
        <CheckoutPage
          cart={cart}
          go={go}
          complete={(type, payment, total) => {
            setOrderType(type);
            setOrderPayment(payment);
            setOrderTotal(total);
            setOrderItems(cart);
            setOrderTime(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
            setLiveOrderStatus("Pending");
            go(payment === "gcash" ? "gcash" : "confirmation");
          }}
        />
      )}
      {page === "gcash" && <GCashPayment amount={orderTotal} go={go} />}
      {page === "confirmation" && (
        <OrderConfirmation items={orderItems} total={orderTotal} orderType={orderType} go={go} />
      )}
      {page === "tracking" && (
        <OrderTracking
          orderType={orderType}
          payment={orderPayment}
          status={liveOrderStatus}
          placedAt={orderTime}
          onStatusChange={setLiveOrderStatus}
          go={go}
        />
      )}
      {page === "orders" && (
        <MyOrders
          loggedIn={loggedIn}
          placed={
            Object.keys(orderItems).length
              ? {
                  items: orderItems,
                  total: orderTotal,
                  type: orderType,
                  payment: orderPayment,
                  status: liveOrderStatus,
                  time: orderTime,
                }
              : null
          }
          go={go}
          reorder={() => {
            setCart({ ...orderItems });
            setToast("Order added to cart");
            setTimeout(() => setToast(""), 2400);
            go("cart");
          }}
        />
      )}
      {page === "account" && (
        <AccountPage
          loggedIn={loggedIn}
          googleOnly={googleOnly}
          go={go}
          logout={() => {
            setLoggedIn(false);
            setGoogleOnly(false);
            go("home");
          }}
        />
      )}
      {page === "login" && (
        <AuthLayout
          mode="login"
          go={go}
          onSuccess={authSuccess}
          openGoogle={() => setGoogle(true)}
        />
      )}
      {page === "register" && (
        <AuthLayout
          mode="register"
          go={go}
          onSuccess={authSuccess}
          openGoogle={() => setGoogle(true)}
        />
      )}
      {page === "profile" && <CompleteProfile go={go} finish={() => authSuccess("Carlo", true)} />}
      {page === "forgot" && <ForgotPassword go={go} />}
      {page === "staff" && (
        <PortalLogin
          kind="admin"
          go={go}
          onLogin={() => {
            setStaffIn(true);
            go("staffPortal");
          }}
        />
      )}
      {page === "teamLogin" && (
        <PortalLogin
          kind="staff"
          go={go}
          onLogin={(name) => {
            setTeamUser(name);
            go("teamPortal");
          }}
        />
      )}
      {page === "riderLogin" && (
        <PortalLogin
          kind="rider"
          go={go}
          onLogin={(name) => {
            setRiderUser(name);
            go("riderPortal");
          }}
        />
      )}
      {page === "staffPortal" && (
        <StaffPortal
          {...portalProps}
          onLogout={() => {
            setStaffIn(false);
            go("staff");
          }}
        />
      )}
      {page === "teamPortal" && teamUser && (
        <StaffPortal
          {...portalProps}
          mode="staff"
          userName={teamUser}
          basePath="/team"
          onLogout={() => {
            setTeamUser(null);
            go("teamLogin");
          }}
        />
      )}
      {page === "riderPortal" && riderUser && (
        <StaffPortal
          {...portalProps}
          mode="rider"
          userName={riderUser}
          basePath="/rider"
          onLogout={() => {
            setRiderUser(null);
            go("riderLogin");
          }}
        />
      )}
      {!isAuth && (
        <>
          <Footer go={go} />
          <BottomNav page={page} go={go} count={cartCount} loggedIn={loggedIn} />
        </>
      )}
      {selected && (
        <ItemModal item={selected} close={() => setSelected(null)} add={add} order={order} />
      )}
      {checkoutPrompt && (
        <CheckoutPrompt
          close={() => {
            setCheckoutPrompt(false);
            setPending(null);
          }}
          go={go}
        />
      )}
      {google && (
        <GooglePopup
          close={() => setGoogle(false)}
          choose={(fresh) => {
            setGoogle(false);
            fresh ? setPage("profile") : authSuccess("Maria", true);
          }}
        />
      )}
      {toast && (
        <div className="toast">
          <span>
            <Icon name="check" size={17} />
          </span>
          {toast}
        </div>
      )}
    </div>
  );
}
