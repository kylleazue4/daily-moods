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

/** What the years chart compares: months of a year, or the days of one month, or the hours of one date. */
export type YearPeriod = { level: "day" | "hour"; date: Date };

/** The level of detail that suits the dates a drill-down reached. Longer than a month stays by month. */
export function yearPeriod(from: Date, to: Date): YearPeriod | undefined {
  const days = Math.round((midnight(to).getTime() - midnight(from).getTime()) / 86400000) + 1;
  return days <= 31 ? { level: days <= 1 ? "hour" : "day", date: from } : undefined;
}

/**
 * Each year, one total per slot: month, day of the month, or hour. `first` to `last` are the slots worth drawing,
 * and `running` marks a year whose last slot is not over yet. `toDate` stops at today, so years compare fairly.
 */
export function yearly(orders: Sale[], filters: Filters, now = new Date(), period?: YearPeriod) {
  const month = period?.date.getMonth() ?? 0;
  const day = period?.date.getDate() ?? 1;
  const size = (year: number) => (!period ? 12 : period.level === "hour" ? 24 : new Date(year, month + 1, 0).getDate());
  const slot = (at: Date) => (!period ? at.getMonth() : period.level === "hour" ? at.getHours() : at.getDate() - 1);
  const inside = (at: Date) => !period || (at.getMonth() === month && (period.level === "day" || at.getDate() === day));

  const years = new Map<number, { year: number; slots: Totals[]; total: Totals; toDate: Totals }>();
  const today = now.getMonth() * 100 + now.getDate();
  for (const { sales, items, at } of matching(orders, filters)) {
    if (!inside(at)) continue;
    const year = at.getFullYear();
    const row = years.get(year) ?? { year, slots: Array.from({ length: size(year) }, empty), total: empty(), toDate: empty() };
    years.set(year, row);
    add(row.slots[slot(at)], sales, items);
    add(row.total, sales, items);
    // A drilled period that today is not part of has nothing to cut off.
    const cut = !period || (period.level === "day" && month === now.getMonth());
    if (!cut || at.getMonth() * 100 + at.getDate() <= today) add(row.toDate, sales, items);
  }

  // The first year is partial when records start after the period's first week, or after the first day of a drilled month.
  const first = new Date(firstSale(orders));
  const late = period?.level !== "hour" && first > new Date(first.getFullYear(), month, period ? 2 : 8);
  return [...years.values()].sort((a, b) => a.year - b.year).map((y) => {
    const partial = late && y.year === first.getFullYear();
    // Where today falls in this year's slots, if it does.
    const current = y.year !== now.getFullYear() ? -1
      : !period ? now.getMonth()
      : period.level === "day" && month === now.getMonth() ? now.getDate() - 1
      : period.level === "hour" && month === now.getMonth() && day === now.getDate() ? now.getHours() : -1;
    const ahead = y.year === now.getFullYear() && period && (month > now.getMonth() || (month === now.getMonth() && day > now.getDate() && period.level === "hour"));
    return {
      ...y, partial,
      first: partial ? Math.max(0, y.slots.findIndex((s) => s.orders > 0)) : 0,
      last: ahead ? -1 : current >= 0 ? current : y.slots.length - 1,
      running: current >= 0,
    };
  });
}
