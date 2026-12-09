/*
 * A list the API gives a page at a time, as Coven's `paginate()` answers it (its H69): `{ data, links, meta }`.
 * `getPage()` asks for one, and `Pager` (src/components/Pager.mana) turns it. A list that is counted has `meta.total` and `meta.last_page`
 * (and `links.last`); one from `simplePaginate()` knows only whether a next page exists (`links.next`), so those are optional.
 *
 * `links` are paths the API made, with `/api` already in them, and `request()` adds `/api` itself: following one would ask for
 * `/api/api/…`. A page is asked for by number (`meta.current_page + 1`), as `Pager` does, and never by `links.next`.
 */
import { request } from "@/api/client";
import ApiError from "@/api/ApiError";
import { queryOf } from "@/utilities/query";

export interface PageLinks {
  first: string | null;
  last?: string | null;
  prev: string | null;
  next: string | null;
}

export interface PageMeta {
  current_page: number;
  from: number | null;
  to: number | null;
  per_page: number;
  path: string;
  last_page?: number;
  total?: number;
}

export interface Page<TItem> {
  data: TItem[];
  links: PageLinks;
  meta: PageMeta;
}

export interface PageOptions {
  page?: number;
  perPage?: number;
  // What else the list is asked for by (`{ grade: 3, search: "ama" }`): what is null or empty is left out.
  filters?: Readonly<Record<string, string | number | null>>;
}

// One page of the list at `path` (without `/api`): `getPage<Student>("/students", { page: 2, filters: { grade: 3 } })`. The first page is asked for with no `page` at all.
export async function getPage<TItem>(path: string, { page = 1, perPage, filters = {} }: PageOptions = {}): Promise<Page<TItem>> {
  const query = new URLSearchParams(queryOf({ ...filters, per_page: perPage ?? null, page })).toString();
  const answer = await request("GET", query ? `${path}?${query}` : path);

  if(!isPage<TItem>(answer))
    throw new ApiError("The server's list isn't one this app can read.");

  return answer;
}

function isPage<TItem>(value: unknown): value is Page<TItem> {
  if(typeof value != "object" || value === null)
    return false;

  const { data, links, meta } = value as Record<string, unknown>;

  return Array.isArray(data) && typeof links == "object" && links !== null && typeof meta == "object" && meta !== null && typeof (meta as Record<string, unknown>).current_page == "number";
}
