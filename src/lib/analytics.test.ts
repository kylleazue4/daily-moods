import { test } from "node:test";
import assert from "node:assert/strict";
import { autoGroup, drillPeriod, report, yearly, yearPeriod, type Sale } from "./analytics.ts";

const day = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const sale = (at: Date, extra: Partial<Sale> = {}): Sale => ({
  id: String(at.getTime()), createdAt: at.toISOString(), channel: "walk_in", method: "cash", payment: "paid", status: "ready", total: 250,
  lines: [{ name: "Burger", category: "Burgers", price: 100, qty: 2 }, { name: "Cola", category: "Drinks", price: 50, qty: 1 }], ...extra,
});
const march = { from: day(2026, 3, 1), to: day(2026, 3, 10), group: "day" as const };

test("counts only paid, uncancelled orders inside the dates, both ends included", () => {
  const r = report([
    sale(day(2026, 3, 1, 0)),
    sale(day(2026, 3, 10, 23), { channel: "online", method: "gcash" }),
    sale(day(2026, 3, 5), { payment: "unpaid" }),
    sale(day(2026, 3, 6), { status: "cancelled", payment: "refunded" }),
    sale(day(2026, 3, 11)),
  ], march);
  assert.deepEqual(r.current, { sales: 500, orders: 2, items: 6, average: 250 });
  assert.equal(r.series.length, 10);
  assert.equal(r.series[0].walk_in.sales, 250);
  assert.equal(r.series[9].online.sales, 250);
  assert.deepEqual(r.products[0], { name: "Burger", qty: 4, sales: 400 });
  assert.deepEqual(r.byMethod, { cash: 250, gcash: 250 });
  assert.equal(r.byHour[23], 1);
});

test("compares with the same number of days just before", () => {
  const r = report([sale(day(2026, 3, 2)), sale(day(2026, 2, 28)), sale(day(2026, 2, 19)), sale(day(2026, 2, 18))], march);
  assert.equal(r.current.orders, 1);
  assert.equal(r.previous.orders, 2);
});

test("filters by channel, payment method and category", () => {
  const orders = [sale(day(2026, 3, 2)), sale(day(2026, 3, 3), { channel: "online", method: "card" })];
  assert.equal(report(orders, { ...march, channel: "online" }).current.orders, 1);
  assert.equal(report(orders, { ...march, method: "cash" }).current.sales, 250);
  const drinks = report(orders, { ...march, category: "Drinks" });
  assert.deepEqual(drinks.current, { sales: 100, orders: 2, items: 2, average: 50 });
  assert.deepEqual(drinks.products.map((p) => p.name), ["Cola"]);
});

test("groups into weeks starting Monday, months and years without gaps", () => {
  const r = report([sale(day(2026, 1, 15)), sale(day(2026, 3, 2))], { from: day(2026, 1, 15), to: day(2026, 3, 10), group: "month" });
  assert.deepEqual(r.series.map((b) => [b.date.getMonth(), b.total.orders]), [[0, 1], [1, 0], [2, 1]]);
  const weeks = report([], { ...march, group: "week" }).series;
  assert.deepEqual(weeks.map((b) => b.date.getDate()), [23, 2, 9]);
  assert.equal(report([], { from: day(2024, 6, 1), to: day(2026, 1, 1), group: "year" }).series.length, 3);
});

test("picks a grouping that keeps the chart readable", () => {
  assert.equal(autoGroup(day(2026, 3, 1), day(2026, 3, 30)), "day");
  assert.equal(autoGroup(day(2026, 1, 1), day(2026, 3, 30)), "week");
  assert.equal(autoGroup(day(2021, 1, 1), day(2026, 3, 30)), "month");
});

test("lays out every year by month, comparing years up to the same date", () => {
  const rows = yearly([sale(day(2025, 1, 5)), sale(day(2025, 12, 5)), sale(day(2026, 1, 5)), sale(day(2026, 2, 5))], {}, day(2026, 3, 10));
  assert.deepEqual(rows.map((y) => y.year), [2025, 2026]);
  assert.equal(rows[0].slots[11].sales, 250);
  assert.equal(rows[0].total.sales, 500);
  assert.equal(rows[0].toDate.sales, 250);
  assert.equal(rows[1].toDate.sales, 500);
});

