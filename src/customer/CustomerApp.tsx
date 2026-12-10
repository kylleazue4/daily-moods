import { useState, type ReactNode } from "react";
import { api, useAccount, useDb } from "../lib/data.ts";
import { useStored } from "../lib/local.ts";
import { flyToCart } from "../lib/fly.ts";
import { localInput, payOnlineOnly, pickupError } from "../lib/pickup.ts";
import { CART_LIMIT, cartCount, cartRoom, isShort } from "../lib/cart.ts";
import { isActive } from "../lib/orders.ts";
import type { Order, PayMethod, Product, User } from "../lib/types.ts";
import {
  Confirm, Empty, ErrorNote, Field, formValues, go, Icon, Img, Logo, OkNote, METHOD_LABEL, MIN_PASSWORD, Modal, money, PageHead, PasswordForm,
  paymentText, ProfileForm, ProofButton, Redirect, STATUS_LABEL, StatusBadge, ThemeToggle, useAction, when,
} from "../ui.tsx";
import { PHOTOS } from "./photos.ts";
import { DeliveryFields, DeliveryTracker, type DeliveryDetails } from "./Delivery.tsx";

type Cart = Record<string, number>;
type Shop = { user?: User; cart: Cart; setQty: (id: string, qty: number) => void; add: (p: Product, qty?: number) => boolean; choose: (p: Product) => void };

export default function CustomerApp({ path }: { path: string }) {
  const user = useAccount();
  const { store, products } = useDb();
  const [choosing, setChoosing] = useState<Product>();
  const [cart, setCart] = useStored<Cart>(`dm2-cart-${user?.id ?? "guest"}`, {});
  const [toast, setToast] = useState("");
  const [category, setCategory] = useState("All");
  const [askLogin, setAskLogin] = useState(false);

  const shop: Shop = {
    user,
    cart,
    setQty: (id, qty) => {
      const next = { ...cart };
      if (qty < 1) delete next[id];
      else next[id] = Math.min(qty, CART_LIMIT);
      setCart(next);
    },
    choose: (product) => (user ? setChoosing(product) : setAskLogin(true)),
    add: (product, qty = 1) => {
      if (!user) {
        setAskLogin(true);
        return false;
      }
      const inCart = cart[product.id] ?? 0;
      const added = product.active ? Math.min(qty, cartRoom(product.maxQty, inCart)) : 0;
      if (added) {
        flyToCart(document.activeElement, product.image);
        setCart({ ...cart, [product.id]: inCart + added });
      }
      setToast(added ? `${added} × ${product.name} added to cart` : `No more ${product.name} in stock`);
      window.setTimeout(() => setToast(""), 2200);
      return added > 0;
    },
  };

  const memberOnly = ["/cart", "/orders", "/account"].includes(path);
  let screen: ReactNode;
  if (memberOnly && !user) screen = <Redirect to="/login" />;
  else if ((path === "/login" || path === "/register") && user) screen = <Redirect to="/" />;
  else if (path === "/") screen = <Landing {...shop} browse={(c) => { setCategory(c); go("/menu"); }} />;
  else if (path === "/menu") screen = <Menu {...shop} category={category} setCategory={setCategory} />;
  else if (path === "/cart") screen = <Checkout {...shop} user={user!} clear={() => setCart({})} />;
  else if (path === "/orders") screen = <Orders />;
  else if (path === "/account") screen = <Account user={user!} />;
  else if (path === "/login" || path === "/register") screen = <Auth key={path} register={path === "/register"} />;
  else screen = <Redirect to="/" />;

  const count = cartCount(cart, products.map((p) => p.id));
  const link = (to: string, label: string) => (
    <button className={`nav-link ${path === to ? "nav-link-on" : ""}`} onClick={() => go(to)}>{label}</button>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 bg-page shadow-[0_1px_5px_rgb(74_44_29/0.13)]">
        <div className="flex flex-wrap items-center gap-x-5 px-4 md:min-h-17 md:px-[clamp(24px,3.5vw,64px)]">
          <Logo onClick={() => go("/")} />
          <nav className="order-last flex w-full overflow-x-auto [scrollbar-width:none] md:order-none md:ml-auto md:w-auto md:self-stretch">
            {link("/", "Home")}
            {link("/menu", "Menu")}
            {user && link("/orders", "My orders")}
            {user && link("/account", "Account")}
          </nav>
          <div className="ml-auto flex items-center gap-1 py-3 sm:gap-2 md:ml-0">
            <ThemeToggle />
            {user ? (
              <>
                <button id="cart-button" className="btn btn-soft relative" onClick={() => go("/cart")} aria-label={`Cart, ${count} ${count === 1 ? "product" : "products"}`}>
                  <Icon name="cart" size={18} /><span className="hidden sm:inline">Cart</span>
                  {count > 0 && <span key={count} className="count-dot motion-safe:animate-[pop_0.4s_ease-out_0.6s_both]">{count}</span>}
                </button>
                <button className="btn btn-ghost" onClick={() => void api.signOut().then(() => go("/"))}>
                  <Icon name="logout" size={18} /> Sign out
                </button>
              </>
            ) : (
              <>
                <button className="btn btn-primary" onClick={() => go("/login")}>Log in</button>
                <button className="btn btn-primary" onClick={() => go("/register")}>Sign up</button>
              </>
            )}
          </div>
        </div>
      </header>
      <main key={path} className="page-in flex-1">{screen}</main>
      <footer className="mt-16 bg-brown text-cream [--color-mustard-ink:var(--color-mustard)]">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
          <div className="space-y-3">
            <Logo onClick={() => go("/")} />
            <p className="opacity-70">Made-to-order comfort food for every mood.</p>
          </div>
          {(store.address || store.hours) && (
            <div className="space-y-2">
              <b className="text-xs tracking-widest uppercase">Visit us</b>
              <p className="opacity-70">{store.address}</p>
              <p className="opacity-70">{store.hours}</p>
            </div>
          )}
          <div className="flex flex-col items-start gap-2">
            <b className="text-xs tracking-widest uppercase">Quick links</b>
            <button className="opacity-70 hover:opacity-100" onClick={() => go("/menu")}>Our menu</button>
            <button className="opacity-70 hover:opacity-100" onClick={() => go(user ? "/orders" : "/login")}>Track order</button>
          </div>
        </div>
        <p className="border-t border-cream/15 py-4 text-center text-xs opacity-60">© {new Date().getFullYear()} Daily Moods</p>
      </footer>
      {askLogin && (
        <Modal title="Log in needed" onClose={() => setAskLogin(false)}>
          <p className="mb-4 text-sm text-muted">Please log in or create an account to order. You can keep browsing the full menu anytime.</p>
          <div className="grid gap-2">
            <button className="btn btn-primary" onClick={() => { setAskLogin(false); go("/login"); }}>Log in to continue</button>
            <button className="btn btn-outline" onClick={() => { setAskLogin(false); go("/register"); }}>Create an account</button>
            <button className="btn text-mustard-ink" onClick={() => setAskLogin(false)}>Keep browsing</button>
          </div>
        </Modal>
      )}
      {choosing && (
        <QuantityPicker product={choosing} inCart={cart[choosing.id] ?? 0} onClose={() => setChoosing(undefined)}
          onAdd={(qty) => { shop.add(choosing, qty); setChoosing(undefined); }} />
      )}
      {toast && <div role="status" className="toast">{toast}</div>}
    </div>
  );
}

