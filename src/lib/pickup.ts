/* Pickup date rules. Values are what a datetime-local input holds: "YYYY-MM-DDTHH:mm" in the customer's own time. */
const pad = (n: number) => String(n).padStart(2, "0");

/** A Date in the format a datetime-local input expects. */
export const localInput = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** True when the pickup is today. No time chosen means as soon as possible, which is today. */
export const isToday = (value: string, now = new Date()) => !value || value.slice(0, 10) === localInput(now).slice(0, 10);

/** Orders for another day must be paid online, so a no-show cannot leave food made and unpaid. */
export const payOnlineOnly = (value: string, now = new Date()) => !isToday(value, now);

/** Empty string when the pickup time is fine, otherwise what to tell the customer. */
export function pickupError(value: string, now = new Date()) {
  if (!value) return "";
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return "Choose a valid pickup date and time.";
  return time > now.getTime() ? "" : "Pickup time must be in the future.";
}
