/*
 * Ledger's pages, by path (C5). Each page says who may see it in its meta:
 *   signedIn    only a signed-in user (anyone else goes to /login, with the
 *               way back in ?redirect)
 *   signedOut   only someone signed out (a signed-in user goes to /)
 * The guard in ./index.ts enforces both.
 */
import Home from "@/views/Home";
import Register from "@/views/Register";
import SignIn from "@/views/SignIn";

export default [
  {
    path: "/",
    component: Home,
    meta: { signedIn: true },
  },
  {
    path: "/login",
    component: SignIn,
    meta: { signedOut: true },
  },
  {
    path: "/register",
    component: Register,
    meta: { signedOut: true },
  },
];