/* ---------- Quantity popup ---------- */
function QuantityPicker({ product, inCart, onAdd, onClose }: { product: Product; inCart: number; onAdd: (qty: number) => void; onClose: () => void }) {
  const [qty, setQty] = useState(1);
  const room = cartRoom(product.maxQty, inCart);
  const chosen = Math.min(qty, room);
  return (
    <Modal title="Add to cart" onClose={onClose}>
      <div className="flex items-center gap-4">
        {product.image && <Img src={product.image} alt="" className="size-20 rounded-lg object-cover" />}
        <div>
          <b className="block">{product.name}</b>
          <span className="font-bold text-mustard-ink">{money(product.price)}</span>
          {inCart > 0 && <span className="block text-xs text-muted">{inCart} already in your cart</span>}
        </div>
      </div>
      {room > 0 ? (
        <>
          <div className="my-5 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">Quantity</span>
            <div className="stepper">
              <button aria-label="One less" disabled={chosen <= 1} onClick={() => setQty(chosen - 1)}><Icon name="minus" size={14} /></button>
              <span aria-live="polite">{chosen}</span>
              <button aria-label="One more" disabled={chosen >= room} onClick={() => setQty(chosen + 1)}><Icon name="plus" size={14} /></button>
            </div>
          </div>
          <button className="btn btn-primary !min-h-12 w-full" onClick={() => onAdd(chosen)}>Add to cart · {money(product.price * chosen)}</button>
        </>
      ) : (
        <p className="mt-5 rounded-md bg-sand px-3 py-2.5 text-sm">You already have the most we can offer of this item in your cart.</p>
      )}
    </Modal>
  );
}

