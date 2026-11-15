/*
 * Ledger's app-wide events, for the app's event bus (installed in main.ts;
 * useEvents() in setup or a store).
 *   SIGNED_OUT   the session ended (main.ts sends the user to /login)
 */
import { eventKey } from "@mana-js/mana";

import type { User } from "@/api/stub";

export const SIGNED_OUT = eventKey<[user: User]>("signedOut");
