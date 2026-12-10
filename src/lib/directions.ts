/* Road directions from the free OSRM demo server (OpenStreetMap data). It has no uptime promise;
   point SERVER at your own or a paid OSRM server if the shop starts to depend on it. */
import { metresBetween, type Point } from "./geo.ts";

const SERVER = "https://router.project-osrm.org";
const OFF_ROUTE_METRES = 60;

export type Directions = { path: [number, number][]; metres: number; seconds: number; steps: { text: string; metres: number }[] };

export function stepText(type: string, modifier: string | undefined, name: string) {
  const onto = name ? ` onto ${name}` : "";
  if (type === "arrive") return "Arrive at the delivery address";
  if (type === "depart") return name ? `Start on ${name}` : "Start";
  if (type === "roundabout" || type === "rotary") return `Take the roundabout${onto}`;
  if (!modifier || modifier === "straight") return `Continue${onto}`;
  if (modifier === "uturn") return `Make a U-turn${onto}`;
  return `Turn ${modifier}${onto}`;
}

export async function fetchDirections(from: Point, to: Point, send: (url: string) => Promise<Response> = (u) => fetch(u)): Promise<Directions> {
  const url = `${SERVER}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
  const busy = new Error("Directions could not be loaded. Check your connection and try again.");
  const response = await send(url).catch(() => { throw busy; });
  const data = await response.json().catch(() => { throw busy; });
  if (data.code === "NoRoute" || (response.ok && !data.routes?.[0])) throw new Error("No road route to that spot was found.");
  if (!response.ok) throw busy;
  const route = data.routes[0];
  return {
    path: route.geometry.coordinates.map(([lng, lat]: [number, number]) => [lat, lng]),
    metres: route.distance,
    seconds: route.duration,
    steps: route.legs[0].steps.map((s: { distance: number; name: string; maneuver: { type: string; modifier?: string } }) => ({
      text: stepText(s.maneuver.type, s.maneuver.modifier, s.name), metres: s.distance,
    })),
  };
}

/** True when the rider has left the drawn line and needs a new route. */
export function offRoute(at: Point, path: [number, number][]) {
  // Flat-earth projection around the rider: accurate enough over a street's length.
  const k = Math.cos((at.lat * Math.PI) / 180);
  const near = path.slice(1).some(([lat2, lng2], i) => {
    const [lat1, lng1] = path[i];
    const dx = (lng2 - lng1) * k, dy = lat2 - lat1;
    const t = Math.max(0, Math.min(1, (((at.lng - lng1) * k) * dx + (at.lat - lat1) * dy) / (dx * dx + dy * dy || 1)));
    return metresBetween(at, { lat: lat1 + (lat2 - lat1) * t, lng: lng1 + (lng2 - lng1) * t }) <= OFF_ROUTE_METRES;
  });
  return !near;
}
