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
 * its middleware runs for them all. The sidebar's sections other than the
 * dashboard are placeholders (Section) until they're built.
 */
import AppLayout from "@/components/AppLayout";
import Dashboard from "@/views/Dashboard";
import ForgotPassword from "@/views/ForgotPassword";
import Legal from "@/views/Legal";
import Register from "@/views/Register";
import ResetPassword from "@/views/ResetPassword";
import Section from "@/views/Section";
import SignIn from "@/views/SignIn";
import VerifyEmail from "@/views/VerifyEmail";

export default [
  {
    path: "/",
    component: AppLayout,
    middleware: "auth",
    children: [
      {
        path: "",
        name: "dashboard",
        component: Dashboard,
      },
      {
        path: "accounts",
        name: "accounts.index",
        component: Section,
        meta: { title: "Accounts" },
      },
      {
        path: "transactions",
        name: "transactions.index",
        component: Section,
        meta: { title: "Transactions" },
      },
      {
        path: "transactions/new",
        name: "transactions.create",
        component: Section,
        meta: { title: "New journal entry" },
      },
      {
        path: "transactions/{id}",
        name: "transactions.show",
        where: { id: "\\d+" },
        component: Section,
        meta: { title: "Journal entry" },
      },
      {
        path: "reports",
        name: "reports.index",
        component: Section,
        meta: { title: "Reports" },
      },
      {
        path: "settings",
        name: "settings",
        component: Section,
        meta: { title: "Settings" },
      },
    ],
  },
  {
    path: "/login",
    name: "login",
    component: SignIn,
    middleware: "guest",
  },
  {
    path: "/register",
    name: "register",
    component: Register,
    middleware: "guest",
  },
  {
    path: "/forgot-password",
    name: "password.request",
    component: ForgotPassword,
    middleware: "guest",
  },
  {
    path: "/reset-password",
    name: "password.reset",
    component: ResetPassword,
    middleware: "guest",
  },
  {
    path: "/verify-email",
    name: "verification.verify",
    component: VerifyEmail,
  },
  {
    path: "/terms",
    name: "terms",
    component: Legal,
    meta: { title: "Terms of Service" },
  },
  {
    path: "/privacy",
    name: "privacy",
    component: Legal,
    meta: { title: "Privacy Policy" },
  },
];
