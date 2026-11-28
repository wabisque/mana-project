/*
 * The signed-in user (A8, C6), as a store: the router's guard and any page
 * read it with useSession().
 *
 * Who's signed in is Ledger's API's (Hex's H16–H23): load() asks it, as the
 * app starts (main.ts awaits it before the router's first page), and only its
 * actions — signIn(), register(), signOut(), load() — change who's signed in
 * (A8): `_user` is private (a leading `_` hides it from useSession()), and the
 * store hands out `user` as a computed value, which can't be set. While
 * someone's signed in, what the API answers after a change replaces the user
 * (S15, amending A8): update(), which switchOrganization() and
 * createOrganization() use too.
 *
 * The books and settings are still the stub's: each user the API gives is
 * adopted by it (stub.adopt()), so its world is theirs. Switching and
 * creating organizations (S12) stay on the stub until they leave it too.
 * Members and invitations are the API's (src/api/members.ts): what it
 * answers about the user — an invitation accepted, ownership handed over, an
 * organization left — is taken up by receive(), and a register() with an
 * invitation (S9) joins its organization alone.
 *
 * Registering creates the user's organization, which they own (A1), and
 * signs them in. Signing out announces "signedOut" on the app's event bus.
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
 * `_user` and `_bannerHidden` are kept in sessionStorage, so a page shows
 * who's signed in before load() has its answer, which replaces it.
 */
import {
  computed,
  defineStore,
  ref,
  useEvents,
} from "@mana-js/mana";

import * as auth from "@/api/auth";
import type { VerificationLink } from "@/api/auth";
import * as api from "@/api/stub";
import type { NewOrganization, Registration, User } from "@/api/stub";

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

  // The API's user, adopted by the stub, or no one.
  function become(next: User | null) {
    if(next)
      api.adopt(next);

    _user.value = next;
  }

  // Asks the API who's signed in: as the app starts.
  async function load() {
    become(await auth.me());
  }

  async function signIn(email: string, password: string) {
    become(await auth.signIn(email, password));
    _bannerHidden.value = false;
  }

  // With an invitation (S9), the account joins its organization instead of starting one.
  async function register(registration: Registration) {
    become(await auth.register(registration));
    _bannerHidden.value = false;
  }

  // Confirms an email from its link (A2, S3). Anyone can follow it; if someone's signed in, they're read again,
  // so the banner goes for good.
  async function verify(link: VerificationLink) {
    await auth.verifyEmail(link);

    if(_user.value)
      become(await auth.me());
  }

  async function resendVerification() {
    if(_user.value)
      await auth.resendVerification();
  }

  // What the API answered after a change, while someone's signed in (S15): their profile or an
  // organization saved, another organization to work in.
  function update(next: User) {
    if(_user.value)
      _user.value = next;
  }

  // What the API answered about the user after a change of its own (members and invitations, S9, S10):
  // adopted by the stub, so its books are theirs too.
  function receive(next: User) {
    if(_user.value)
      become(next);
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

  // Signs out here at once and announces it, then ends the session with the API — signed out whatever it
  // answers, as the session may have ended already.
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
    organization,
    role,
    canRecord,
    load,
    signIn,
    register,
    update,
    receive,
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
