/*
 * The signed-in user (A8, C6), as a store: the router's guard and any page
 * read it with useSession().
 *
 * Only its actions, signIn() and signOut(), change who's signed in (A8):
 * `_user` is private (a leading `_` hides it from useSession()), and the
 * store hands out `user` as a computed value, which can't be set.
 *
 * Signing out announces SIGNED_OUT on the app's event bus.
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

import { SIGNED_OUT } from "@/events";

export interface User {
  email: string;
}

// Stands in for Ledger's API until it exists: after a short wait, only the password "password" works.
function requestSignIn(email: string, password: string) {
  return new Promise<User>((resolve, reject) => {
    setTimeout(() => password == "password" ? resolve({ email }) : reject(new Error("Wrong credentials.")), 600);
  });
}

export const useSession = defineStore("session", () => {
  const events = useEvents();
  const _user = ref<User | null>(null);

  const user = computed(() => _user.value);
  const signedIn = computed(() => _user.value != null);

  async function signIn(email: string, password: string) {
    _user.value = await requestSignIn(email, password);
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
    signOut,
  };
}, {
  persist: { storage: "session", pick: ["_user"] },
});
