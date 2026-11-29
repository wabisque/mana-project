/*
 * Ledger's app-wide events, sent by name on the app's event bus (installed in
 * main.ts; useEvents() in setup or a store) and typed here (C20):
 *   signedOut   the session ended (main.ts sends the user to /login)
 */
import type { User } from "@/api/types";

declare module "@mana-js/mana" {
  interface ManaEvents {
    signedOut: [user: User];
  }
}
