/*
 * The signed-in user (A8, C6), as a store: the router's guard and any page
 * read it with useSession().
 *
 * Only its actions, signIn(), register() and signOut(), change who's signed
 * in (A8): `_user` is private (a leading `_` hides it from useSession()), and
 * the store hands out `user` as a computed value, which can't be set.
 * While someone's signed in, what the API answers after a change replaces
 * the user (S15, amending A8): update(), which switchOrganization() and
 * createOrganization() use too.
 *
 * Registering creates the user's organization, which they own (A1), and
 * signs them in. Signing out announces SIGNED_OUT on the app's event bus.
 *
 * A user belongs to one or more organizations (S6) and works in one at a
 * time (S12): `organization` is it, with their `role` in it (S5).
 * `canRecord` says whether that role records and changes the books: every
 * role but viewer (S11); pages hide what it can't do.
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
} from "@mana-js/mana";

import * as api from "@/api/stub";
import type { NewOrganization, Registration, User } from "@/api/stub";
import { SIGNED_OUT } from "@/shared/events";

export type { User };

export const useSession = defineStore("session", () => {
  const events = useEvents();
  const _user = ref<User | null>(null);
  const _bannerHidden = ref(false);

  const user = computed(() => _user.value);
  const signedIn = computed(() => _user.value != null);
  const showVerifyBanner = computed(() => _user.value != null && !_user.value.verified && !_bannerHidden.value);
  const organization = computed(() => _user.value?.organizations.find(one => one.id == _user.value?.organizationId) ?? null);
  const role = computed(() => organization.value?.role ?? null);
  const canRecord = computed(() => role.value != null && role.value != "viewer");

  async function signIn(email: string, password: string) {
    _user.value = await api.signIn(email, password);
    _bannerHidden.value = false;
  }

  async function register(registration: Registration) {
    _user.value = await api.register(registration);
    _bannerHidden.value = false;
  }

  // Confirms an email from the link in it: the account's own, or a new one
  // waiting (S3). Anyone can follow the link; if someone's signed in, they're
  // read again, so the banner goes for good and a new email shows.
  async function verify(token: string) {
    await api.verifyEmail(token);

    if(_user.value)
      _user.value = await api.me();
  }

  async function resendVerification() {
    if(_user.value)
      await api.resendVerification(_user.value.email);
  }

  // What the API answered after a change, while someone's signed in (S15): their profile or an
  // organization saved, another organization to work in.
  function update(next: User) {
    if(_user.value)
      _user.value = next;
  }

  // Works in another of the user's organizations (S12).
  async function switchOrganization(id: number) {
    update(await api.switchOrganization(id));
  }

  // Starts a new organization (S12), which the user owns and works in from now on.
  async function createOrganization(input: NewOrganization) {
    update(await api.createOrganization(input));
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
    organization,
    role,
    canRecord,
    signIn,
    register,
    update,
    switchOrganization,
    createOrganization,
    verify,
    resendVerification,
    hideBanner,
    signOut,
  };
}, {
  persist: { storage: "session", pick: ["_user", "_bannerHidden"] },
});
