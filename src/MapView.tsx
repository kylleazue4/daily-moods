/* OpenStreetMap through Leaflet. Loaded only when a map is first shown. */
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { SHOP, type Point } from "./lib/geo.ts";
/** path draws a route; navigating makes the map taller and keeps the rider in the middle. */
type Props = { pin?: Point; rider?: Point; onPick?: (at: Point) => void; path?: [number, number][]; navigating?: boolean; shop?: boolean };

export default function MapView({ pin, rider, onPick, path, navigating, shop }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(undefined);
  const layer = useRef<L.LayerGroup>(undefined);
  const pick = useRef(onPick);
  pick.current = onPick;
  // Move the view only when a marker first appears or the pin changes, so the user can pan freely.
  const shown = useRef("");

  useEffect(() => {
    const m = L.map(box.current!).setView([SHOP.lat, SHOP.lng], 15);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    m.on("click", (e) => pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      shown.current = "";
    };
  }, []);

  useEffect(() => {
    const m = map.current!;
    layer.current!.clearLayers();
    const dot = (at: Point, color: string, label: string) =>
      L.circleMarker([at.lat, at.lng], { radius: 10, color: "#fff", weight: 3, fillColor: color, fillOpacity: 1 })
        .bindTooltip(label, { permanent: true, direction: "top", offset: [0, -8] }).addTo(layer.current!);
    if (path) L.polyline(path, { color: "#2a6fb0", weight: 6, opacity: 0.85 }).addTo(layer.current!);
    if (shop) dot(SHOP, "#e0a526", "Daily Moods");
    if (pin) dot(pin, "#4a2c1d", "Deliver here");
    if (rider) dot(rider, "#2a6fb0", "Rider");

    m.invalidateSize();
    if (navigating && rider) {
      m.setView([rider.lat, rider.lng], Math.max(m.getZoom(), 17));
      shown.current = "";
      return;
    }
    const key = `${pin?.lat},${pin?.lng},${Boolean(rider)}`;
    if (key === shown.current) return;
    shown.current = key;
    // Zoom out far enough to see every marker.
    const points = [shop ? SHOP : undefined, pin, rider].filter((p): p is Point => Boolean(p)).map((p) => [p.lat, p.lng] as [number, number]);
    if (points.length > 1) m.fitBounds(L.latLngBounds(points).pad(0.3), { maxZoom: 17 });
    else if (points.length) m.setView(points[0], 17);
  }, [pin?.lat, pin?.lng, rider?.lat, rider?.lng, path, navigating]);

  // Leaflet adds its own classes to its element, so React must never rewrite that element's className.
  return (
    <div className={`relative z-0 w-full overflow-hidden rounded-lg border border-line ${navigating ? "h-[60vh]" : "h-64"}`}>
      <div ref={box} className="size-full" aria-label="Map" />
    </div>
  );
}
