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
 * `_user` is kept in sessionStorage, so a reload in the same tab stays
 * signed in. A real session (a token or a cookie) waits for Ledger's API.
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

  const user = computed(() => _user.value);
  const signedIn = computed(() => _user.value != null);

  async function signIn(email: string, password: string) {
    _user.value = await api.signIn(email, password);
  }

  async function register(registration: Registration) {
    _user.value = await api.register(registration);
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
    user,
    signedIn,
    signIn,
    register,
    signOut,
  };
}, {
  persist: { storage: "session", pick: ["_user"] },
});
