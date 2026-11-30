/*
 * The signed-in user, as a store: the router's guard and any page read it with useSession().
 *
 * Who's signed in is the API's: load() asks it, as the app starts (main.ts awaits it before the router's first page), and only its actions — signIn(), register(), signOut(), load() — change who's
 * signed in: `_user` is private (a leading `_` hides it from useSession()), and the store hands out `user` as a computed value, which can't be set. What the API answers after a change of its own
 * (their profile saved, an invitation accepted, ownership handed over) replaces the user: receive(). Signing out announces "signedOut" on the app's event bus.
 *
 * A user belongs to one or more organisations and works in one at a time: `organisation` is it, with their `role` in it. The calls for an organisation's data are made for it, which workIn()
 * (src/api/scope.ts) is told whenever the user, or the one they work in, changes.
 *
 * An unconfirmed email restricts nothing: `showVerifyBanner` says when the layout shows the banner asking to confirm, hideBanner() hides it until the next sign-in, and verify() confirms the email
 * from the link.
 *
 * `_user` and `_bannerHidden` are kept in sessionStorage, so a page shows who's signed in before load() has its answer, which replaces it.
 */
import { computed, defineStore, ref, useEvents, watch } from "@mana-js/mana";

import * as auth from "@/api/auth";
import type { VerificationLink } from "@/api/auth";
import * as organisations from "@/api/organisations";
import { workIn } from "@/api/scope";
import type { NewOrganisation, OrganisationInput, OrganisationSettings, Registration, User } from "@/api/types";

export type { User };

export const useSession = defineStore("session", () => {
  const events = useEvents();
  const _user = ref<User | null>(null);
  const _bannerHidden = ref(false);

  const user = computed(() => _user.value);
  const signedIn = computed(() => _user.value != null);
  const showVerifyBanner = computed(() => _user.value != null && !_user.value.verified && !_bannerHidden.value);
  const organisation = computed(() => _user.value?.organisations.find(one => one.id == _user.value?.organisationId) ?? null);
  const role = computed(() => organisation.value?.role ?? null);
  // Whether they may manage the organisation: its owner and admins.
  const manages = computed(() => role.value == "owner" || role.value == "admin");

  // What's asked of the API for an organisation is asked for the one the user works in, whichever way they came to: signing in, or a session the browser kept.
  watch(() => _user.value?.organisationId ?? null, id => workIn(id), { immediate: true });

  // The API's user, and the organisation they work in, or no one.
  function become(next: User | null) {
    workIn(next?.organisationId ?? null);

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

  // With an invitation, the account joins its organisation instead of starting one.
  async function register(registration: Registration) {
    become(await auth.register(registration));
    _bannerHidden.value = false;
  }

  // Confirms an email from its link. Anyone can follow it; if someone's signed in, they're read again, so the banner goes for good.
  async function verify(link: VerificationLink) {
    await auth.verifyEmail(link);

    if(_user.value)
      become(await auth.me());
  }

  async function resendVerification() {
    if(_user.value)
      await auth.resendVerification();
  }

  // What the API answered about the user after a change of its own (members and invitations, their profile): the calls are made for the organisation they now work in.
  function receive(next: User) {
    if(_user.value)
      become(next);
  }

  // Works in another of the user's organisations.
  async function switchOrganisation(id: number) {
    receive(await organisations.switchOrganisation(id));
  }

  // Starts a new organisation, which the user owns and works in from now on.
  async function createOrganisation(input: NewOrganisation) {
    receive(await organisations.createOrganisation(input));
  }

  // The settings of the organisation you're in.
  async function organisationSettings(): Promise<OrganisationSettings> {
    return organisations.organisationSettings(organisationId());
  }

  // Saves them, and reads the user again: the switcher shows the new name.
  async function saveOrganisation(input: OrganisationInput) {
    await organisations.updateOrganisation(organisationId(), input);

    const next = await auth.me();

    if(next)
      receive(next);
  }

  function organisationId() {
    const id = organisation.value?.id;

    if(id === undefined)
      throw new Error("You're not working in an organisation.");

    return id;
  }

  function hideBanner() {
    _bannerHidden.value = true;
  }

  // Signs out here at once and announces it, then ends the session with the API — signed out whatever it answers, as the session may have ended already.
  async function signOut() {
    const user = _user.value;

    if(!user)
      return;

    become(null);
    events.emit("signedOut", user);
    await auth.signOut().catch(() => {});
  }

  return {
    _user,
    _bannerHidden,
    user,
    signedIn,
    showVerifyBanner,
    organisation,
    role,
    manages,
    load,
    signIn,
    register,
    receive,
    switchOrganisation,
    createOrganisation,
    organisationSettings,
    saveOrganisation,
    verify,
    resendVerification,
    hideBanner,
    signOut,
  };
}, {
  persist: { storage: "session", pick: ["_user", "_bannerHidden"] },
});
