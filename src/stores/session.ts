/*
 * The signed-in user (A8, C6), as a store: the router's guard and any page
 * read it with useSession().
 *
 * Only its actions, signIn(), register() and signOut(), change who's signed
 * in (A8): `_user` is private (a leading `_` hides it from useSession()), and
 * the store hands out `user` as a computed value, which can't be set.
 *
 * Registering creates the user's organization, which they own (A1), and
 * signs them in. Signing out announces SIGNED_OUT on the app's event bus.
 *
 * An unconfirmed email restricts nothing (A2): `showVerifyBanner` says when
 * the signed-in layout shows the banner asking to confirm. hideBanner() hides
 * it until the next sign-in; verify() confirms the email (from the link).
 *
 * `_user` and `_bannerHidden` are kept in sessionStorage, so a reload in the
 * same tab stays signed in (and keeps the banner as it was). A real session (a token or a cookie) waits for Ledger's API.
 */
import {
  computed,
  defineStore,
  ref,
  useEvents,
} from "@ighx/mana";

import * as api from "@/api";
import type { Registration, User } from "@/api";
import { SIGNED_OUT } from "@/events";

export type { User };

export const useSession = defineStore("session", () => {
  const events = useEvents();
  const _user = ref<User | null>(null);
  const _bannerHidden = ref(false);

  const user = computed(() => _user.value);
  const signedIn = computed(() => _user.value != null);
  const showVerifyBanner = computed(() => _user.value != null && !_user.value.verified && !_bannerHidden.value);

  async function signIn(email: string, password: string) {
    _user.value = await api.signIn(email, password);
    _bannerHidden.value = false;
  }

  async function register(registration: Registration) {
    _user.value = await api.register(registration);
    _bannerHidden.value = false;
  }

  // Confirms an email from the link in it. Anyone can follow the link; if the
  // signed-in user is the one confirming, the banner goes for good.
  async function verify(token: string) {
    await api.verifyEmail(token);

    if(_user.value)
      _user.value = { ..._user.value, verified: true };
  }

  async function resendVerification() {
    if(_user.value)
      await api.resendVerification(_user.value.email);
  }

  function hideBanner() {
    _bannerHidden.value = true;
  }

  function signOut() {
    const user = _user.value;

    if(!user)
      return;

    _user.value = null;
    events.emit(SIGNED_OUT, user);
  }

  return {
    _user,
    _bannerHidden,
    user,
    signedIn,
    showVerifyBanner,
    signIn,
    register,
    verify,
    resendVerification,
    hideBanner,
    signOut,
  };
}, {
  persist: { storage: "session", pick: ["_user", "_bannerHidden"] },
});
