/*
 * Ledger's router (C5): the routes are in ./routes.ts, and the guard below
 * keeps each page to who may see it, reading the app-wide session (A8).
 */
import { createRouter } from "@ighx/mana";

import routes from "@/router/routes";
import { useSession } from "@/stores/session";

const router = createRouter({ routes });

router.beforeEach(to => {
  const sessionStore = useSession();

  if(to.meta.signedIn && !sessionStore.signedIn)
    return to.fullPath == "/" ? "/login" : { path: "/login", query: { redirect: to.fullPath } };

  if(to.meta.signedOut && sessionStore.signedIn)
    return "/";
});

export default router;
