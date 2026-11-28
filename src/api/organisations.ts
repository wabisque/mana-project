/*
 * Organizations (S12, S14), from Ledger's API (hex-project's organisations):
 * the calls that have moved off src/api/stub.ts. The API spells it
 * "organisation", and answers in snake case.
 *   createOrganization    a new organization, which the user owns and works in
 *                         from now on: the user as the API has them
 *   switchOrganization    works in another of the user's organizations: the
 *                         user (404 for one they aren't in)
 *   organizationSettings  an organization's name, base currency, fiscal year
 *                         and what heads its invoices (I9), for its owner and
 *                         admins; `hasTransactions` fixes the currency (D5)
 *   updateOrganization    saves them as a whole, and answers with them as
 *                         they now are (422 on the field a refusal is about)
 * Like members.ts's, the settings' calls are given the id of the
 * organization they're about, which the API puts in the path.
 *
 * The books aren't the API's yet, so it can't say whether there are
 * transactions (its `has_transactions` is false until they are): the stub's
 * books are asked too, and either one fixes the currency.
 */
import { userOf } from "@/api/auth";
import ApiError from "@/api/ApiError";
import { request } from "@/api/client";
import type { NewOrganization, OrganizationInput, OrganizationSettings, User } from "@/api/stub";
import { hasTransactions } from "@/api/stub";

// The API's names for the fields a refusal can be about, as Ledger's forms call them.
const FIELDS: Readonly<Record<string, string>> = { fiscal_year_start: "fiscalYearStart", vat_number: "vatNumber" };

export async function createOrganization(input: NewOrganization): Promise<User> {
  return userOf(await request("POST", "/organisations", { name: input.name, currency: input.currency }));
}

export async function switchOrganization(id: number): Promise<User> {
  return userOf(await request("PUT", "/user/organisation", { organisation: id }));
}

export async function organizationSettings(id: number): Promise<OrganizationSettings> {
  return settingsOf(await request("GET", path(id)));
}

export async function updateOrganization(id: number, input: OrganizationInput): Promise<OrganizationSettings> {
  try {
    return settingsOf(await request("PATCH", path(id), {
      name: input.name,
      currency: input.currency,
      fiscal_year_start: input.fiscalYearStart,
      address: input.address,
      phone: input.phone,
      email: input.email,
      tin: input.tin,
      vat_number: input.vatNumber,
    }));
  } catch(error) {
    if(error instanceof ApiError && error.field !== null && error.field in FIELDS)
      throw new ApiError(error.message, FIELDS[error.field] ?? error.field, error.status);

    throw error;
  }
}

function path(id: number) {
  return `/organisations/${id}/settings`;
}

function settingsOf(data: unknown): OrganizationSettings {
  const name = read(data, "name");
  const currency = read(data, "currency");
  const fiscalYearStart = read(data, "fiscal_year_start");
  const address = read(data, "address");
  const phone = read(data, "phone");
  const email = read(data, "email");
  const tin = read(data, "tin");
  const vatNumber = read(data, "vat_number");
  const transactions = read(data, "has_transactions");

  if(typeof name != "string" || typeof currency != "string" || typeof fiscalYearStart != "number"
    || typeof address != "string" || typeof phone != "string" || typeof email != "string"
    || typeof tin != "string" || typeof vatNumber != "string" || typeof transactions != "boolean")
    throw new ApiError("The API answered with settings Ledger can't read.");

  return { name, currency, fiscalYearStart, address, phone, email, tin, vatNumber, hasTransactions: transactions || hasTransactions() };
}

function read(data: unknown, name: string): unknown {
  return typeof data == "object" && data !== null ? Reflect.get(data, name) : undefined;
}
