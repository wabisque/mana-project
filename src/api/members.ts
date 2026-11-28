/*
 * Members and invitations (S5, S9, S10), from Ledger's API (hex-project's
 * H26 and its members and invitations): the calls that have moved off
 * src/api/stub.ts.
 *
 * What acts on an organization has its id in the path
 * (`/organisations/{id}/…`), so each of these takes the id of the one the
 * user is working in (`sessionStore.organization.id`). The API names members
 * by their user's id and invitations by their own; an invitation's token is
 * only in the link mailed to the invited, which is what the calls at the end
 * take:
 *   members              everyone in the organization, and the invitations
 *                        waiting (two requests), for its owner and admins
 *   changeRole, removeMember, invite, resendInvitation, revokeInvitation
 *                        a change, then the list as it now is
 *   transferOwnership    the owner hands it to an admin; the user, as the
 *                        API has them now (their role is admin)
 *   leaveOrganization    the user, no longer in it, working in another
 *   invitation           an invitation by its token, for anyone with the link
 *   acceptInvitation     the user, with the organization joined and worked in
 *   declineInvitation    the invitation turned down
 *   userInvitations, acceptUserInvitation, declineUserInvitation
 *                        the invitations to the signed-in user's own email,
 *                        by id, for the page for someone in no organization
 *                        (S12): the API keeps only a hash of each token, so
 *                        what names one there is its id, and it's theirs by
 *                        their email alone
 * A refusal is an ApiError in the API's words: 403 for what the user's role
 * doesn't allow, 404 for an organization they're not in, 410 for an
 * invitation that has expired.
 */
import { userOf } from "@/api/auth";
import { request } from "@/api/client";
import ApiError from "@/api/ApiError";
import type { Role, User } from "@/api/stub";

// Whoever sent an invitation may have deleted their account since.
const SOMEONE_GONE = "someone who has since left";

// Someone in the organization (S5): `you` is the signed-in user, and `id` their user's.
export interface Member {
  id: number;
  email: string;
  name: string;
  role: Role;
  you: boolean;
}

// An invitation waiting (S9): to an email, with a role, from someone, on a day; it expires 7 days later.
export interface Invitation {
  id: number;
  email: string;
  role: Role;
  invitedBy: string;
  sentAt: string;
  expiresAt: string;
}

// Settings › Members: everyone, and the invitations waiting.
export interface MemberList {
  members: readonly Member[];
  invitations: readonly Invitation[];
}

export interface InvitationInput {
  email: string;
  role: Role;
}

// An invitation as /invite?token=… shows it (S9), to anyone with the link.
export interface InvitationDetails {
  email: string;
  role: Role;
  organization: string;
  invitedBy: string;
  expired: boolean;
}

export async function members(organizationId: number): Promise<MemberList> {
  const [people, invited] = await Promise.all([
    request("GET", `${path(organizationId)}/members`),
    request("GET", `${path(organizationId)}/invitations`),
  ]);

  return { members: list(people).map(memberOf), invitations: list(invited).map(invitationOf) };
}

// A member's new role (S10): never the owner's (that's transferring ownership), nor your own; an admin
// doesn't change another admin's.
export async function changeRole(organizationId: number, memberId: number, role: Role): Promise<MemberList> {
  await request("PATCH", `${path(organizationId)}/members/${memberId}`, { role });

  return members(organizationId);
}

// Takes someone out of the organization (S10), on the same terms as changing their role. What they
// recorded stays, with their name.
export async function removeMember(organizationId: number, memberId: number): Promise<MemberList> {
  await request("DELETE", `${path(organizationId)}/members/${memberId}`);

  return members(organizationId);
}

// The owner hands ownership to an admin (S10), and becomes an admin.
export async function transferOwnership(organizationId: number, memberId: number): Promise<User> {
  return userOf(await request("POST", `${path(organizationId)}/members/${memberId}/ownership`));
}

// Leaves an organization (S10): anyone but its owner, who'd transfer ownership first. The user is working in
// another one afterwards.
export async function leaveOrganization(organizationId: number): Promise<User> {
  return userOf(await request("DELETE", `${path(organizationId)}/membership`));
}

// Invites an email with a role (S9): not someone who's in already, or invited already (422 on `email`).
export async function invite(organizationId: number, input: InvitationInput): Promise<MemberList> {
  await request("POST", `${path(organizationId)}/invitations`, { email: input.email, role: input.role });

  return members(organizationId);
}

// Sends an invitation again, for another 7 days; the link it went with before stops working.
export async function resendInvitation(organizationId: number, invitationId: number): Promise<MemberList> {
  await request("POST", `${path(organizationId)}/invitations/${invitationId}/resend`);

  return members(organizationId);
}

