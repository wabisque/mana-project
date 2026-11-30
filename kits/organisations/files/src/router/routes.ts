/*
 * The pages, with Laravel-style routes. Each has a name, which links and redirects use instead of its path (`router.url("login")`, `{ name: "dashboard" }`), following Laravel's own names for the auth
 * pages. Who may see a page is its middleware, registered in ./index.ts:
 *   auth    only a signed-in user (anyone else goes to the sign-in page, with the way back in ?redirect)
 *   organisation
 *           only someone who works in an organisation: anyone in none goes to the page for it, /no-organisation
 *   without-organisation
 *           only someone in none (that page): anyone else goes to the home page
 *   guest   only someone signed out (a signed-in user goes to the home page)
 *   role    only the roles it lists: `role:owner,admin`; anyone else is told they don't have access
 * Pages with none of them (confirming an email, an invitation's link) are open to anyone. The signed-in pages are children of AppLayout: it stays while they change, shows them through its nested
 * <RouterView>, and its middleware runs for them all. Each page is loaded when it's first visited, so the first download stays small. The last route is the page for an address with no page.
 */
import AppLayoutComponent from "@/components/AppLayout.mana";
import SignInView from "@/views/SignIn.mana";

export default [
  {
    path: "/",
    component: AppLayoutComponent,
    middleware: ["auth", "organisation"],
    children: [
      { path: "", name: "dashboard", component: () => import("@/views/Home.mana") },
      { path: "profile", name: "profile", component: () => import("@/views/Profile.mana") },
      { path: "notifications", name: "notifications", component: () => import("@/views/Notifications.mana") },
      { path: "organisations/new", name: "organisations.create", component: () => import("@/views/OrganisationForm.mana") },
      { path: "members", name: "members", component: () => import("@/views/Members.mana"), middleware: "role:owner,admin" },
      { path: "members/invite", name: "members.invite", component: () => import("@/views/InviteMember.mana"), middleware: "role:owner,admin" },
      { path: "settings", name: "settings", component: () => import("@/views/OrganisationSettings.mana"), middleware: "role:owner,admin" },
      { path: "forbidden", name: "forbidden", component: () => import("@/views/Forbidden.mana") },
      // @mana:routes-auth
    ],
  },
  { path: "/no-organisation", name: "organisations.none", component: () => import("@/views/NoOrganisation.mana"), middleware: ["auth", "without-organisation"] },
  { path: "/login", name: "login", component: SignInView, middleware: "guest" },
  { path: "/register", name: "register", component: () => import("@/views/Register.mana"), middleware: "guest" },
  { path: "/forgot-password", name: "password.request", component: () => import("@/views/ForgotPassword.mana"), middleware: "guest" },
  { path: "/reset-password", name: "password.reset", component: () => import("@/views/ResetPassword.mana"), middleware: "guest" },
  { path: "/verify-email", name: "verification.verify", component: () => import("@/views/VerifyEmail.mana") },
  { path: "/invite", name: "invite", component: () => import("@/views/Invite.mana") },
  // @mana:routes
  { path: "/{path}", name: "not-found", where: { path: ".*" }, component: () => import("@/views/NotFound.mana") },
];
