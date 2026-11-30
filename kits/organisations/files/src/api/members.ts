/*
 * Members and invitations, from the API (coven-project's
 * H26 and its members and invitations).
 *
 * What acts on an organisation has its id in the path
 * (`/organisations/{id}/…`), so each of these takes the id of the one the
 * user is working in (`sessionStore.organisation.id`). The API names members
 * by their user's id and invitations by their own; an invitation's token is
 * only in the link mailed to the invited, which is what the calls at the end
 * take:
 *   members              everyone in the organisation, and the invitations
 *                        waiting (two requests), for its owner and admins
 *   changeRole, removeMember, invite, resendInvitation, revokeInvitation
 *                        a change, then the list as it now is
 *   transferOwnership    the owner hands it to an admin; the user, as the
 *                        API has them now (their role is admin)
 *   leaveOrganisation    the user, no longer in it, working in another
 *   invitation           an invitation by its token, for anyone with the link
 *   acceptInvitation     the user, with the organisation joined and worked in
 *   declineInvitation    the invitation turned down
 *   userInvitations, acceptUserInvitation, declineUserInvitation
 *                        the invitations to the signed-in user's own email,
 *                        by id, for the page for someone in no organisation
 *                       : the API keeps only a hash of each token, so
 *                        what names one there is its id, and it's theirs by
 *                        their email alone
 * A refusal is an ApiError in the API's words: 403 for what the user's role
 * doesn't allow, 404 for an organisation they're not in, 410 for an
 * invitation that has expired.
 */
import { userOf } from "@/api/auth";
import { request } from "@/api/client";
import ApiError from "@/api/ApiError";
import type { Role, User } from "@/api/types";

// Whoever sent an invitation may have deleted their account since.
const SOMEONE_GONE = "someone who has since left";

// Someone in the organisation: `you` is the signed-in user, and `id` their user's.
export interface Member {
  id: number;
  email: string;
  name: string;
  role: Role;
  you: boolean;
}

// An invitation waiting: to an email, with a role, from someone, on a day; it expires 7 days later.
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

// An invitation as /invite?token=… shows it, to anyone with the link.
export interface InvitationDetails {
  email: string;
  role: Role;
  organisation: string;
  invitedBy: string;
  expired: boolean;
}

export async function members(organisationId: number): Promise<MemberList> {
  const [people, invited] = await Promise.all([
    request("GET", `${path(organisationId)}/members`),
    request("GET", `${path(organisationId)}/invitations`),
  ]);

  return { members: list(people).map(memberOf), invitations: list(invited).map(invitationOf) };
}

// A member's new role: never the owner's (that's transferring ownership), nor your own; an admin
// doesn't change another admin's.
export async function changeRole(organisationId: number, memberId: number, role: Role): Promise<MemberList> {
  await request("PATCH", `${path(organisationId)}/members/${memberId}`, { role });

  return members(organisationId);
}

// Takes someone out of the organisation, on the same terms as changing their role. What they
// recorded stays, with their name.
export async function removeMember(organisationId: number, memberId: number): Promise<MemberList> {
  await request("DELETE", `${path(organisationId)}/members/${memberId}`);

  return members(organisationId);
}

// The owner hands ownership to an admin, and becomes an admin.
export async function transferOwnership(organisationId: number, memberId: number): Promise<User> {
  return userOf(await request("POST", `${path(organisationId)}/members/${memberId}/ownership`));
}

// Leaves an organisation: anyone but its owner, who'd transfer ownership first. The user is working in
// another one afterwards.
export async function leaveOrganisation(organisationId: number): Promise<User> {
  return userOf(await request("DELETE", `${path(organisationId)}/membership`));
}

// Invites an email with a role: not someone who's in already, or invited already (422 on `email`).
export async function invite(organisationId: number, input: InvitationInput): Promise<MemberList> {
  await request("POST", `${path(organisationId)}/invitations`, { email: input.email, role: input.role });

  return members(organisationId);
}

// Sends an invitation again, for another 7 days; the link it went with before stops working.
export async function resendInvitation(organisationId: number, invitationId: number): Promise<MemberList> {
  await request("POST", `${path(organisationId)}/invitations/${invitationId}/resend`);

  return members(organisationId);
}

