/*
 * The journal (T), the opening balances (T9) and the books' settings (S7, S8), from Ledger's API (hex-project's entries), for
 * the organization worked in (src/api/scope.ts):
 *   entries              a page of the entries, newest first, filtered by a day range, an account and a search (T6)
 *   entry                one, its lines with their accounts; null if it's gone
 *   entrySetup           what the journal form starts from: today, the next reference, the day the books start, the lock
 *                        date, the last rate of each other currency (T10)
 *   createEntry, updateEntry, deleteEntry
 *                        recorded, changed and removed; 422 on the field a refusal is about
 *   accountEntries       a page of one account's entries with the balance after each (T8)
 *   openingBalances, saveOpeningBalances
 *                        the balance-sheet accounts' balances on the day the books start, kept as one entry (T9)
 *   bookSettings, updateBooks
 *                        how the books number what they record, and the day they're closed to, for the owner and admins
 */
import { call, callOrNone } from "@/api/scope";
import type { AccountEntryPage, BookSettings, BooksInput, Entry, EntryDetail, EntryFilters, EntryInput, EntryPage, EntrySetup, OpeningBalances, OpeningInput } from "@/api/types";

export function entries(filters: EntryFilters) {
  return call<EntryPage>("GET", "/entries", undefined, { from: filters.from, to: filters.to, account: filters.accountId, search: filters.search, page: filters.page });
}

export function entry(id: number) {
  return callOrNone<EntryDetail>("GET", `/entries/${id}`);
}

export function entrySetup() {
  return call<EntrySetup>("GET", "/entries/setup");
}

export function createEntry(input: EntryInput) {
  return call<Entry>("POST", "/entries", input);
}

export function updateEntry(id: number, input: EntryInput) {
  return call<Entry>("PATCH", `/entries/${id}`, input);
}

export function deleteEntry(id: number) {
  return call<void>("DELETE", `/entries/${id}`);
}

export function accountEntries(accountId: number, filters: Pick<EntryFilters, "from" | "to" | "page">) {
  return call<AccountEntryPage>("GET", `/accounts/${accountId}/entries`, undefined, { from: filters.from, to: filters.to, page: filters.page });
}

export function openingBalances() {
  return call<OpeningBalances>("GET", "/opening-balances");
}

// The entry that holds them, or none when there's nothing to hold (a 204).
export async function saveOpeningBalances(input: OpeningInput) {
  return (await call<Entry | undefined>("PUT", "/opening-balances", input)) ?? null;
}

export function bookSettings() {
  return call<BookSettings>("GET", "/books");
}

export function updateBooks(input: BooksInput) {
  return call<BookSettings>("PATCH", "/books", input);
}
