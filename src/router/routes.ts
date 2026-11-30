/*
 * The pages, with Laravel-style routes. Each has a name, which links and redirects use instead of its path (`router.url("dashboard")`, `{ name: "dashboard" }`), and may list middleware, registered in
 * ./index.ts. Each page is loaded when it's first visited, so the first download stays small: `component: () => import("@/views/Page.mana")`. The last route is the page for an address with no page.
 */
import HomeView from "@/views/Home.mana";

export default [
  { path: "/", name: "dashboard", component: HomeView },
  // @mana:routes
  { path: "/{path}", name: "not-found", where: { path: ".*" }, component: () => import("@/views/NotFound.mana") },
];
