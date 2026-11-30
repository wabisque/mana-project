/*
 * The pages, with Laravel-style routes. Each has a name, which links and redirects use instead of its path (`router.url("login")`, `{ name: "dashboard" }`), following Laravel's own names for the auth pages.
 * Who may see a page is its middleware, registered in ./index.ts:
 *   auth    only a signed-in user (anyone else goes to the sign-in page, with the way back in ?redirect)
 *   guest   only someone signed out (a signed-in user goes to the home page)
 * Pages with neither (confirming an email) are open to anyone. The signed-in pages are children of AppLayout: it stays while they change, shows them through its nested <RouterView>, and its
 * middleware runs for them all. Each page is loaded when it's first visited, so the first download stays small; AppLayout, which frames every signed-in page, comes with the app. The last route is
 * the page for an address with no page.
 */
import AppLayoutComponent from "@/components/AppLayout.mana";
import SignInView from "@/views/SignIn.mana";

export default [
  {
    path: "/",
    component: AppLayoutComponent,
    middleware: ["auth"],
    children: [
      { path: "", name: "dashboard", component: () => import("@/views/Home.mana") },
      { path: "profile", name: "profile", component: () => import("@/views/Profile.mana") },
      // @mana:routes-auth
    ],
  },
  { path: "/login", name: "login", component: SignInView, middleware: "guest" },
  { path: "/register", name: "register", component: () => import("@/views/Register.mana"), middleware: "guest" },
  { path: "/forgot-password", name: "password.request", component: () => import("@/views/ForgotPassword.mana"), middleware: "guest" },
  { path: "/reset-password", name: "password.reset", component: () => import("@/views/ResetPassword.mana"), middleware: "guest" },
  { path: "/verify-email", name: "verification.verify", component: () => import("@/views/VerifyEmail.mana") },
  // @mana:routes
  { path: "/{path}", name: "not-found", where: { path: ".*" }, component: () => import("@/views/NotFound.mana") },
];
