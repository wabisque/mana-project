/*
 * Organisations, from the API (the Coven starter's Organisations kit): its calls.
 *   createOrganisation    a new organisation, which the user owns and works in from now on: the user as the API has them
 *   switchOrganisation    works in another of the user's organisations: the user (404 for one they aren't in)
 *   organisationSettings  an organisation's settings, for its owner and admins
 *   updateOrganisation    saves them as a whole, and answers with them as they now are (422 on the field a refusal is about)
 * Like members.ts's, the settings' calls are given the id of the organisation they're about, which the API puts in the path.
 */
import { userOf } from "@/api/auth";
import ApiError from "@/api/ApiError";
import { request } from "@/api/client";
import type { NewOrganisation, OrganisationInput, OrganisationSettings, User } from "@/api/types";

export async function createOrganisation(input: NewOrganisation): Promise<User> {
  return userOf(await request("POST", "/organisations", { name: input.name }));
}

export async function switchOrganisation(id: number): Promise<User> {
  return userOf(await request("PUT", "/user/organisation", { organisation: id }));
}

export async function organisationSettings(id: number): Promise<OrganisationSettings> {
  return settingsOf(await request("GET", path(id)));
}

export async function updateOrganisation(id: number, input: OrganisationInput): Promise<OrganisationSettings> {
  return settingsOf(await request("PATCH", path(id), { name: input.name }));
}

function path(id: number) {
  return `/organisations/${id}/settings`;
}

function settingsOf(data: unknown): OrganisationSettings {
  const name = typeof data == "object" && data !== null ? Reflect.get(data, "name") : undefined;

  if(typeof name != "string")
    throw new ApiError("The API answered with settings this app can't read.");

  return { name };
}