/* ---------- Product card ---------- */
const TAG = "absolute rounded px-2 py-1 text-[10px] font-extrabold tracking-wide";
function ProductCard({ product, add, choose, rank, best }: { product: Product; add: Shop["add"]; choose: Shop["choose"]; rank?: number; best?: boolean }) {
  const available = product.maxQty > 0;
  return (
    <article className="card group relative flex flex-col !p-0 transition hover:-translate-y-1 hover:shadow-xl">
      {rank && <span aria-label={`Rank ${rank}`} className="pointer-events-none absolute top-24 -left-3 z-10 text-7xl font-black text-brown [-webkit-text-stroke:3px_var(--color-mustard)] [paint-order:stroke_fill]">{rank}</span>}
      <div className="relative aspect-[4/3] overflow-hidden rounded-t-lg bg-sand">
        {product.image && <Img src={product.image} alt={product.name} loading="lazy" className={`size-full object-cover transition duration-500 group-hover:scale-105 ${available ? "" : "opacity-50 grayscale"}`} />}
        {best && <span className={`${TAG} top-3 left-3 bg-cream text-brown`}>BESTSELLER</span>}
        <span className={`${TAG} right-3 bottom-3 ${available ? "bg-emerald-50 text-emerald-800" : "bg-neutral-700 text-white"}`}>{available ? "Available" : "Out of stock"}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-bold leading-snug">{product.name}</h3>
        <p className="flex-1 text-sm text-muted">{product.description}</p>
        <b className="pt-1 text-lg">{money(product.price)}</b>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-primary !px-2 !text-xs" disabled={!available} onClick={() => { if (add(product)) go("/cart"); }}>Order Now</button>
          <button className="btn btn-outline !px-2 !text-xs" disabled={!available} onClick={() => choose(product)}>Add to Cart</button>
        </div>
      </div>
    </article>
  );
}

/* ---------- Landing (guests and signed-in customers) ---------- */
const SECTION = "mx-auto mt-20 max-w-6xl px-4";
const RISE = "motion-safe:animate-[rise_0.7s_ease-out_both]";

