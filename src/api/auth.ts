/*
 * Signing in, and its kin (A), from Ledger's API — the calls that have moved
 * off src/api/stub.ts so far:
 *   requestReset    asks for a password reset link; the API says the same
 *                   whether or not the email has an account (204), or that
 *                   it isn't one (422, an ApiError about `email`)
 */
import { request } from "@/api/client";

export async function requestReset(email: string): Promise<void> {
  await request("POST", "/forgot-password", { email });
}
