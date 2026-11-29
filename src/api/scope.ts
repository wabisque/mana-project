/*
 * What the books' calls share (src/api/accounts.ts and its kin): the organization the user is working in, whose id the API
 * puts in the path (`/organisations/{id}/…`, hex-project's H26), and the way across between the API's words and the pages'.
 * The session store says which organization it is (workIn()) whenever the user, or the one they work in, changes; a call made
 * with none is an ApiError. The API answers and asks in snake case (`base_balance`, `due_date`), the pages' shapes are
 * camel case, so keys are read into one and written out as the other, at every depth — leaving alone what isn't a name, such
 * as the currency codes that key a map of rates ("USD"). What the API calls `part_paid` a page calls `partPaid`. A refusal on
 * a field is about the field as the page names it (`sub_type` → `subType`).
 */
import ApiError from "@/api/ApiError";
import { request, requestFile } from "@/api/client";

let working: number | null = null;

// Says which organization the books' calls are about, or none.
export function workIn(id: number | null) {
  working = id;
}

// What's asked, when a call to an organization is refused as not found or not allowed, whether the user is still in it: someone
// removed from it while they have it open is refused everything from then on, and the page, not knowing why, would only say
// something went wrong. It answers true once it has seen to it — the user read again, told, and sent to where they work now, or to the
// page for someone in none — and the call then fails as "no longer a member". Set by the frame of the signed-in pages
// (AppLayout) while it's showing; the function it gives back takes it off.
type MembershipCheck = (organization: number) => Promise<boolean>;

let checkMembership: MembershipCheck | null = null;

export function onRefusal(check: MembershipCheck): () => void {
  checkMembership = check;

  return () => {
    if(checkMembership === check)
      checkMembership = null;
  };
}

// A file from the books' API for the organization worked in (H43): `rest` follows `/organisations/{id}`, as for call(); refused the same way, including someone removed from the organization.
export async function callFile(rest: string, query: Readonly<Record<string, string | number | boolean | null | undefined>> = {}): Promise<{ blob: Blob; name: string }> {
  if(working === null)
    throw new ApiError("You're not working in an organization.");

  const organization = working;
  const asked = Object.entries(query).filter(([, value]) => value !== null && value !== undefined && value !== "" && value !== false);
  const search = asked.length ? `?${new URLSearchParams(asked.map(([name, value]) => [name, value === true ? "1" : String(value)])).toString()}` : "";

  try {
    return await requestFile(`/organisations/${organization}${rest}${search}`);
  } catch(error) {
    if(error instanceof ApiError && (error.status == 404 || error.status == 403) && checkMembership && await checkMembership(organization).catch(() => false))
      throw new ApiError("You're no longer a member of this organization.", null, 403);

    throw error;
  }
}

// A call to the books' API for the organization worked in: `rest` is what follows `/organisations/{id}`; `query`'s empty
// values are left out. What comes back is read into the pages' names; a 204 gives undefined.
export async function call<TResult>(method: string, rest: string, body?: unknown, query: Readonly<Record<string, string | number | boolean | null | undefined>> = {}): Promise<TResult> {
  if(working === null)
    throw new ApiError("You're not working in an organization.");

  const organization = working;
  const asked = Object.entries(query).filter(([, value]) => value !== null && value !== undefined && value !== "");
  const search = asked.length ? `?${new URLSearchParams(asked.map(([name, value]) => [name, String(value)])).toString()}` : "";

  try {
    return readNames(await request(method, `/organisations/${organization}${rest}${search}`, body === undefined ? undefined : writeNames(body))) as TResult;
  } catch(error) {
    if(error instanceof ApiError && error.field !== null)
      throw new ApiError(error.message, camel(error.field), error.status);

    if(error instanceof ApiError && (error.status == 404 || error.status == 403) && checkMembership && await checkMembership(organization).catch(() => false))
      throw new ApiError("You're no longer a member of this organization.", null, 403);

    throw error;
  }
}

// Like call(), but a 404 is no one: for what a page may be sent to that's gone.
export async function callOrNone<TResult>(method: string, rest: string, body?: unknown, query?: Readonly<Record<string, string | number | boolean | null | undefined>>): Promise<TResult | null> {
  try {
    return await call<TResult>(method, rest, body, query);
  } catch(error) {
    if(error instanceof ApiError && error.status == 404)
      return null;

    throw error;
  }
}

// `base_balance` as `baseBalance`, `up_to_30` as `upTo30`.
export function camel(name: string): string {
  return name.replace(/_([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
}

// `dueDate` as `due_date`, `upTo30` as `up_to_30`; a name with no lower case in it, such as a currency code, as it is.
export function snake(name: string): string {
  return /[a-z]/.test(name) ? name.replace(/[A-Z]|(?<=[a-z])\d+/g, found => `_${found.toLowerCase()}`) : name;
}

// What the API answered, its names read as the pages' own.
export function readNames(data: unknown): unknown {
  if(Array.isArray(data))
    return data.map(readNames);

  if(typeof data != "object" || data === null)
    return data;

  return Object.fromEntries(Object.entries(data).map(([name, value]) => [camel(name), name == "status" && value == "part_paid" ? "partPaid" : readNames(value)]));
}

// What a page sends, its names written as the API's own.
export function writeNames(data: unknown): unknown {
  if(Array.isArray(data))
    return data.map(writeNames);

  if(typeof data != "object" || data === null)
    return data;

  return Object.fromEntries(Object.entries(data).map(([name, value]) => [snake(name), writeNames(value)]));
}
