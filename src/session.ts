/*
 * The signed-in user, held at app level (A8, C6): main.ts creates one
 * session and provides it to the whole app, so any page reads it with
 * useSession(), and the router's guard reads it too.
 *
 * Only signIn() and signOut() change who's signed in; everything else reads
 * `user`, which is read-only (a computed value over the session's own ref).
 *
 * It lives in memory for now, so a reload signs out. Keeping the session
 * across reloads waits for Ledger's API (a token or a cookie).
 */
import type { Computed } from "@ighx/mana";
import {
  computed,
  inject,
  injectionKey,
  ref,
} from "@ighx/mana";

export interface User {
  email: string;
}

export interface Session {
  readonly user: Computed<User | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): void;
}

export const SESSION = injectionKey<Session>("session");

// Stands in for Ledger's API until it exists: after a short wait, only the password "password" works.
function requestSignIn(email: string, password: string) {
  return new Promise<User>((resolve, reject) => {
    setTimeout(() => password == "password" ? resolve({ email }) : reject(new Error("Wrong credentials.")), 600);
  });
}

export function createSession(): Session {
  const user = ref<User | null>(null);

  return {
    user: computed(() => user.value),
    async signIn(email, password) {
      user.value = await requestSignIn(email, password);
    },
    signOut() {
      user.value = null;
    },
  };
}

// The app's session, in setup() or a navigation guard.
export function useSession() {
  const session = inject(SESSION, null);

  if(!session)
    throw new Error("No session: main.ts provides one with app.provide(SESSION, createSession()).");

  return session;
}
