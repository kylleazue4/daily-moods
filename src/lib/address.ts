/* Address lookup with OpenStreetMap's free Nominatim server. Its rules: no search-as-you-type and at
   most one request a second, so look up only when the customer finishes typing or places a pin. */
import { SHOP, type Point } from "./geo.ts";

const SERVER = "https://nominatim.openstreetmap.org";
const STREET_RANK = 26; // Nominatim's rank for a street; houses are higher
const AREA_RANK = 18; // barangay or village; anything lower is a whole town or province

type Send = (url: string) => Promise<Response>;

async function ask(path: string, params: Record<string, string>, send: Send) {
  const failed = new Error("The address could not be checked. Check your connection and try again.");
  const query = new URLSearchParams({ format: "jsonv2", "accept-language": "en", ...params });
  const response = await send(`${SERVER}/${path}?${query}`).catch(() => { throw failed; });
  if (!response.ok) throw failed;
  return response.json().catch(() => { throw failed; });
}

/** Where a typed address is, preferring places near the shop. Undefined when it cannot be placed. */
export async function findAddress(text: string, send: Send = (u) => fetch(u), pause = 1100): Promise<{ point: Point; exact: boolean } | undefined> {
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  const near = [SHOP.lng - 0.3, SHOP.lat + 0.3, SHOP.lng + 0.3, SHOP.lat - 0.3].join(",");
  // Map data rarely has house numbers or landmarks, so retry without the leading parts.
  for (let skip = 0; skip < Math.max(1, Math.min(3, parts.length - 1)); skip++) {
    if (skip) await new Promise((done) => setTimeout(done, pause));
    const [hit] = await ask("search", { q: parts.slice(skip).join(", "), countrycodes: "ph", viewbox: near, limit: "1" }, send);
    if (hit && hit.place_rank >= AREA_RANK)
      return { point: { lat: Number(hit.lat), lng: Number(hit.lon) }, exact: skip === 0 && hit.place_rank >= STREET_RANK };
  }
  return undefined;
}

/** The address under a pin. Undefined at sea or outside the Philippines. */
export async function addressAt(at: Point, send: Send = (u) => fetch(u)): Promise<string | undefined> {
  const { address: a } = await ask("reverse", { lat: String(at.lat), lon: String(at.lng), zoom: "18" }, send);
  if (!a || a.country_code !== "ph") return undefined;
  const parts = [
    [a.house_number, a.road].filter(Boolean).join(" "),
    a.neighbourhood ?? a.quarter, a.village ?? a.suburb, a.city ?? a.town ?? a.municipality, a.state ?? a.province,
  ];
  return [...new Set(parts.filter(Boolean))].join(", ") || undefined;
}
