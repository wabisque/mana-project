/*
 * Ledger's pages, by path (C5). Each page says who may see it in its meta:
 *   signedIn    only a signed-in user (anyone else goes to /login, with the
 *               way back in ?redirect)
 *   signedOut   only someone signed out (a signed-in user goes to /)
 * Pages with neither (the legal ones, confirming an email) are open to anyone. The guard in
 * ./index.ts enforces both.
 */
import ForgotPassword from "@/views/ForgotPassword";
import Home from "@/views/Home";
import Legal from "@/views/Legal";
import Register from "@/views/Register";
import ResetPassword from "@/views/ResetPassword";
import SignIn from "@/views/SignIn";
import VerifyEmail from "@/views/VerifyEmail";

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
  {
    path: "/forgot-password",
    component: ForgotPassword,
    meta: { signedOut: true },
  },
  {
    path: "/reset-password",
    component: ResetPassword,
    meta: { signedOut: true },
  },
  {
    path: "/verify-email",
    component: VerifyEmail,
  },
  {
    path: "/terms",
    component: Legal,
    meta: { title: "Terms of Service" },
  },
  {
    path: "/privacy",
    component: Legal,
    meta: { title: "Privacy Policy" },
  },
];