function Landing({ user, add, choose, browse }: Shop & { browse: (category: string) => void }) {
  const db = useDb();
  const live = db.products.filter((p) => p.active);
  const top = db.bestSellers.map((id) => live.find((p) => p.id === id)).filter((p): p is Product => !!p).slice(0, 4);
  const featured = top.length ? top : live.slice(0, 4);
  const categories = [...new Set(live.map((p) => p.category))];
  const current = user && db.orders.find((o) => isActive(o));
  const { address, hours, heroImage } = db.store;
  // Photos come from the shop's own products, so an empty shop simply shows none.
  const photos = [...new Set([...top, ...live].filter((p) => p.image))];
  const spotlight = photos.find((p) => p.maxQty > 0);
  const info = [
    ["clock", "Store hours", hours],
    ["pin", "Our location", address],
    ["wallet", "Pay your way", "Cash, card, GCash or Maya"],
  ].filter(([, , text]) => text);

  return (
    <>
      <section className="relative isolate flex min-h-[520px] items-center overflow-hidden bg-brown text-white md:min-h-[min(660px,calc(100vh-68px))]">
        <img src={heroImage || PHOTOS.hero} alt="" fetchPriority="high" decoding="async" className="absolute inset-0 -z-10 size-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-[#2b170d]/65" />
        <div className="grid w-full items-center gap-10 px-4 pt-16 pb-28 md:px-[clamp(24px,4.5vw,88px)] lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className={RISE}>
            <p className="flex items-center gap-3 text-[11px] font-extrabold tracking-[0.2em] text-[#ffe3a1] uppercase">
              <span className="h-0.5 w-8 bg-mustard" />
              {user ? `Welcome back, ${user.name.split(" ")[0]}` : "Freshly made · every day"}
            </p>
            <h1 className="mt-4 max-w-2xl text-5xl leading-[0.98] font-black tracking-[-0.04em] uppercase md:text-7xl">
              {user ? <>What's your <span className="text-mustard">mood</span> today?</> : <>Good food for <span className="text-mustard">every mood.</span></>}
            </h1>
            <p className="mt-5 max-w-xl text-base text-white/85 md:text-lg">
              Order online for pickup or delivery. Pay when you get it, or ahead with card, GCash or Maya.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button className="btn btn-primary !min-h-13 !px-7 tracking-wide uppercase" onClick={() => go("/menu")}>Order now <Icon name="arrow" size={18} /></button>
              <button className="btn !min-h-13 border border-white/40 !px-7 uppercase hover:bg-white/10" onClick={() => go(user ? "/orders" : "/register")}>
                {user ? "My orders" : "Create account"}
              </button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/80">
              {["Made to order", "Pickup or delivery", "Track your order live"].map((text) => (
                <li key={text} className="flex items-center gap-2"><span className="text-mustard"><Icon name="check" size={16} /></span>{text}</li>
              ))}
            </ul>
          </div>
          {spotlight && (
            <div className={`hidden w-72 rotate-2 rounded-xl bg-paper p-3 text-ink shadow-2xl transition hover:rotate-0 lg:block ${RISE} [animation-delay:150ms]`}>
              <div className="relative overflow-hidden rounded-lg">
                <Img src={spotlight.image} alt={spotlight.name} className="aspect-[4/3] w-full object-cover" />
                <span className="absolute top-2 left-2 rounded bg-mustard px-2 py-1 text-[10px] font-extrabold tracking-wide text-brown uppercase">{top.includes(spotlight) ? "Top pick" : "On the menu"}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-1 pt-3 pb-1">
                <span className="min-w-0">
                  <b className="block truncate text-sm">{spotlight.name}</b>
                  <b className="text-lg text-mustard-ink">{money(spotlight.price)}</b>
                </span>
                <button className="btn btn-primary !px-3" aria-label={`Add ${spotlight.name} to cart`} onClick={() => choose(spotlight)}><Icon name="plus" size={18} /></button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="relative mx-auto -mt-14 max-w-6xl px-4">
        <div className="card grid gap-x-8 gap-y-5 !rounded-xl !p-6 shadow-xl sm:grid-cols-3 sm:divide-x sm:divide-line">
          {info.map(([icon, title, text]) => (
            <div key={title} className="flex items-center gap-4 sm:pl-6 sm:first:pl-0">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-mustard/25 text-mustard-ink"><Icon name={icon} /></span>
              <span><span className="block text-[11px] tracking-wider text-muted uppercase">{title}</span><b className="text-sm">{text}</b></span>
            </div>
          ))}
        </div>
      </section>

      {current && (
        <div className="mx-auto mt-5 max-w-6xl px-4">
          <button className="card flex w-full flex-wrap items-center justify-between gap-3 !border-mustard text-left" onClick={() => go("/orders")}>
            <span><b>Order {current.number}</b><span className="ml-2 text-sm text-muted">{STATUS_LABEL[current.status]}</span></span>
            <span className="flex items-center gap-2 text-sm font-semibold text-mustard-ink">Track it <Icon name="arrow" size={16} /></span>
          </button>
        </div>
      )}

      {categories.length > 0 && (
        <section className={SECTION}>
          <PageHead eyebrow="What are you craving?" title="Browse by category" />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-4">
            {categories.map((category) => {
              const items = live.filter((p) => p.category === category);
              const image = items.find((p) => p.image)?.image;
              return (
                <button key={category} className="group relative isolate flex h-52 items-end overflow-hidden rounded-xl bg-brown text-left text-white shadow-md" onClick={() => browse(category)}>
                  {image && <Img src={image} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover transition duration-500 group-hover:scale-110" />}
                  <span className="flex w-full items-center gap-2 bg-brown/90 p-3">
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-lg">{category}</b>
                    <span className="text-xs text-white/80">{items.length} {items.length === 1 ? "item" : "items"}</span>
                  </span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mustard text-brown transition group-hover:translate-x-1"><Icon name="arrow" size={16} /></span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className={SECTION}>
        <PageHead eyebrow={top.length ? "Customer favorites" : "Made fresh"} title={top.length ? "Best sellers" : "From our menu"}>
          <button className="btn btn-outline" onClick={() => go("/menu")}>See full menu</button>
        </PageHead>
        {featured.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((p, i) => <ProductCard key={p.id} product={p} add={add} choose={choose} rank={top.length ? i + 1 : undefined} />)}
          </div>
        ) : <Empty title="The menu is being prepared. Check back soon." />}
      </section>

      <section className={`${SECTION} grid gap-5 md:grid-cols-2`}>
        {[
          { eyebrow: "Skip the line", title: "Order ahead, pick it up hot", text: "Choose a pickup time and we'll have it ready.", action: "Start an order", to: "/menu", tone: "bg-mustard text-brown", image: photos[1]?.image ?? PHOTOS.burger2 },
          { eyebrow: "Pay your way", title: "Now or at the counter", text: "Cash, card, GCash or Maya.", action: user ? "See my orders" : "Join Daily Moods", to: user ? "/orders" : "/register", tone: "bg-[#f6e4b4] text-brown", image: photos[2]?.image ?? PHOTOS.sandwich2 },
        ].map((banner) => (
          <button key={banner.eyebrow} className={`group relative flex min-h-52 overflow-hidden rounded-xl text-left ${banner.tone}`} onClick={() => go(banner.to)}>
            <span className={`relative z-10 flex flex-col justify-center gap-2 p-7 w-3/5`}>
              <span className="text-[11px] font-extrabold tracking-[0.12em] uppercase">{banner.eyebrow}</span>
              <b className="text-2xl leading-tight font-extrabold tracking-tight">{banner.title}</b>
              <span className="text-sm opacity-75">{banner.text}</span>
              <span className="mt-2 flex items-center gap-2 text-sm font-bold">{banner.action} <Icon name="arrow" size={16} /></span>
            </span>
            {<Img src={banner.image} alt="" loading="lazy" className="absolute inset-y-0 right-0 h-full w-1/2 object-cover transition duration-500 [clip-path:polygon(28%_0,100%_0,100%_100%,0_100%)] group-hover:scale-105" />}
          </button>
        ))}
      </section>

      <section className={SECTION}>
        <PageHead eyebrow="Three easy steps" title="How ordering works" />
        <ol className="grid gap-5 sm:grid-cols-3">
          {[
            ["bag", "Choose", "Add your favorites to the cart, then choose pickup or delivery.", PHOTOS.chicken],
            ["wallet", "Pay", "Pay online now, or when you get your order.", PHOTOS.drink],
            ["check", "Receive", "Collect it when it says ready, or watch the rider on the way to you.", PHOTOS.sandwich],
          ].map(([icon, title, text, image], i) => (
            <li key={title} className="card overflow-hidden !p-0">
              <Img src={image} alt="" loading="lazy" className="h-40 w-full object-cover" />
              <div className="relative p-6 pt-10">
                <span className="absolute -top-7 left-6 grid size-14 place-items-center rounded-full border-4 border-paper bg-mustard text-brown"><Icon name={icon} /></span>
                <span className="eyebrow">Step {i + 1}</span>
                <b className="mt-1 block text-lg">{title}</b>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={SECTION}>
        <div className="relative isolate flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-xl bg-brown p-8 text-cream md:p-14">
          <Img src={PHOTOS.chicken2} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-[#2b170d]/70" />
          <div>
            <p className="text-[11px] font-extrabold tracking-[0.2em] text-mustard uppercase">Hungry yet?</p>
            <h2 className="mt-2 text-3xl font-black tracking-tight uppercase md:text-4xl">Pick your mood.</h2>
          </div>
          <button className="btn btn-primary !min-h-13 !px-7 uppercase" onClick={() => go("/menu")}>Browse the menu <Icon name="arrow" size={18} /></button>
        </div>
      </section>
    </>
  );
}

/* ---------- Menu ---------- */
const SORTS: Record<string, (a: Product, b: Product) => number> = {
  Featured: () => 0,
  "Price: low to high": (a, b) => a.price - b.price,
  "Price: high to low": (a, b) => b.price - a.price,
  Name: (a, b) => a.name.localeCompare(b.name),
};

function Menu({ add, choose, category, setCategory }: Shop & { category: string; setCategory: (category: string) => void }) {
  const db = useDb();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("Featured");
  const live = db.products.filter((p) => p.active);
  const shown = live
    .filter((p) => (category === "All" || p.category === category) && p.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort(SORTS[sort]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageHead eyebrow="Made fresh when you order" title="Our menu" text="There's something delicious for every mood. Pick up or have it delivered." />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {["All", ...new Set(live.map((p) => p.category))].map((c) => (
          <button key={c} className={`chip ${category === c ? "chip-on" : ""}`} onClick={() => setCategory(c)}>{c}</button>
        ))}
      </div>
      <div className="card mb-8 flex flex-wrap gap-3 !p-3">
        <input className="input min-w-52 flex-1" type="search" placeholder="Search our menu" aria-label="Search our menu" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="input !w-52" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
          {Object.keys(SORTS).map((name) => <option key={name}>{name}</option>)}
        </select>
      </div>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-extrabold">{category}</h2>
        <span className="text-sm text-muted">{shown.length} {shown.length === 1 ? "item" : "items"}</span>
      </div>
      {shown.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => <ProductCard key={p.id} product={p} add={add} choose={choose} best={db.bestSellers.includes(p.id)} />)}
        </div>
      ) : <Empty title={db.products.length ? "Nothing matches your search" : "The menu is being prepared. Check back soon."} />}
    </div>
  );
}

/* ---------- Cart and checkout ---------- */

function Checkout({ user, cart, setQty, clear }: Shop & { user: User; clear: () => void }) {
  const db = useDb();
  const [choice, setChoice] = useState<"pickup" | "online">("pickup");
  const [method, setMethod] = useState<PayMethod>("gcash");
  const [pickupAt, setPickupAt] = useState("");
  const [note, setNote] = useState("");
  const [paying, setPaying] = useState(false);
  const [fulfilment, setFulfilment] = useState<"pickup" | "delivery">("pickup");
  const [delivery, setDelivery] = useState<DeliveryDetails>({ address: "", phone: user.phone });
  const { error, busy, attempt } = useAction();
  const toDoor = fulfilment === "delivery";

  const lines = Object.entries(cart).flatMap(([id, qty]) => {
    const product = db.products.find((p) => p.id === id);
    return product ? [{ product, qty }] : [];
  });
  const fee = toDoor ? db.store.deliveryFee : 0;
  const total = lines.reduce((sum, l) => sum + l.product.price * l.qty, 0) + fee;
  const blocked = lines.some((l) => isShort(l.product, l.qty));
  // An order for another day must be paid online: nobody can be left holding food that was made but never paid for.
  const onlineOnly = !toDoor && payOnlineOnly(pickupAt);
  const timing = onlineOnly ? "online" : choice;

  const check = () => {
    const short = lines.find((l) => isShort(l.product, l.qty));
    if (short) throw new Error(`Not enough stock for ${short.product.name}.`);
    if (toDoor) {
      if (delivery.address.trim().length < 8) throw new Error("Enter your full delivery address.");
      if (!/^09[0-9]{9}$/.test(delivery.phone.trim())) throw new Error("Enter a mobile number like 09XXXXXXXXX.");
      if (!delivery.spot) throw new Error("Mark the delivery spot on the map.");
      if (delivery.outside) throw new Error("The map pin is not on a deliverable address. Choose another spot.");
      return;
    }
    const problem = pickupError(pickupAt);
    if (problem) throw new Error(problem);
  };
  const place = async () => {
    const placed = await attempt(() => api.placeOrder({
      items: lines.map((l) => ({ productId: l.product.id, qty: l.qty })),
      timing,
      method: timing === "online" ? method : undefined,
      pickupAt: !toDoor && pickupAt ? new Date(pickupAt).toISOString() : undefined,
      note,
      delivery: toDoor && delivery.spot ? { address: delivery.address.trim(), phone: delivery.phone.trim(), ...delivery.spot } : undefined,
    }));
    setPaying(false);
    if (placed) {
      clear();
      go("/orders");
    }
  };
  const checkout = async () => {
    // Catch obvious problems before the payment screen; the database checks again.
    if (!(await attempt(check))) return;
    if (timing === "online") setPaying(true);
    else await place();
  };

  if (!lines.length)
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Empty title="Your cart is empty"><button className="btn btn-primary" onClick={() => go("/menu")}>Browse the menu</button></Empty>
      </div>
    );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <PageHead title="Your order" text={toDoor ? "Delivered to your door." : db.store.address ? `For pickup at ${db.store.address}.` : "For pickup."} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <div className="card divide-y divide-line !py-1">
            {lines.map(({ product, qty }) => (
              <div key={product.id} className="flex flex-wrap items-center gap-3 py-4">
                {product.image && <Img src={product.image} alt="" className="size-16 rounded-xl object-cover" />}
                <div className="min-w-32 flex-1">
                  <b className="block">{product.name}</b>
                  <span className="text-sm text-muted">{money(product.price)}</span>
                  {isShort(product, qty) && <span className="badge badge-bad ml-2">{!product.active || !product.maxQty ? "Out of stock" : `Only ${product.maxQty} left`}</span>}
                </div>
                <div className="stepper">
                  <button aria-label={`One less ${product.name}`} onClick={() => setQty(product.id, qty - 1)}><Icon name="minus" size={14} /></button>
                  <span>{qty}</span>
                  <button aria-label={`One more ${product.name}`} disabled={!product.active || !cartRoom(product.maxQty, qty)} onClick={() => setQty(product.id, qty + 1)}><Icon name="plus" size={14} /></button>
                </div>
                <b className="w-20 text-right">{money(product.price * qty)}</b>
                <button className="btn btn-ghost !px-2" aria-label={`Remove ${product.name}`} onClick={() => setQty(product.id, 0)}><Icon name="close" size={16} /></button>
              </div>
            ))}
          </div>
          <div className="segmented">
            {(["pickup", "delivery"] as const).map((f) => <button type="button" key={f} className={`segment ${fulfilment === f ? "segment-on" : ""}`} onClick={() => setFulfilment(f)}>{f === "pickup" ? "Pick up" : "Delivery"}</button>)}
          </div>
          {toDoor && <DeliveryFields value={delivery} onChange={setDelivery} />}
          <div className="card grid gap-4 sm:grid-cols-2">
            {!toDoor && <Field label="Pickup time (leave empty for as soon as possible)"><input className="input" type="datetime-local" min={localInput(new Date())} value={pickupAt} onChange={(e) => setPickupAt(e.target.value)} /></Field>}
            <Field label="Note for the kitchen"><input className="input" maxLength={200} placeholder="No onions, less ice…" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
        </div>
        <aside className="card space-y-4 lg:sticky lg:top-24">
          <h2 className="font-bold">Payment</h2>
          {([["pickup", toDoor ? "Pay on delivery" : "Pay at pickup", toDoor ? "Pay the rider in cash" : "Pay at the counter when you collect"], ["online", "Pay online now", "Card, GCash or Maya"]] as const).map(([value, title, text]) => {
            const off = value === "pickup" && onlineOnly;
            return (
              <label key={value} className={`choice ${timing === value ? "choice-on" : ""} ${off ? "opacity-50" : ""}`}>
                <input type="radio" name="timing" checked={timing === value} disabled={off} onChange={() => setChoice(value)} />
                <span><b className="block text-sm">{title}</b><span className="text-xs text-muted">{off ? "Not available for a pickup on another day" : text}</span></span>
              </label>
            );
          })}
          {timing === "online" && (
            <div className="grid grid-cols-3 gap-2">
              {(["gcash", "maya", "card"] as const).map((m) => (
                <button key={m} className={`chip !justify-center ${method === m ? "chip-on" : ""}`} onClick={() => setMethod(m)}>{METHOD_LABEL[m]}</button>
              ))}
            </div>
          )}
          {toDoor && <div className="flex justify-between text-sm"><span>Delivery fee</span><span>{fee ? money(fee) : "Free"}</span></div>}
          <div className="flex justify-between border-t border-line pt-4 text-lg font-extrabold"><span>Total</span><span>{money(total)}</span></div>
          <ErrorNote message={error} />
          {blocked && <p className="text-sm font-semibold text-danger">Remove or reduce the out-of-stock items to continue.</p>}
          <button className="btn btn-primary !min-h-12 w-full" onClick={() => void checkout()} disabled={busy || blocked}>{timing === "online" ? "Continue to payment" : "Place order"}</button>
        </aside>
      </div>
      {paying && <PaymentModal method={method} total={total} onClose={() => setPaying(false)} onPaid={() => void place()} />}
    </div>
  );
}

/** Simulated payment. Nothing typed here is stored or sent anywhere. */
function PaymentModal({ method, total, onClose, onPaid }: { method: PayMethod; total: number; onClose: () => void; onPaid: () => void }) {
  return (
    <Modal title={`Pay with ${METHOD_LABEL[method]}`} onClose={onClose}>
      <p className="mb-4 rounded-xl bg-mustard/15 px-3 py-2 text-sm"><b>Demo payment.</b> No money moves. Do not type real card or account details.</p>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onPaid(); }}>
        {method === "card" ? (
          <>
            <Field label="Name on card"><input className="input" required autoComplete="off" /></Field>
            <Field label="Card number (any 16 digits)"><input className="input" required inputMode="numeric" autoComplete="off" pattern="[0-9 ]{16,19}" placeholder="0000 0000 0000 0000" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Expiry"><input className="input" required autoComplete="off" pattern="(0[1-9]|1[0-2])/[0-9]{2}" placeholder="MM/YY" /></Field>
              <Field label="CVC"><input className="input" required inputMode="numeric" autoComplete="off" pattern="[0-9]{3,4}" placeholder="000" /></Field>
            </div>
          </>
        ) : (
          <Field label={`${METHOD_LABEL[method]} mobile number`}><input className="input" required inputMode="numeric" autoComplete="off" pattern="09[0-9]{9}" placeholder="09XXXXXXXXX" /></Field>
        )}
        <button className="btn btn-primary !min-h-12 w-full">Pay {money(total)}</button>
      </form>
    </Modal>
  );
}

/* ---------- My orders ---------- */
const STEPS = ["placed", "preparing", "ready"] as const;
const DELIVERY_STEPS = ["placed", "preparing", "ready", "out_for_delivery", "delivered"] as const;

function Orders() {
  const db = useDb();
  const [cancelling, setCancelling] = useState<Order>();
  const { error, attempt } = useAction();
  const mine = db.orders;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <PageHead title="My orders" text="Status updates as the kitchen works on it." />
      <ErrorNote message={error} />
      {!mine.length && <Empty title="No orders yet"><button className="btn btn-primary" onClick={() => go("/menu")}>Order something</button></Empty>}
      <div className="space-y-4">
        {mine.map((order) => (
          <article key={order.id} className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><b>{order.number}</b><span className="ml-2 text-sm text-muted">{when(order.createdAt)}</span></div>
              <StatusBadge status={order.status} />
            </div>
            {order.status !== "cancelled" && (() => {
              const steps: readonly Order["status"][] = order.orderType === "delivery" ? DELIVERY_STEPS : STEPS;
              return (
                <ol className={`grid gap-2 ${steps.length > 3 ? "grid-cols-5" : "grid-cols-3"}`}>
                  {steps.map((step, i) => (
                    <li key={step} className="text-center text-[11px] font-semibold">
                      <span className={`mb-1.5 block h-1.5 rounded-full ${i <= steps.indexOf(order.status) ? "bg-mustard" : "bg-sand"}`} />
                      {order.orderType === "delivery" && step === "ready" ? "Finding a rider" : STATUS_LABEL[step]}
                    </li>
                  ))}
                </ol>
              );
            })()}
            {order.status === "out_for_delivery" && <DeliveryTracker order={order} />}
            <ul className="text-sm">
              {order.lines.map((l) => (
                <li key={l.id} className="flex justify-between py-0.5"><span>{l.qty} × {l.name}</span><span>{money(l.qty * l.price)}</span></li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
              <span className="text-muted">
                {paymentText(order)} · {order.orderType === "delivery" ? <>Deliver to {order.address}{order.deliveryFee ? ` (includes ${money(order.deliveryFee)} fee)` : ""}</> : <>Pickup {order.pickupAt ? when(order.pickupAt) : "as soon as ready"}</>}
              </span>
              <b className="text-base">{money(order.total)}</b>
            </div>
            {order.proofPhoto && <ProofButton path={order.proofPhoto} />}
            {order.status === "placed" && <button className="btn btn-ghost !text-danger" onClick={() => setCancelling(order)}>Cancel order</button>}
          </article>
        ))}
      </div>
      {cancelling && (
        <Confirm title={`Cancel ${cancelling.number}?`} action="Cancel order"
          text={cancelling.payment === "paid" ? "Your demo payment will be marked as refunded." : "The kitchen will not prepare it."}
          onClose={() => setCancelling(undefined)} onYes={() => void attempt(() => api.cancelOrder(cancelling.id))} />
      )}
    </div>
  );
}

function Account({ user }: { user: User }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <PageHead title="My account" />
      <div className="grid items-start gap-6 md:grid-cols-2"><ProfileForm user={user} /><PasswordForm user={user} /></div>
    </div>
  );
}

/* ---------- Log in / sign up ---------- */
function Auth({ register }: { register: boolean }) {
  const { error, ok, busy, attempt } = useAction();
  return (
    <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-12 md:grid-cols-2">
      <div className="hidden space-y-5 md:block">
        <Logo onClick={() => go("/")} />
        <h2 className="text-5xl leading-[1.05] font-extrabold tracking-tight">Fresh food, made just for you.</h2>
        <p className="text-muted">Your favorites, made fresh and ready when you pick up.</p>
        <p className="flex flex-wrap gap-5 text-sm text-muted">
          {["Made to order", "Easy checkout"].map((text) => <span key={text} className="flex items-center gap-1.5"><Icon name="check" size={16} /> {text}</span>)}
        </p>
      </div>
      <div className="mx-auto w-full max-w-md">
        <form className="card space-y-4 !rounded-xl !p-8 shadow-xl" onSubmit={(e) => {
          const v = formValues(e);
          void attempt(async () => {
            if (register) {
              if (v.password !== v.confirm) throw new Error("The passwords do not match.");
              if (!(await api.register({ name: v.name, email: v.email, phone: v.phone, password: v.password })))
                return "Check your email to confirm your account, then log in.";
            } else await api.signIn(v.email, v.password);
            go("/");
          }, "*");
        }}>
          <div className="text-center">
            <h1 className="text-2xl font-extrabold">{register ? "Create your account" : "Welcome back"}</h1>
            <p className="text-sm text-muted">{register ? "It takes less than a minute." : "Log in to order your Daily Moods favorites."}</p>
          </div>
          {register && <Field label="Full name"><input className="input" name="name" required autoComplete="name" /></Field>}
          <Field label="Email address"><input className="input" name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></Field>
          {register && <Field label="Mobile number"><input className="input" name="phone" type="tel" required autoComplete="tel" /></Field>}
          <Field label="Password"><input className="input" name="password" type="password" required minLength={register ? MIN_PASSWORD : undefined} autoComplete={register ? "new-password" : "current-password"} /></Field>
          {register && <Field label="Confirm password"><input className="input" name="confirm" type="password" required autoComplete="new-password" /></Field>}
          <ErrorNote message={error} /><OkNote message={ok} />
          <button className="btn btn-primary !min-h-12 w-full" disabled={busy}>{register ? "Sign up" : "Log in"}</button>
          <div className="flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
          <button type="button" className="btn btn-outline w-full" onClick={() => go(register ? "/login" : "/register")}>{register ? "I already have an account" : "Create new account"}</button>
          <button type="button" className="w-full text-sm font-bold text-mustard-ink" onClick={() => go("/menu")}>Continue browsing as guest</button>
        </form>
        <button className="mx-auto mt-4 block text-xs text-muted" onClick={() => go("/")}>‹ Back to store</button>
      </div>
    </div>
  );
}
