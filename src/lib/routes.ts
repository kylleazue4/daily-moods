/* Two separate portals, like Craft Source: /customer and /admin. Neither links to the other.
   Inside the customer portal, pages are written without the prefix ("/menu"). */
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

export const url = (page: string) => (under(page, "/admin") ? page : page === "/" ? "/customer" : `/customer${page}`);

export function route(path: string): { portal: "customer" | "admin"; page: string } | { redirect: string } {
  if (under(path, "/admin")) return { portal: "admin", page: path };
  if (under(path, "/customer")) return { portal: "customer", page: path.slice("/customer".length) || "/" };
  return { redirect: path };
}
