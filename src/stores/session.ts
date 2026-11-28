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
 * The books are still the stub's: each user the API gives is adopted by it
 * (stub.adopt()), so its world is theirs, and an organization's settings are
 * handed to it as they're read and saved (stub.applySettings()), for the
 * dashboards, reports and invoices that read them, until the books leave it.
 * Profile (src/api/profile.ts), organizations and their settings
 * (src/api/organisations.ts), members and invitations (src/api/members.ts) are
 * the API's: what it answers about the user — an invitation accepted, ownership handed over, an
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

import ApiError from "@/api/ApiError";
import * as auth from "@/api/auth";
import type { VerificationLink } from "@/api/auth";
import * as organisations from "@/api/organisations";
import * as api from "@/api/stub";
import type { NewOrganization, OrganizationInput, OrganizationSettings, Registration, User } from "@/api/stub";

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

  // What the API answered about the user after a change of its own (members and invitations, S9, S10; Profile, S13):
  // adopted by the stub, so its books are theirs too.
  function receive(next: User) {
    if(_user.value)
      become(next);
  }

  // Works in another of the user's organizations (S12).
  async function switchOrganization(id: number) {
    receive(await organisations.switchOrganization(id));
  }

  // Starts a new organization (S12), which the user owns and works in from now on.
  async function createOrganization(input: NewOrganization) {
    receive(await organisations.createOrganization(input));
  }

  // The settings of the organization you're in (S14), handed to the stub as they're read, for its dashboards,
  // reports and invoices, which still read their own copy until the books are the API's.
  async function organizationSettings(): Promise<OrganizationSettings> {
    const id = organizationId();
    const settings = await organisations.organizationSettings(id);

    api.applySettings(id, settings);

    return settings;
  }

  // Saves them (S14), the stub given what the API kept, and the user read again: the switcher shows the new name.
  async function saveOrganization(input: OrganizationInput) {
    const id = organizationId();

    api.applySettings(id, await organisations.updateOrganization(id, input));

    const next = await auth.me();

    if(next)
      receive(next);
  }

  function organizationId() {
    const id = organization.value?.id;

    if(id === undefined)
      throw new ApiError("You're not working in an organization.");

    return id;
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
    organizationSettings,
    saveOrganization,
    verify,
    resendVerification,
    hideBanner,
    signOut,
  };
}, {
  persist: { storage: "session", pick: ["_user", "_bannerHidden"] },
});