test("does not compare against a time before records began", () => {
  assert.equal(report([sale(day(2026, 2, 28)), sale(day(2026, 3, 2))], march).comparable, false);
  assert.equal(report([sale(day(2026, 2, 1)), sale(day(2026, 3, 2))], march).comparable, true);
  const rows = yearly([sale(day(2024, 9, 1)), sale(day(2025, 1, 3)), sale(day(2026, 1, 3))], {}, day(2026, 3, 10));
  assert.deepEqual(rows.map((y) => y.partial), [true, false, false]);
});

test("a single day is grouped by hour", () => {
  assert.equal(autoGroup(day(2026, 3, 5), day(2026, 3, 5)), "hour");
  const r = report([sale(day(2026, 3, 5, 14))], { from: day(2026, 3, 5), to: day(2026, 3, 5), group: "hour" });
  assert.equal(r.series.length, 24);
  assert.equal(r.series[14].total.sales, 250);
});

test("drill filters narrow by product, hour of day and weekday", () => {
  const orders = [sale(day(2026, 3, 2, 11)), sale(day(2026, 3, 3, 18))]; // a Monday and a Tuesday
  assert.equal(report(orders, { ...march, product: "Cola" }).current.sales, 100);
  assert.equal(report(orders, { ...march, hours: [18, 18] }).current.orders, 1);
  assert.equal(report(orders, { ...march, weekday: 0 }).byHour[11], 1);
  assert.equal(report(orders, { ...march, weekday: 0 }).current.orders, 1);
});

test("drilling into a bar keeps to the dates already shown", () => {
  assert.deepEqual(drillPeriod(day(2026, 3, 1, 0), "month", day(2026, 3, 10), day(2026, 5, 1)), [day(2026, 3, 10, 0), day(2026, 3, 31, 0)]);
  assert.deepEqual(drillPeriod(day(2026, 1, 1, 0), "year", day(2025, 1, 1), day(2026, 2, 15)), [day(2026, 1, 1, 0), day(2026, 2, 15, 0)]);
  assert.deepEqual(drillPeriod(day(2026, 3, 9, 0), "week", day(2026, 3, 1), day(2026, 3, 31)), [day(2026, 3, 9, 0), day(2026, 3, 15, 0)]);
  assert.deepEqual(drillPeriod(day(2026, 3, 9, 0), "day", day(2026, 3, 1), day(2026, 3, 31)), [day(2026, 3, 9, 0), day(2026, 3, 9, 0)]);
});

test("the years chart drills to the days of a month and the hours of a day", () => {
  assert.equal(yearPeriod(day(2026, 1, 1), day(2026, 12, 31)), undefined);
  assert.deepEqual(yearPeriod(day(2026, 3, 1), day(2026, 3, 31)), { level: "day", date: day(2026, 3, 1) });
  assert.deepEqual(yearPeriod(day(2026, 3, 5), day(2026, 3, 5)), { level: "hour", date: day(2026, 3, 5) });

  const orders = [sale(day(2025, 1, 2)), sale(day(2025, 3, 5, 14)), sale(day(2026, 3, 5, 18)), sale(day(2026, 3, 20)), sale(day(2026, 4, 5))];
  const days = yearly(orders, {}, day(2026, 6, 1), { level: "day", date: day(2026, 3, 1) });
  assert.deepEqual(days.map((y) => [y.year, y.slots.length, y.total.orders]), [[2025, 31, 1], [2026, 31, 2]]);
  assert.equal(days[0].slots[4].sales, 250);

  const hours = yearly(orders, {}, day(2026, 6, 1), { level: "hour", date: day(2026, 3, 5) });
  assert.deepEqual(hours.map((y) => [y.year, y.slots.length, y.total.orders]), [[2025, 24, 1], [2026, 24, 1]]);
  assert.equal(hours[1].slots[18].sales, 250);
});

test("the years chart draws no point for time still to come or before records began", () => {
  const orders = [sale(day(2025, 3, 5)), sale(day(2026, 3, 2))];
  const months = yearly(orders, {}, day(2026, 3, 10));
  assert.deepEqual(months.map((y) => [y.first, y.last, y.running]), [[2, 11, false], [0, 2, true]]);
  const days = yearly(orders, {}, day(2026, 3, 10), { level: "day", date: day(2026, 3, 1) });
  assert.deepEqual(days.map((y) => [y.first, y.last, y.running]), [[4, 30, false], [0, 9, true]]);
});
