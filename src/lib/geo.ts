/* Distances for deliveries. The database checks the same rule in complete_delivery (supabase/add-delivery.sql). */
export type Point = { lat: number; lng: number };
export type Fix = Point & { accuracy: number };

export const ARRIVE_METRES = 100;

/** The Daily Moods shop: 10°44'16.7"N 122°57'49.6"E. */
export const SHOP: Point = { lat: 10.737972, lng: 122.963778 };

export function metresBetween(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const atAddress = (at: Fix, address: Point) => metresBetween(at, address) <= ARRIVE_METRES + Math.min(at.accuracy, 50);

/** What to tell someone whose location could not be read. secure is false on a plain http address. */
export const locationProblem = (denied: boolean, secure: boolean) =>
  !denied ? "Your location could not be found. Check that GPS is on and try again."
  : !secure ? "Phones only share location on an https address. Open the deployed site instead."
  : "Location permission is off. Press Allow location. If nothing appears, tap the icon beside the web address, open Permissions, set Location to Allow, then press it again.";
