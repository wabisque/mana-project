/*
 * Ledger's pages (C5), with Laravel-style routes. Each has a name, which
 * links and redirects use instead of its path (router.url("login"),
 * { name: "dashboard" }), following Laravel's own names for the auth pages.
 * Who may see a page is its middleware, registered in ./index.ts:
 *   auth    only a signed-in user (anyone else goes to the sign-in page,
 *           with the way back in ?redirect)
 *   guest   only someone signed out (a signed-in user goes to the dashboard)
 * Pages with neither (the legal ones, confirming an email) are open to anyone.
 * The signed-in pages are children of AppLayout (C11): it stays while they
 * change, shows them through its nested <RouterView> beside the sidebar, and
 * its middleware runs for them all. The pages not built yet (Reports,
 * Settings) are placeholders (Section).
 * Each page is loaded when it's first visited (C13), so the first download
 * stays small; AppLayout, which frames every signed-in page, comes with the
 * app.
 */
import AppLayoutComponent from "@/components/AppLayout";
import SignInView from "@/views/SignIn";

export default [
  {
    path: "/",
    component: AppLayoutComponent,
    middleware: "auth",
    children: [
      {
        path: "",
        name: "dashboard",
        component: () => import("@/views/Dashboard"),
      },
      {
        path: "accounts",
        name: "accounts.index",
        component: () => import("@/views/Accounts"),
      },
      {
        path: "accounts/new",
        name: "accounts.create",
        component: () => import("@/views/AccountForm"),
      },
      {
        path: "accounts/{id}/edit",
        name: "accounts.edit",
        where: { id: "\\d+" },
        component: () => import("@/views/AccountForm"),
      },
      {
        path: "accounts/{id}",
        name: "accounts.show",
        where: { id: "\\d+" },
        component: () => import("@/views/Account"),
      },
      {
        path: "transactions",
        name: "transactions.index",
        component: () => import("@/views/Transactions"),
      },
      {
        path: "transactions/new",
        name: "transactions.create",
        component: () => import("@/views/EntryForm"),
      },
      {
        path: "transactions/opening",
        name: "transactions.opening",
        component: () => import("@/views/OpeningBalances"),
      },
      {
        path: "transactions/{id}/edit",
        name: "transactions.edit",
        where: { id: "\\d+" },
        component: () => import("@/views/EntryForm"),
      },
      {
        path: "transactions/{id}",
        name: "transactions.show",
        where: { id: "\\d+" },
        component: () => import("@/views/Entry"),
      },
      {
        path: "reports",
        name: "reports.index",
        component: () => import("@/views/Section"),
        meta: { title: "Reports" },
      },
      {
        path: "settings",
        name: "settings",
        component: () => import("@/views/Section"),
        meta: { title: "Settings" },
      },
    ],
  },
  {
    path: "/login",
    name: "login",
    component: SignInView,
    middleware: "guest",
  },
  {
    path: "/register",
    name: "register",
    component: () => import("@/views/Register"),
    middleware: "guest",
  },
  {
    path: "/forgot-password",
    name: "password.request",
    component: () => import("@/views/ForgotPassword"),
    middleware: "guest",
  },
  {
    path: "/reset-password",
    name: "password.reset",
    component: () => import("@/views/ResetPassword"),
    middleware: "guest",
  },
  {
    path: "/verify-email",
    name: "verification.verify",
    component: () => import("@/views/VerifyEmail"),
  },
  {
    path: "/terms",
    name: "terms",
    component: () => import("@/views/Legal"),
    meta: { title: "Terms of Service" },
  },
  {
    path: "/privacy",
    name: "privacy",
    component: () => import("@/views/Legal"),
    meta: { title: "Privacy Policy" },
  },
];
