/*
 * Signing in, and its kin (A), from Ledger's API (hex-project's H23) —
 * its calls:
 *   signIn          the user, signed in (422 on `email` for wrong
 *                   credentials, or too many tries)
 *   register        the user, signed in, owning their new organization — or,
 *                   from an invitation (S9), a member of its organization
 *                   alone, their email confirmed; otherwise a link to
 *                   confirm it is mailed
 *   signOut         the session ended
 *   me              the signed-in user, or null for no one
 *   requestReset    asks for a password reset link; the API says the same
 *                   whether or not the email has an account (204), or that
 *                   it isn't one (422, an ApiError about `email`)
 *   resetPassword   a new password, from the reset link's token and email
 *   verifyEmail     confirms an email from its signed link
 *   resendVerification
 *                   mails the signed-in user their link again
 * The API answers in its own words and spelling (`pending_email`,
 * `organisations`); userOf() makes that Ledger's User, and its fields'
 * errors are given Ledger's names (`organisation` is `organization`).
 */
import ApiError from "@/api/ApiError";
import { request } from "@/api/client";
import type { Membership, Registration, Role, User } from "@/api/types";

// What a confirmation link carries (H22), which the API signed.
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
  // From an invitation (S9), the account joins its organization: it isn't given one of its own.
  const own = registration.invitation
    ? { invitation: registration.invitation }
    : { organisation: registration.organization, currency: registration.currency };

  return userOf(await call(() => request("POST", "/register", {
    name: registration.name,
    email: registration.email,
    ...own,
    password: registration.password,
    password_confirmation: registration.passwordConfirmation,
    terms: registration.terms,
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

// Runs a request, its fields' errors given Ledger's names.
async function call(run: () => Promise<unknown>): Promise<unknown> {
  try {
    return await run();
  } catch(error) {
    if(error instanceof ApiError && error.field == "organisation")
      throw new ApiError(error.message, "organization", error.status);

    if(error instanceof ApiError && error.field == "password_confirmation")
      throw new ApiError(error.message, "confirm", error.status);

    throw error;
  }
}

// The API's user (its UserResource) as Ledger's User; an answer that isn't one is an ApiError. Someone removed from
// their only organization has none they work in (`current_organisation_id` null): `organizationId` is null.
export function userOf(data: unknown): User {
  const id = read(data, "id");
  const name = read(data, "name");
  const email = read(data, "email");
  const verified = read(data, "verified");
  const pending = read(data, "pending_email");
  const current = read(data, "current_organisation_id");
  const organisations = read(data, "organisations");

  if(typeof id != "number" || typeof name != "string" || typeof email != "string" || typeof verified != "boolean"
    || (pending !== null && typeof pending != "string") || (current !== null && typeof current != "number") || !Array.isArray(organisations))
    throw new ApiError("The API answered with a user Ledger can't read.");

  const list: readonly unknown[] = organisations;

  return {
    id,
    name,
    email,
    verified,
    pendingEmail: pending,
    organizationId: current,
    organizations: list.map(membershipOf),
  };
}

function membershipOf(data: unknown): Membership {
  const id = read(data, "id");
  const name = read(data, "name");
  const currency = read(data, "currency");
  const role = read(data, "role");

  if(typeof id != "number" || typeof name != "string" || typeof currency != "string" || !isRole(role))
    throw new ApiError("The API answered with an organization Ledger can't read.");

  return { id, name, currency, role };
}

function isRole(value: unknown): value is Role {
  return value == "owner" || value == "admin" || value == "accountant" || value == "viewer";
}

function read(data: unknown, name: string): unknown {
  return typeof data == "object" && data !== null ? Reflect.get(data, name) : undefined;
}
