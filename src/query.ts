/*
 * Reading and writing filters kept in the URL's query (T6, T8): a list's
 * dates and page, so a filtered list can be bookmarked, and back and forward
 * restore it. Anything malformed in the query is left out.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// A day ("2026-10-01"), or null.
export function dateParam(value: string | undefined) {
  return value && DATE.test(value) ? value : null;
}

// A page, from 1.
export function pageParam(value: string | undefined) {
  const page = Number(value);

  return Number.isInteger(page) && page > 1 ? page : 1;
}

// The query for some values: only those that are set, and the first page left out.
export function queryOf(values: Readonly<Record<string, string | number | null>>) {
  const query: Record<string, string> = {};

  for(const [name, value] of Object.entries(values)) {
    if(value === null || value === "" || (name == "page" && value == 1))
      continue;

    query[name] = String(value);
  }

  return query;
}

// Whether two queries say the same.
export function sameQuery(a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>) {
  const keys = Object.keys(a);

  return keys.length == Object.keys(b).length && keys.every(key => a[key] === b[key]);
}
