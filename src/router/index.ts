/*
 * The router: the routes are in ./routes.ts, and the middleware they list is registered below (`router.middleware("auth", to => …)`), each one given the route going to and answering where to go
 * instead, or nothing to let it through.
 */
import { createRouter } from "@mana-js/mana";

import routes from "@/router/routes";
// @mana:imports

const router = createRouter({ routes });

// @mana:middleware

export default router;