export async function revokeInvitation(organisationId: number, invitationId: number): Promise<MemberList> {
  await request("DELETE", `${path(organisationId)}/invitations/${invitationId}`);

  return members(organisationId);
}

// An invitation by its token, for anyone with the link (404 for one that isn't, or isn't any more).
export async function invitation(token: string): Promise<InvitationDetails> {
  const data = await request("GET", `/invitations/${encodeURIComponent(token)}`);
  const email = read(data, "email");
  const role = read(data, "role");
  const organisation = read(data, "organisation");
  const invitedBy = read(data, "invited_by");
  const expired = read(data, "expired");

  if(typeof email != "string" || !isRole(role) || typeof organisation != "string" || typeof expired != "boolean")
    throw new ApiError("The API answered with an invitation the app can't read.");

  return { email, role, organisation, invitedBy: typeof invitedBy == "string" ? invitedBy : SOMEONE_GONE, expired };
}

// Accepts an invitation: signed in, with its email. Its organisation joins the account, with its
// role, and becomes the one you work in.
export async function acceptInvitation(token: string): Promise<User> {
  return userOf(await request("POST", `/invitations/${encodeURIComponent(token)}/accept`));
}

export async function declineInvitation(token: string): Promise<void> {
  await request("POST", `/invitations/${encodeURIComponent(token)}/decline`);
}

// An invitation to the signed-in user, as the page for someone in no organisation lists it: which organisation,
// as what, from whom, until when — expired ones too, saying so.
export interface UserInvitation {
  id: number;
  organisation: string;
  role: Role;
  invitedBy: string;
  sentAt: string;
  expiresAt: string;
  expired: boolean;
}

export async function userInvitations(): Promise<readonly UserInvitation[]> {
  return list(await request("GET", "/user/invitations")).map(userInvitationOf);
}

// Accepts one by its id: the user, with its organisation joined and worked in (410 if it has expired).
export async function acceptUserInvitation(id: number): Promise<User> {
  return userOf(await request("POST", `/user/invitations/${id}/accept`));
}

export async function declineUserInvitation(id: number): Promise<void> {
  await request("POST", `/user/invitations/${id}/decline`);
}

function userInvitationOf(data: unknown): UserInvitation {
  const id = read(data, "id");
  const organisation = read(data, "organisation");
  const role = read(data, "role");
  const invitedBy = read(data, "invited_by");
  const sentAt = read(data, "sent_at");
  const expiresAt = read(data, "expires_at");
  const expired = read(data, "expired");

  if(typeof id != "number" || typeof organisation != "string" || !isRole(role) || typeof sentAt != "string" || typeof expiresAt != "string" || typeof expired != "boolean")
    throw new ApiError("The API answered with an invitation the app can't read.");

  return { id, organisation, role, invitedBy: typeof invitedBy == "string" ? invitedBy : SOMEONE_GONE, sentAt, expiresAt, expired };
}

function path(organisationId: number) {
  return `/organisations/${organisationId}`;
}

function memberOf(data: unknown): Member {
  const id = read(data, "id");
  const name = read(data, "name");
  const email = read(data, "email");
  const role = read(data, "role");
  const you = read(data, "you");

  if(typeof id != "number" || typeof name != "string" || typeof email != "string" || !isRole(role) || typeof you != "boolean")
    throw new ApiError("The API answered with a member the app can't read.");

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
    throw new ApiError("The API answered with an invitation the app can't read.");

  return { id, email, role, invitedBy: typeof invitedBy == "string" ? invitedBy : SOMEONE_GONE, sentAt, expiresAt };
}

function list(data: unknown): readonly unknown[] {
  if(!Array.isArray(data))
    throw new ApiError("The API answered with a list the app can't read.");

  return data;
}

function isRole(value: unknown): value is Role {
  return value == "owner" || value == "admin" || value == "member";
}

function read(data: unknown, name: string): unknown {
  return typeof data == "object" && data !== null ? Reflect.get(data, name) : undefined;
}
