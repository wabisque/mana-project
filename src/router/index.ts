/*
 * Ledger's router (C5): the routes are in ./routes.ts, and the middleware
 * they list is below, reading the app-wide session (A8).
 */
import { createRouter } from "@mana-js/mana";

import routes from "@/router/routes";
import { useSession } from "@/stores/session";

const router = createRouter({ routes });

// Signed-in pages: anyone else signs in first, then comes back (a plain
// visit to the dashboard needs no way back: signing in lands there anyway).
router.middleware("auth", to => {
  const sessionStore = useSession();

  if(!sessionStore.signedIn)
    return to.fullPath == router.url("dashboard") ? { name: "login" } : { name: "login", query: { redirect: to.fullPath } };
});

// Pages inside an organization: someone in none (S12; removed from their only one) is taken to the page that says
// so and offers a way in, and comes back once they're in one.
router.middleware("organization", () => {
  const sessionStore = useSession();

  if(sessionStore.signedIn && !sessionStore.organization)
    return { name: "organizations.none" };
});

// The page for someone in no organization: anyone who is in one has no use for it.
router.middleware("without-organization", () => {
  const sessionStore = useSession();

  if(sessionStore.organization)
    return { name: "dashboard" };
});

// Signed-out pages: a signed-in user has no use for them.
router.middleware("guest", () => {
  const sessionStore = useSession();

  if(sessionStore.signedIn)
    return { name: "dashboard" };
});

// Pages for some roles in the organization only (S11): `role:owner,admin`.
// Anyone else is told they don't have access (the API refuses them too).
router.middleware("role", (_to, _from, ...roles) => {
  const sessionStore = useSession();

  if(!sessionStore.role || !roles.includes(sessionStore.role))
    return { name: "forbidden" };
});

// A page that's only a way into another, as Laravel's Route::redirect():
// `redirect:settings.profile`.
router.middleware("redirect", (_to, _from, ...parameters) => {
  const [name] = parameters;

  return name ? { name } : undefined;
});

export default router;