export async function revokeInvitation(organizationId: number, invitationId: number): Promise<MemberList> {
  await request("DELETE", `${path(organizationId)}/invitations/${invitationId}`);

  return members(organizationId);
}

// An invitation by its token, for anyone with the link (404 for one that isn't, or isn't any more).
export async function invitation(token: string): Promise<InvitationDetails> {
  const data = await request("GET", `/invitations/${encodeURIComponent(token)}`);
  const email = read(data, "email");
  const role = read(data, "role");
  const organization = read(data, "organisation");
  const invitedBy = read(data, "invited_by");
  const expired = read(data, "expired");

  if(typeof email != "string" || !isRole(role) || typeof organization != "string" || typeof expired != "boolean")
    throw new ApiError("The API answered with an invitation Ledger can't read.");

  return { email, role, organization, invitedBy: typeof invitedBy == "string" ? invitedBy : SOMEONE_GONE, expired };
}

// Accepts an invitation (S9): signed in, with its email. Its organization joins the account, with its
// role, and becomes the one you work in.
export async function acceptInvitation(token: string): Promise<User> {
  return userOf(await request("POST", `/invitations/${encodeURIComponent(token)}/accept`));
}

export async function declineInvitation(token: string): Promise<void> {
  await request("POST", `/invitations/${encodeURIComponent(token)}/decline`);
}

// An invitation to the signed-in user, as the page for someone in no organization lists it: which organization,
// as what, from whom, until when — expired ones too, saying so.
export interface UserInvitation {
  id: number;
  organization: string;
  role: Role;
  invitedBy: string;
  sentAt: string;
  expiresAt: string;
  expired: boolean;
}

export async function userInvitations(): Promise<readonly UserInvitation[]> {
  return list(await request("GET", "/user/invitations")).map(userInvitationOf);
}

// Accepts one by its id: the user, with its organization joined and worked in (410 if it has expired).
export async function acceptUserInvitation(id: number): Promise<User> {
  return userOf(await request("POST", `/user/invitations/${id}/accept`));
}

export async function declineUserInvitation(id: number): Promise<void> {
  await request("POST", `/user/invitations/${id}/decline`);
}

function userInvitationOf(data: unknown): UserInvitation {
  const id = read(data, "id");
  const organization = read(data, "organisation");
  const role = read(data, "role");
  const invitedBy = read(data, "invited_by");
  const sentAt = read(data, "sent_at");
  const expiresAt = read(data, "expires_at");
  const expired = read(data, "expired");

  if(typeof id != "number" || typeof organization != "string" || !isRole(role) || typeof sentAt != "string" || typeof expiresAt != "string" || typeof expired != "boolean")
    throw new ApiError("The API answered with an invitation Ledger can't read.");

  return { id, organization, role, invitedBy: typeof invitedBy == "string" ? invitedBy : SOMEONE_GONE, sentAt, expiresAt, expired };
}

function path(organizationId: number) {
  return `/organisations/${organizationId}`;
}

function memberOf(data: unknown): Member {
  const id = read(data, "id");
  const name = read(data, "name");
  const email = read(data, "email");
  const role = read(data, "role");
  const you = read(data, "you");

  if(typeof id != "number" || typeof name != "string" || typeof email != "string" || !isRole(role) || typeof you != "boolean")
    throw new ApiError("The API answered with a member Ledger can't read.");

  return { id, name, email, role, you };
}

function invitationOf(data: unknown): Invitation {
  const id = read(data, "id");
  const email = read(data, "email");
  const role = read(data, "role");
  const invitedBy = read(data, "invited_by");
  const sentAt = read(data, "sent_at");
  const expiresAt = read(data, "expires_at");

  if(typeof id != "number" || typeof email != "string" || !isRole(role) || typeof sentAt != "string" || typeof expiresAt != "string")
    throw new ApiError("The API answered with an invitation Ledger can't read.");

  return { id, email, role, invitedBy: typeof invitedBy == "string" ? invitedBy : SOMEONE_GONE, sentAt, expiresAt };
}

function list(data: unknown): readonly unknown[] {
  if(!Array.isArray(data))
    throw new ApiError("The API answered with a list Ledger can't read.");

  return data;
}

function isRole(value: unknown): value is Role {
  return value == "owner" || value == "admin" || value == "accountant" || value == "viewer";
}

function read(data: unknown, name: string): unknown {
  return typeof data == "object" && data !== null ? Reflect.get(data, name) : undefined;
}
