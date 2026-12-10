/* Sales figures for the admin dashboard. Only paid, uncancelled orders count. */
import type { Order, OrderLine, PayMethod } from "./types.ts";

/** The parts of an order that analysis needs; a full Order also fits. */
export type Sale = Pick<Order, "id" | "createdAt" | "channel" | "method" | "payment" | "status" | "total"> & {
  lines: Pick<OrderLine, "name" | "category" | "price" | "qty">[];
};
export type Group = "hour" | "day" | "week" | "month" | "year";
/** hours is an inclusive range of the day; weekday counts from Monday = 0. */
export type Filters = { channel?: Order["channel"]; method?: PayMethod; category?: string; product?: string; hours?: [number, number]; weekday?: number };
export type Totals = { sales: number; orders: number; items: number; average: number };

const empty = (): Totals => ({ sales: 0, orders: 0, items: 0, average: 0 });
const add = (t: Totals, sales: number, items: number) => {
  t.sales += sales;
  t.orders += 1;
  t.items += items;
  t.average = t.sales / t.orders;
};
const midnight = (d: Date, days = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

/** Paid orders that match the filters, reduced to the matching lines when a category is chosen. */
function* matching(orders: Sale[], { channel, method, category, product, hours, weekday }: Filters) {
  for (const order of orders) {
    if (order.payment !== "paid" || order.status === "cancelled") continue;
    if ((channel && order.channel !== channel) || (method && order.method !== method)) continue;
    const at = new Date(order.createdAt);
    if (hours && (at.getHours() < hours[0] || at.getHours() > hours[1])) continue;
    if (weekday !== undefined && (at.getDay() + 6) % 7 !== weekday) continue;
    const narrowed = Boolean(category || product);
    const lines = narrowed ? order.lines.filter((l) => (!category || l.category === category) && (!product || l.name === product)) : order.lines;
    if (narrowed && !lines.length) continue;
    const sales = narrowed ? lines.reduce((sum, l) => sum + l.price * l.qty, 0) : order.total;
    yield { order, lines, sales, items: lines.reduce((sum, l) => sum + l.qty, 0), at };
  }
}

const bucketStart = (d: Date, group: Group) =>
  group === "hour" ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours())
  : group === "year" ? new Date(d.getFullYear(), 0, 1)
  : group === "month" ? new Date(d.getFullYear(), d.getMonth(), 1)
  : group === "week" ? midnight(d, -((d.getDay() + 6) % 7))
  : midnight(d);
const bucketAfter = (d: Date, group: Group) =>
  group === "hour" ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1)
  : group === "year" ? new Date(d.getFullYear() + 1, 0, 1)
  : group === "month" ? new Date(d.getFullYear(), d.getMonth() + 1, 1)
  : midnight(d, group === "week" ? 7 : 1);

export function autoGroup(from: Date, to: Date): Group {
  const days = Math.round((midnight(to).getTime() - midnight(from).getTime()) / 86400000) + 1;
  return days <= 1 ? "hour" : days <= 45 ? "day" : days <= 190 ? "week" : "month";
}

/** The first and last day behind one bar, kept inside the dates already shown. */
export function drillPeriod(start: Date, group: Group, from: Date, to: Date): [Date, Date] {
  const first = midnight(bucketStart(start, group));
  const last = group === "hour" ? first : midnight(bucketAfter(bucketStart(start, group), group), -1);
  return [first < midnight(from) ? midnight(from) : first, last > midnight(to) ? midnight(to) : last];
}

/** When records begin: a comparison with an earlier, empty time would mislead. */
const firstSale = (orders: Sale[]) => orders.reduce((min, o) => Math.min(min, Date.parse(o.createdAt)), Infinity);

/** Everything about the days from `from` to `to`, both included. */
export function report(orders: Sale[], { from, to, group, ...filters }: Filters & { from: Date; to: Date; group: Group }) {
  const start = midnight(from);
  const end = midnight(to, 1);
  const days = Math.round((end.getTime() - start.getTime()) / 86400000);
  const earlier = midnight(start, -days);

  const series: { date: Date; total: Totals; walk_in: Totals; online: Totals }[] = [];
  for (let date = bucketStart(start, group); date < end; date = bucketAfter(date, group))
    series.push({ date, total: empty(), walk_in: empty(), online: empty() });
  const buckets = new Map(series.map((b) => [b.date.getTime(), b]));

  const current = empty();
  const previous = empty();
  const products = new Map<string, { name: string; qty: number; sales: number }>();
  const byCategory: Record<string, number> = {};
  const byChannel: Record<string, number> = {};
  const byMethod: Record<string, number> = {};
  const byHour = Array<number>(24).fill(0);
  const byWeekday = Array<number>(7).fill(0); // Monday first

  for (const { order, lines, sales, items, at } of matching(orders, filters)) {
    if (at >= earlier && at < start) add(previous, sales, items);
    if (at < start || at >= end) continue;
    add(current, sales, items);
    const bucket = buckets.get(bucketStart(at, group).getTime())!;
    add(bucket.total, sales, items);
    add(bucket[order.channel], sales, items);
    byChannel[order.channel] = (byChannel[order.channel] ?? 0) + sales;
    if (order.method) byMethod[order.method] = (byMethod[order.method] ?? 0) + sales;
    byHour[at.getHours()] += 1;
    byWeekday[(at.getDay() + 6) % 7] += 1;
    for (const line of lines) {
      const row = products.get(line.name) ?? { name: line.name, qty: 0, sales: 0 };
      row.qty += line.qty;
      row.sales += line.qty * line.price;
      products.set(line.name, row);
      byCategory[line.category] = (byCategory[line.category] ?? 0) + line.qty * line.price;
    }
  }

  return {
    current, previous, comparable: firstSale(orders) < midnight(earlier, 1).getTime(), series, byCategory, byChannel, byMethod, byHour, byWeekday,
    products: [...products.values()].sort((a, b) => b.sales - a.sales || b.qty - a.qty),
  };
}

/** Each year by month. `toDate` stops at today's month and day, so years compare fairly. */
export function yearly(orders: Sale[], filters: Filters, now = new Date()) {
  const years = new Map<number, { year: number; months: Totals[]; total: Totals; toDate: Totals }>();
  const today = now.getMonth() * 100 + now.getDate();
  for (const { sales, items, at } of matching(orders, filters)) {
    const year = at.getFullYear();
    const row = years.get(year) ?? { year, months: Array.from({ length: 12 }, empty), total: empty(), toDate: empty() };
    years.set(year, row);
    add(row.months[at.getMonth()], sales, items);
    add(row.total, sales, items);
    if (at.getMonth() * 100 + at.getDate() <= today) add(row.toDate, sales, items);
  }
  // The first year is partial when records start after its first week.
  const first = new Date(firstSale(orders));
  const late = first > new Date(first.getFullYear(), 0, 8);
  return [...years.values()].sort((a, b) => a.year - b.year).map((y) => ({ ...y, partial: late && y.year === first.getFullYear() }));
}
