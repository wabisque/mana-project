/*
 * Signing in, and its kin, from the API (the Coven starter's routes under /api) — its calls:
 *   signIn          the user, signed in (422 on `email` for wrong credentials, or too many tries)
 *   register        the user, signed in; a link to confirm their email is mailed
 *   signOut         the session ended
 *   me              the signed-in user, or null for no one
 *   requestReset    asks for a password reset link; the API says the same whether or not the email has an account (204)
 *   resetPassword   a new password, from the reset link's token and email
 *   verifyEmail     confirms an email from its signed link
 *   resendVerification
 *                   mails the signed-in user their link again
 * The API answers in its own words (`pending_email`): userOf() makes that the app's User, and the fields' errors are given the form's names (`password_confirmation` is `confirm`).
 */
import ApiError from "@/api/ApiError";
import { request } from "@/api/client";
import type { Membership, Registration, Role, User } from "@/api/types";

// What a confirmation link carries, which the API signed.
export interface VerificationLink {
  id: string;
  hash: string;
  expires: string;
  signature: string;
}

export async function signIn(email: string, password: string): Promise<User> {
  return userOf(await call(() => request("POST", "/login", { email, password })));
}

export async function register(registration: Registration): Promise<User> {
  // From an invitation, the account joins its organisation: it isn't given one of its own.
  const own = registration.invitation ? { invitation: registration.invitation } : { organisation: registration.organisation };

  return userOf(await call(() => request("POST", "/register", {
    name: registration.name,
    email: registration.email,
    ...own,
    password: registration.password,
    password_confirmation: registration.passwordConfirmation,
  })));
}

export async function signOut(): Promise<void> {
  await request("POST", "/logout");
}

// The signed-in user, or null when the API says no one is (401).
export async function me(): Promise<User | null> {
  try {
    return userOf(await request("GET", "/user"));
  } catch(error) {
    if(error instanceof ApiError && error.status == 401)
      return null;

    throw error;
  }
}

export async function requestReset(email: string): Promise<void> {
  await request("POST", "/forgot-password", { email });
}

export async function resetPassword(reset: { token: string; email: string; password: string; confirmation: string }): Promise<void> {
  const { token, email, password, confirmation } = reset;

  await call(() => request("POST", "/reset-password", { token, email, password, password_confirmation: confirmation }));
}

export async function verifyEmail(link: VerificationLink): Promise<void> {
  const query = new URLSearchParams({ expires: link.expires, signature: link.signature });

  await request("POST", `/verify-email/${encodeURIComponent(link.id)}/${encodeURIComponent(link.hash)}?${query}`);
}

export async function resendVerification(): Promise<void> {
  await request("POST", "/email/verification-notification");
}

// Runs a request, its fields' errors given the form's names.
async function call(run: () => Promise<unknown>): Promise<unknown> {
  try {
    return await run();
  } catch(error) {
    if(error instanceof ApiError && error.field == "organisation")
      throw new ApiError(error.message, "organisation", error.status);

    if(error instanceof ApiError && error.field == "password_confirmation")
      throw new ApiError(error.message, "confirm", error.status);

    throw error;
  }
}

// The API's user as the app's User; an answer that isn't one is an ApiError.
export function userOf(data: unknown): User {
  const read = (name: string): unknown => typeof data == "object" && data !== null ? Reflect.get(data, name) : undefined;
  const id = read("id");
  const name = read("name");
  const email = read("email");
  const verified = read("verified");
  const pending = read("pending_email");
  const current = read("current_organisation_id");
  const organisations = read("organisations");

  if(typeof id != "number" || typeof name != "string" || typeof email != "string" || typeof verified != "boolean" || (pending !== null && pending !== undefined && typeof pending != "string")
    || (current !== null && current !== undefined && typeof current != "number") || !Array.isArray(organisations))
    throw new ApiError("The API answered with a user this app can't read.");

  const list: readonly unknown[] = organisations;

  return { id, name, email, verified, pendingEmail: pending ?? null, organisationId: current ?? null, organisations: list.map(membershipOf) };
}

function membershipOf(data: unknown): Membership {
  const read = (name: string): unknown => typeof data == "object" && data !== null ? Reflect.get(data, name) : undefined;
  const id = read("id");
  const name = read("name");
  const role = read("role");

  if(typeof id != "number" || typeof name != "string" || (role !== "owner" && role !== "admin" && role !== "member"))
    throw new ApiError("The API answered with an organisation this app can't read.");

  return { id, name, role: role as Role };
}
