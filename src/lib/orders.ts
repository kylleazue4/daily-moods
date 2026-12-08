/* Which orders each person sees. The database enforces the same limits. */
import type { Order } from "./types.ts";

/** Waiting for or being cooked by the kitchen, oldest first. */
export const kitchenQueue = (orders: Order[]) =>
  orders.filter((o) => o.status === "placed" || o.status === "preparing").sort((a, b) => a.createdAt.localeCompare(b.createdAt));

/** Pay-at-pickup orders that are ready but not yet paid for. */
export const toCollect = (orders: Order[]) => orders.filter((o) => o.channel === "online" && o.status === "ready" && o.payment === "unpaid");

/** Transactions a front staff account handled. */
export const mySales = (orders: Order[], userId: string) => orders.filter((o) => o.cashierId === userId);

/** Orders a back staff account finished. */
export const myPrepared = (orders: Order[], userId: string) => orders.filter((o) => o.preparedBy === userId);

/** Still worth showing on the customer's home page. "Ready" is the last stage, so it drops off after that day. */
export const isActive = (order: Order, now = new Date()) =>
  order.status === "placed" || order.status === "preparing" ||
  (order.status === "ready" && new Date(order.createdAt).toDateString() === now.toDateString());
