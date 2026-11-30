/*
 * The signed-in user, as a store: the router's guard and any page read it with useSession().
 *
 * Who's signed in is the API's: load() asks it, as the app starts (main.ts awaits it before the router's first page), and only its actions — signIn(), register(), signOut(), load() — change who's
 * signed in: `_user` is private (a leading `_` hides it from useSession()), and the store hands out `user` as a computed value, which can't be set. While someone's signed in, what the API answers
 * after a change (their profile saved) replaces the user: receive(). Signing out announces "signedOut" on the app's event bus.
 *
 * An unconfirmed email restricts nothing: `showVerifyBanner` says when the layout shows the banner asking to confirm, hideBanner() hides it until the next sign-in, and verify() confirms the email
 * from the link.
 *
 * `_user` and `_bannerHidden` are kept in sessionStorage, so a page shows who's signed in before load() has its answer, which replaces it.
 */
import { computed, defineStore, ref, useEvents } from "@mana-js/mana";

import * as auth from "@/api/auth";
import type { VerificationLink } from "@/api/auth";
import type { Registration, User } from "@/api/types";
// @mana:imports

export type { User };

export const useSession = defineStore("session", () => {
  const events = useEvents();
  const _user = ref<User | null>(null);
  const _bannerHidden = ref(false);

  const user = computed(() => _user.value);
  const signedIn = computed(() => _user.value != null);
  const showVerifyBanner = computed(() => _user.value != null && !_user.value.verified && !_bannerHidden.value);
  // @mana:computed

  // Asks the API who's signed in: as the app starts.
  async function load() {
    _user.value = await auth.me();
  }

  async function signIn(email: string, password: string) {
    _user.value = await auth.signIn(email, password);
    _bannerHidden.value = false;
  }

  async function register(registration: Registration) {
    _user.value = await auth.register(registration);
    _bannerHidden.value = false;
  }

  // Confirms an email from its link. Anyone can follow it; if someone's signed in, they're read again, so the banner goes for good.
  async function verify(link: VerificationLink) {
    await auth.verifyEmail(link);

    if(_user.value)
      _user.value = await auth.me();
  }

  async function resendVerification() {
    if(_user.value)
      await auth.resendVerification();
  }

  // What the API answered after a change, while someone's signed in: their profile saved.
  function receive(next: User) {
    _user.value = next;
  }

  function hideBanner() {
    _bannerHidden.value = true;
  }

  // Signs out here at once and announces it, then ends the session with the API — signed out whatever it answers, as the session may have ended already.
  async function signOut() {
    const user = _user.value;

    if(!user)
      return;

    _user.value = null;
    events.emit("signedOut", user);
    await auth.signOut().catch(() => {});
  }

  return {
    _user,
    _bannerHidden,
    user,
    signedIn,
    showVerifyBanner,
    // @mana:store
    load,
    signIn,
    register,
    receive,
    verify,
    resendVerification,
    hideBanner,
    signOut,
  };
}, {
  persist: { storage: "session", pick: ["_user", "_bannerHidden"] },
});
