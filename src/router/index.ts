/*
 * Ledger's router (C5): the routes are in ./routes.ts, and the middleware
 * they list is below, reading the app-wide session (A8).
 */
import { createRouter } from "@ighx/mana";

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

// Signed-out pages: a signed-in user has no use for them.
router.middleware("guest", () => {
  const sessionStore = useSession();

  if(sessionStore.signedIn)
    return { name: "dashboard" };
});

export default router;
