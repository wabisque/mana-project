/*
 * The signed-in user (A8, C6), as a store: the router's guard and any page
 * read it with useSession().
 *
 * Only its actions, signIn() and signOut(), change who's signed in (A8): it
 * hands out `user` as a computed value, which can't be set from outside.
 *
 * It lives in memory for now, so a reload signs out. Keeping the session
 * across reloads waits for Ledger's API (a token or a cookie).
 */
import { computed, defineStore, ref } from "@ighx/mana";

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
  const _user = ref<User | null>(null);

  const user = computed(() => _user.value);
  const signedIn = computed(() => _user.value != null);

  async function signIn(email: string, password: string) {
    _user.value = await requestSignIn(email, password);
  }

  function signOut() {
    _user.value = null;
  }

  return {
    user,
    signedIn,
    signIn,
    signOut,
  };
});
