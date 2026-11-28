/*
 * Profile (S3, S13), from Ledger's API (hex-project's profile endpoints): the
 * calls that have moved off src/api/stub.ts.
 *   updateProfile       the name, and an email, which only becomes the user's
 *                       once its link is opened (S3): until then the old one
 *                       signs in and `pendingEmail` says what's waiting. The
 *                       user as the API has them (422 on `email` for one
 *                       another account has)
 *   resendEmailChange   the new address's link again (409 with none waiting)
 *   cancelEmailChange   no change after all: the user
 *   changePassword      the current password proved and a new one set (422 on
 *                       `current`); the user's other sessions are signed out
 * The API names the current password `current_password`, and wants the new
 * one confirmed, which the page has done: it's sent again as its own
 * confirmation.
 */
import { userOf } from "@/api/auth";
import ApiError from "@/api/ApiError";
import { request } from "@/api/client";
import type { PasswordInput, ProfileInput, User } from "@/api/stub";

export async function updateProfile(input: ProfileInput): Promise<User> {
  return userOf(await request("PATCH", "/user", { name: input.name, email: input.email }));
}

export async function resendEmailChange(): Promise<void> {
  await request("POST", "/user/email/resend");
}

export async function cancelEmailChange(): Promise<User> {
  return userOf(await request("DELETE", "/user/email/pending"));
}

export async function changePassword(input: PasswordInput): Promise<void> {
  try {
    await request("PUT", "/user/password", {
      current_password: input.current,
      password: input.password,
      password_confirmation: input.password,
    });
  } catch(error) {
    // Its fields are given Ledger's names.
    if(error instanceof ApiError && error.field == "current_password")
      throw new ApiError(error.message, "current", error.status);

    throw error;
  }
}
