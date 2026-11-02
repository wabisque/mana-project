/*
 * Stands in for Ledger's API until it exists. Every call waits a moment, like
 * a request would, then answers:
 *   signIn          only the password "password" works; an email starting
 *                   with "new" belongs to a new account: its email isn't
 *                   confirmed and its organization has nothing recorded
 *   register        "taken@ledger.test" is already in use; a new account's
 *                   email isn't confirmed yet, and its organization is new,
 *                   in the currency chosen (one of CURRENCIES)
 *   requestReset    always says it sent a link (it never says whether the
 *                   email has an account)
 *   resetPassword   the token "expired" has expired; any other works
 *   verifyEmail     likewise
 *   resendVerification
 *                   always sends
 *   dashboard       the period's figures, the last six months, what's owed
 *                   and the latest entries, worked out from the entries
 *                   (T12) — for a new organization, nothing yet; fails
 *                   while stub.failDashboard is set
 *   accounts        the organization's chart of accounts: the small-business
 *                   template (G10), each balance worked out from the
 *                   entries; fails while stub.failAccounts is set
 *   createAccount, updateAccount
 *                   check what they're given as a real API would (a name, a
 *                   unique name and code, a sub-type of the type, a currency
 *                   only for assets and liabilities, nothing locked changed
 *                   on an account with entries) and keep it for the session:
 *                   a reload starts from the template again
 *   entries         a page of the entries, newest first, filtered by a date
 *                   range, an account and a search (T6); fails while
 *                   stub.failEntries is set
 *   accountEntries  a page of one account's entries, newest first, each with
 *                   the balance after it, within a date range (T8)
 *   entry           one entry, its lines with their accounts and base amounts
 *   entrySetup      what the journal form starts from: today, the next
 *                   reference, the day the books start, the last rates
 *   createEntry, updateEntry
 *                   check an entry as a real API would (a description, a
 *                   date not before the books start, a unique reference, two
 *                   or more lines on accounts that aren't archived, each a
 *                   debit or a credit, one other currency at most with its
 *                   rate, balancing in the base currency) and keep it (T1–T5)
 *   deleteEntry     removes one for good (T5)
 *   openingBalances, saveOpeningBalances
 *                   the balance-sheet accounts' balances on the day the books
 *                   start, kept as one opening entry balanced against Opening
 *                   balance equity (T9); entries can't be dated before it
 *   markChartReviewed
 *                   ticks off the dashboard checklist's "Review your chart
 *                   of accounts" (D9, G10), for the session
 *   archiveAccount, deleteAccount, restoreAccount
 *                   likewise: the system's own accounts can be neither
 *                   archived nor deleted, and an account with entries can
 *                   only be archived (G5)
 * A real API knows whose organization is asking from the session; the stub
 * remembers whether the last account to sign in or register is new, and its
 * currency, in sessionStorage, so a reload keeps it.
 * An established organization's books are the sample year in sample.ts (an
 * opening entry, then about 260 entries to SAMPLE_TODAY); a new one's start
 * empty. Either way they're kept for the session, so what's recorded or
 * changed shows everywhere until a reload.
 */
import { ACCOUNT_TYPES } from "@/accounts";
import ApiError from "@/ApiError";
import { SAMPLE_TODAY, sampleEntries } from "@/sample";

// The signed-in user, with their organization's name and base currency (D5).
export interface User {
  email: string;
  name: string;
  organization: string;
  currency: string;
  verified: boolean;
}

// The base currencies an organization can choose at sign-up (D5), by ISO code.
export const CURRENCIES: readonly { code: string; name: string }[] = [
  { code: "GHS", name: "Ghanaian cedi" },
  { code: "NGN", name: "Nigerian naira" },
  { code: "USD", name: "US dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "Pound sterling" },
];

export interface Registration extends Omit<User, "verified"> {
  password: string;
}

// The dashboard's periods (D2), each following the organization's fiscal year.
export type Period = "month" | "quarter" | "year";

// A figure for the period: its amount, in the base currency's minor units (pesewas for GH₵), so sums stay
// exact; and how much it changed from the period before, in percent (null when there's nothing to compare).
export interface Figure {
  amount: number;
  change: number | null;
}

// One month's income and expenses, for the chart (D6). `month` is "2026-05".
export interface MonthTotals {
  month: string;
  income: number;
  expenses: number;
}

// A journal entry as the dashboard lists it (D8): when (`date` is "2026-10-31"), its reference and
// description, the account it mainly touches, and its amount (negative for money going out).
export interface EntrySummary {
  id: number;
  date: string;
  reference: string;
  description: string;
  account: string;
  amount: number;
}

// A journal entry (T1): two or more lines that balance in the base currency. A line's amounts are in its
// account's own currency's minor units; an entry with a line on an account in another currency records
// the rate (base currency per unit of the other) it used (T4). Who recorded it and last changed it, and
// when, is kept (T5).
export interface Entry {
  id: number;
  date: string;
  reference: string;
  description: string;
  lines: readonly EntryLine[];
  rate: number | null;
  opening: boolean;
  recordedBy: string;
  recordedAt: string;
  changedBy: string | null;
  changedAt: string | null;
}

export interface EntryLine {
  accountId: number;
  memo: string;
  debit: number;
  credit: number;
}

// What the list of entries is filtered by (T6): dates included at both ends, either open; an account; text
// in the description or the reference; and the page (from 1).
export interface EntryFilters {
  from: string | null;
  to: string | null;
  accountId: number | null;
  search: string;
  page: number;
}

// One page of the list: each entry with the accounts it touches and its total (its debits, in the base
// currency), how many entries match in all, and how many there are, whatever the filters.
export interface EntryPage {
  currency: string;
  rows: readonly EntryRow[];
  total: number;
  recorded: number;
  page: number;
  pageSize: number;
}

export interface EntryRow {
  id: number;
  date: string;
  reference: string;
  description: string;
  accounts: readonly string[];
  amount: number;
}

// One entry as its page shows it (T7): each line with its account and its amounts in the base currency
// too, the totals (in the base currency), and the other currency its rate is for, if any.
export interface EntryDetail {
  currency: string;
  entry: Entry;
  lines: readonly EntryDetailLine[];
  totals: { debit: number; credit: number };
  rateCurrency: string | null;
}

export interface EntryDetailLine {
  account: { id: number; code: string | null; name: string; currency: string } | null;
  memo: string;
  debit: number;
  credit: number;
  baseDebit: number;
  baseCredit: number;
}

// What the journal form sends (T1–T4): its lines in their accounts' currencies' minor units, and the rate
// (base currency per unit of the other) when a line is on an account in another currency.
export interface EntryInput {
  date: string;
  reference: string;
  description: string;
  lines: readonly EntryLine[];
  rate: number | null;
}

// What the journal form starts from: today, the next reference, the day the books start (the opening
// entry's date, if there is one), and the rate last used for each other currency (T4, T10).
export interface EntrySetup {
  currency: string;
  today: string;
  reference: string;
  booksStart: string | null;
  rates: Readonly<Record<string, number>>;
}

// One page of an account's entries (T8): its debits and credits in the account's own currency, and its
// balance after each (on the type's normal side, G8), newest first; how many match, and how many there
// are on the account in all.
export interface AccountEntryPage {
  currency: string;
  rows: readonly AccountEntryRow[];
  total: number;
  recorded: number;
  page: number;
  pageSize: number;
}

export interface AccountEntryRow {
  id: number;
  date: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

// The opening balances (T9): the day the books start, and each balance-sheet account's balance then, in its
// own currency, positive on its type's normal side (G8); the opening entry, if there is one, and the rate
// for each other currency (the opening entry's, or the last one used).
export interface OpeningBalances {
  currency: string;
  booksStart: string;
  entryId: number | null;
  earliestEntry: string | null;
  rates: Readonly<Record<string, number>>;
  accounts: readonly OpeningAccount[];
}

export interface OpeningAccount {
  id: number;
  code: string | null;
  name: string;
  type: AccountType;
  currency: string;
  amount: number;
}

export interface OpeningInput {
  date: string;
  amounts: readonly { accountId: number; amount: number }[];
  rates: Readonly<Record<string, number>>;
}

export const ENTRIES_PER_PAGE = 25;

// What the dashboard shows, in the organization's base currency (D5) and its minor units: the period's
// figures (D4), the last six months, oldest first, whatever the period (D6), the balances of the
// Accounts receivable and Accounts payable accounts (D7), and the five latest entries, newest first,
// whoever recorded them (D8). For the first-run checklist (D9): how many entries the organization has
// besides its opening entry, whether it has entered opening balances (T9), and whether its chart of
// accounts (started from a template) has been reviewed.
export interface Dashboard {
  currency: string;
  figures: Readonly<Record<"cash" | "income" | "expenses" | "profit", Figure>>;
  months: readonly MonthTotals[];
  owed: { receivable: number; payable: number };
  recent: readonly EntrySummary[];
  entryCount: number;
  openingEntered: boolean;
  chartReviewed: boolean;
}

// The five account types (G1); their sub-types are in accounts.ts.
export type AccountType = "asset" | "liability" | "equity" | "income" | "expense";

// One account in the chart (G1–G8). `balance` is in the account's own currency, `baseBalance` in the
// organization's, both in minor units and positive on the type's normal side (G8). The system's own
// accounts can be renamed but not archived or deleted (G5); one with entries can only be archived, and
// its type, sub-type and currency are fixed (G4).
export interface Account {
  id: number;
  code: string | null;
  name: string;
  type: AccountType;
  subType: string;
  currency: string;
  balance: number;
  baseBalance: number;
  description: string;
  system: boolean;
  archived: boolean;
  hasEntries: boolean;
}

// What the New and Edit account dialog sends (G4). An empty code is none.
export interface AccountInput {
  type: AccountType;
  subType: string;
  name: string;
  code: string | null;
  currency: string;
  description: string;
}

// The chart of accounts, and the organization's base currency.
// The organization's accounts, and whether the chart (started from a template) has been reviewed (G10).
export interface ChartOfAccounts {
  currency: string;
  reviewed: boolean;
  accounts: readonly Account[];
}

// Switches for the stub, to see the pages' other states (D10).
export const stub = {
  failAccounts: false,
  failDashboard: false,
  failEntries: false,
};

function respond<TResult>(answer: () => TResult) {
  return new Promise<TResult>((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(answer());
      } catch(error) {
        reject(error);
      }
    }, 600);
  });
}

export function signIn(email: string, password: string) {
  return respond(() => {
    if(password != "password")
      throw new ApiError("Wrong email or password.");

    rememberOrganization({ isNew: email.startsWith("new"), currency: "GHS", chartReviewed: !email.startsWith("new") });

    return { email, name: email.split("@")[0] ?? email, organization: "Your organization", currency: "GHS", verified: !email.startsWith("new") };
  });
}

export function register(registration: Registration) {
  return respond((): User => {
    if(registration.email == "taken@ledger.test")
      throw new ApiError("An account with this email already exists.", "email");

    if(registration.password.length < 8)
      throw new ApiError("Use at least 8 characters.", "password");

    if(!CURRENCIES.some(currency => currency.code == registration.currency))
      throw new ApiError("Choose one of the currencies listed.", "currency");

    rememberOrganization({ isNew: true, currency: registration.currency, chartReviewed: false });

    return { email: registration.email, name: registration.name, organization: registration.organization, currency: registration.currency, verified: false };
  });
}

export function requestReset(_email: string) {
  return respond(() => undefined);
}

export function resetPassword(token: string, password: string) {
  return respond(() => {
    if(token == "expired")
      throw new ApiError("This reset link has expired.");

    if(password.length < 8)
      throw new ApiError("Use at least 8 characters.", "password");
  });
}

export function verifyEmail(token: string) {
  return respond(() => {
    if(token == "expired")
      throw new ApiError("This confirmation link has expired.");
  });
}

export function resendVerification(_email: string) {
  return respond(() => undefined);
}

// Whose organization the stub answers for: whether it's new, its currency, and whether its chart of
// accounts has been reviewed (an established one's has).
interface StubOrganization {
  isNew: boolean;
  currency: string;
  chartReviewed: boolean;
}

const ORGANIZATION_KEY = "ledger:stub-organization";

function rememberOrganization(organization: StubOrganization) {
  try {
    sessionStorage.setItem(ORGANIZATION_KEY, JSON.stringify(organization));
  } catch {
    // Without storage the stub answers for an established organization, in cedis.
  }
}

function rememberedOrganization(): StubOrganization {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(ORGANIZATION_KEY) ?? "null");

    if(typeof saved == "object" && saved != null && "isNew" in saved && "currency" in saved && typeof saved.isNew == "boolean" && typeof saved.currency == "string") {
      const chartReviewed = "chartReviewed" in saved && typeof saved.chartReviewed == "boolean" ? saved.chartReviewed : !saved.isNew;

      return { isNew: saved.isNew, currency: saved.currency, chartReviewed };
    }
  } catch {
    // Unreadable: as if nothing were saved.
  }

  return { isNew: false, currency: "GHS", chartReviewed: true };
}

export function dashboard(period: Period) {
  return respond((): Dashboard => {
    if(stub.failDashboard)
      throw new ApiError("The dashboard couldn't be loaded.");

    const { currency, reviewed, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const range = periodRange(period, SAMPLE_TODAY);
    // Cash and bank on a day: an account in another currency at the rate then (G7).
    const cash = (to: string) => accounts
      .filter(account => account.subType == "Cash and bank")
      .reduce((sum, account) => sum + accountTotals(books, account, to).base, 0);
    const income = (from: string, to: string) => -typeTotal(books, { type: "income", from, to });
    const expenses = (from: string, to: string) => typeTotal(books, { type: "expense", from, to });
    const profit = (from: string, to: string) => income(from, to) - expenses(from, to);
    const figure = (amount: number, previous: number): Figure => ({ amount, change: previous ? Math.round((amount - previous) / Math.abs(previous) * 1000) / 10 : null });
    const owed = (code: string) => Math.abs(typeTotal(books, { accounts: accounts.filter(account => account.code == code).map(account => account.id), to: SAMPLE_TODAY }));

    return {
      currency,
      figures: {
        cash: figure(cash(range.to), cash(range.previousTo)),
        income: figure(income(range.from, range.to), income(range.previousFrom, range.previousTo)),
        expenses: figure(expenses(range.from, range.to), expenses(range.previousFrom, range.previousTo)),
        profit: figure(profit(range.from, range.to), profit(range.previousFrom, range.previousTo)),
      },
      months: lastMonths(SAMPLE_TODAY, 6).map(({ month, from, to }) => ({ month, income: income(from, to), expenses: expenses(from, to) })),
      owed: { receivable: owed("1100"), payable: owed("2000") },
      recent: [...entries].sort(newestFirst).slice(0, 5).map(entry => summary(books, entry)),
      entryCount: entries.filter(entry => !entry.opening).length,
      openingEntered: entries.some(entry => entry.opening),
      chartReviewed: reviewed,
    };
  });
}

// The small-business template (G10), numbered by type (G2). A new organization starts from the same
// accounts, without the sample dollar account and the archived van.
const TEMPLATE: readonly (readonly [code: string, name: string, type: AccountType, subType: string, extra?: Partial<Account>])[] = [
  ["1000", "Cash on hand", "asset", "Cash and bank"],
  ["1010", "GCB current account", "asset", "Cash and bank", { description: "Main operating account. Card and transfer sales land here." }],
  ["1020", "MTN Mobile Money", "asset", "Cash and bank"],
  ["1030", "Ecobank USD account", "asset", "Cash and bank", { currency: "USD" }],
  ["1100", "Accounts receivable", "asset", "Receivables", { system: true }],
  ["1200", "Inventory", "asset", "Inventory"],
  ["1500", "Equipment", "asset", "Fixed assets"],
  ["1510", "Furniture and fittings", "asset", "Fixed assets", { description: "Shop counters, shelving and office furniture." }],
  ["1520", "Delivery van (sold)", "asset", "Fixed assets", { archived: true }],
  ["2000", "Accounts payable", "liability", "Payables", { system: true }],
  ["2100", "VAT payable", "liability", "Tax"],
  ["2110", "PAYE and SSNIT payable", "liability", "Tax"],
  ["2500", "Bank loan", "liability", "Loans"],
  ["3000", "Owner's equity", "equity", "Owner's equity"],
  ["3100", "Retained earnings", "equity", "Retained earnings", { system: true }],
  ["3900", "Opening balance equity", "equity", "Other equity", { system: true }],
  ["4000", "Sales", "income", "Operating income"],
  ["4100", "Service income", "income", "Operating income"],
  ["4900", "Other income", "income", "Other income"],
  ["5000", "Cost of goods sold", "expense", "Cost of sales"],
  ["6000", "Rent", "expense", "Operating expenses"],
  ["6010", "Salaries and wages", "expense", "Operating expenses"],
  ["6020", "Utilities", "expense", "Operating expenses"],
  ["6030", "Transport and fuel", "expense", "Operating expenses"],
  ["6040", "Telephone and internet", "expense", "Operating expenses"],
  ["6050", "Bank and mobile money fees", "expense", "Operating expenses"],
  ["6060", "Office supplies", "expense", "Operating expenses"],
  ["6070", "Repairs and maintenance", "expense", "Operating expenses"],
  ["6900", "Other expenses", "expense", "Other expenses"],
];

function chartOfAccounts(currency: string, isNew: boolean): Account[] {
  return TEMPLATE
    .filter(([, , , , extra]) => !isNew || (extra?.currency === undefined && !extra?.archived))
    .map(([code, name, type, subType, extra], index) => ({
      id: index + 1,
      code,
      name,
      type,
      subType,
      currency,
      balance: 0,
      baseBalance: 0,
      description: "",
      system: false,
      archived: false,
      hasEntries: false,
      ...extra,
    }));
}

// The sample year's entries (sample.ts), with their accounts found by code, numbered in date order.
function bookedEntries(accounts: readonly Account[]): Entry[] {
  const idOf = (code: string) => accounts.find(account => account.code == code)?.id ?? 0;

  return sampleEntries().map((sample, index) => {
    const id = index + 1;

    return {
      id,
      date: sample.date,
      reference: `JE-${String(id).padStart(4, "0")}`,
      description: sample.description,
      lines: sample.lines.map(([code, debit, credit, memo = ""]) => ({ accountId: idOf(code), memo, debit, credit })),
      rate: sample.rate,
      opening: sample.opening,
      recordedBy: sample.recordedBy,
      recordedAt: `${sample.date}T${String(8 + id % 9).padStart(2, "0")}:${String(id * 7 % 60).padStart(2, "0")}:00Z`,
      changedBy: null,
      changedAt: null,
    };
  });
}

// The session's books: the chart of accounts and the entries, built the first time they're asked for,
// and again when another organization signs in (one that's new or not, in another currency; reviewing
// the chart doesn't make it another).
let session: { organization: string; accounts: Account[]; entries: Entry[] } | null = null;

function sessionBooks() {
  const organization = rememberedOrganization();
  const key = JSON.stringify({ isNew: organization.isNew, currency: organization.currency });

  if(session?.organization != key) {
    const accounts = chartOfAccounts(organization.currency, organization.isNew);

    session = { organization: key, accounts, entries: organization.isNew ? [] : bookedEntries(accounts) };
  }

  return { currency: organization.currency, reviewed: organization.chartReviewed, accounts: session.accounts, entries: session.entries };
}

interface Books {
  accounts: readonly Account[];
  entries: readonly Entry[];
  base: string;
}

// A line's amount (debit minus credit) in the base currency: as it is, or at the entry's rate on an
// account in another currency (T4).
function baseAmount(books: Books, entry: Entry, line: EntryLine) {
  const account = books.accounts.find(one => one.id == line.accountId);
  const amount = line.debit - line.credit;

  return account && account.currency != books.base && entry.rate ? Math.round(amount * entry.rate) : amount;
}

// Debits minus credits, in the base currency, over the lines that match: on some accounts or of a type,
// from one date to another (each included, either open).
function typeTotal(books: Books, filter: { accounts?: readonly number[]; type?: AccountType; from?: string; to?: string }) {
  const types = new Map(books.accounts.map(account => [account.id, account.type]));
  let total = 0;

  for(const entry of books.entries) {
    if((filter.from && entry.date < filter.from) || (filter.to && entry.date > filter.to))
      continue;

    for(const line of entry.lines) {
      if(filter.accounts && !filter.accounts.includes(line.accountId))
        continue;

      if(filter.type && types.get(line.accountId) != filter.type)
        continue;

      total += baseAmount(books, entry, line);
    }
  }

  return total;
}

// The rate last used for a currency, on or before a date (D5): what a balance in it is worth in the base
// currency then. Null if it was never used.
function latestRate(books: Books, currency: string, to: string) {
  const ids = new Set(books.accounts.filter(account => account.currency == currency).map(account => account.id));
  let latest: Entry | null = null;

  for(const entry of books.entries) {
    if(entry.rate && entry.date <= to && entry.lines.some(line => ids.has(line.accountId)) && (!latest || newestFirst(entry, latest) < 0))
      latest = entry;
  }

  return latest?.rate ?? null;
}

// An account's debits minus credits up to a date, in its own currency and in the base one: an account in
// another currency is worth its balance at the latest rate (G7); without one, what it was recorded at.
function accountTotals(books: Books, account: Account, to: string) {
  let own = 0;
  let recorded = 0;
  let hasEntries = false;

  for(const entry of books.entries) {
    if(entry.date > to)
      continue;

    for(const line of entry.lines) {
      if(line.accountId != account.id)
        continue;

      hasEntries = true;
      own += line.debit - line.credit;
      recorded += baseAmount(books, entry, line);
    }
  }

  const rate = account.currency == books.base ? null : latestRate(books, account.currency, to);

  return { own, base: rate ? Math.round(own * rate) : recorded, hasEntries };
}

// Each account with its balances worked out from the entries (T12): in its own currency and in the base
// one, positive on its type's normal side (G8), and whether anything has been recorded on it.
function balanced(books: Books): Account[] {
  return books.accounts.map(account => {
    const sign = account.type == "asset" || account.type == "expense" ? 1 : -1;
    const { own, base, hasEntries } = accountTotals(books, account, "9999-12-31");

    return { ...account, balance: sign * own, baseBalance: sign * base, hasEntries };
  });
}

function newestFirst(a: Entry, b: Entry) {
  return b.date.localeCompare(a.date) || b.id - a.id;
}

// An entry as the dashboard lists it (D8): its main account (the biggest line that isn't cash or bank),
// and its total, negative when it took money out of cash and bank.
function summary(books: Books, entry: Entry): EntrySummary {
  const cashAndBank = new Set(books.accounts.filter(account => account.subType == "Cash and bank").map(account => account.id));
  const lines = entry.lines.map(line => ({ line, base: baseAmount(books, entry, line) }));
  const main = lines.filter(({ line }) => !cashAndBank.has(line.accountId)).sort((a, b) => Math.abs(b.base) - Math.abs(a.base))[0] ?? lines[0];
  const total = lines.reduce((sum, { base }) => sum + Math.max(base, 0), 0);
  const cash = lines.filter(({ line }) => cashAndBank.has(line.accountId)).reduce((sum, { base }) => sum + base, 0);

  return {
    id: entry.id,
    date: entry.date,
    reference: entry.reference,
    description: entry.description,
    account: books.accounts.find(account => account.id == main?.line.accountId)?.name ?? "",
    amount: cash < 0 ? -total : total,
  };
}

// A date as YYYY-MM-DD, and back, in UTC.
function isoDate(time: number) {
  return new Date(time).toISOString().slice(0, 10);
}

function dateParts(date: string) {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);

  return { year, month, day };
}

// The period up to `today` (D2: this month, quarter or year, the year starting in January), and the
// period before it of the same length: the same days of the month, quarter or year before.
function periodRange(period: Period, today: string) {
  const { year, month, day } = dateParts(today);
  const startMonth = period == "month" ? month : period == "quarter" ? Math.floor((month - 1) / 3) * 3 + 1 : 1;
  const from = Date.UTC(year, startMonth - 1, 1);
  const to = Date.UTC(year, month - 1, day);
  const back = period == "month" ? 1 : period == "quarter" ? 3 : 12;
  const previousFrom = Date.UTC(year, startMonth - 1 - back, 1);
  // As far into the period before, but not past its end.
  const previousTo = Math.min(previousFrom + (to - from), from - 24 * 60 * 60 * 1000);

  return { from: isoDate(from), to: isoDate(to), previousFrom: isoDate(previousFrom), previousTo: isoDate(previousTo) };
}

// The last `count` months up to `today`'s, oldest first, each with its first and last day.
function lastMonths(today: string, count: number) {
  const { year, month } = dateParts(today);

  return Array.from({ length: count }, (_, index) => {
    const start = Date.UTC(year, month - count + index, 1);
    const end = Date.UTC(year, month - count + index + 1, 0);

    return { month: isoDate(start).slice(0, 7), from: isoDate(start), to: isoDate(end) };
  });
}

export function accounts() {
  return respond((): ChartOfAccounts => {
    if(stub.failAccounts)
      throw new ApiError("The accounts couldn't be loaded.");

    const { currency, reviewed, accounts, entries } = sessionBooks();

    return { currency, reviewed, accounts: balanced({ accounts, entries, base: currency }) };
  });
}

// What a real API would refuse in an account (G2, G4, G5, G7), on the field it's about.
function checkAccount(input: AccountInput, accounts: readonly Account[], base: string, existing: Account | null) {
  const name = input.name.trim();
  const code = input.code?.trim() || null;
  const others = accounts.filter(account => account.id != existing?.id);

  if(!name)
    throw new ApiError("Enter the account's name.", "name");

  const sameName = others.find(account => account.name.toLowerCase() == name.toLowerCase());

  if(sameName)
    throw new ApiError(`There's already an account named ${sameName.name}.`, "name");

  const sameCode = code === null ? null : others.find(account => account.code == code);

  if(sameCode)
    throw new ApiError(`${code} is already the code of ${sameCode.name}.`, "code");

  if(!ACCOUNT_TYPES[input.type].subTypes.includes(input.subType))
    throw new ApiError("Choose one of the type's sub-types.", "subType");

  if(input.currency != base && !ACCOUNT_TYPES[input.type].foreignCurrency)
    throw new ApiError("Only asset and liability accounts can have their own currency.", "currency");

  if(!CURRENCIES.some(currency => currency.code == input.currency))
    throw new ApiError("Choose one of the currencies listed.", "currency");

  if(existing?.hasEntries && (existing.type != input.type || existing.subType != input.subType || existing.currency != input.currency))
    throw new ApiError("This account has entries, so its type, sub-type and currency can't change.");

  return { ...input, name, code, description: input.description.trim() };
}

export function createAccount(input: AccountInput) {
  return respond((): Account => {
    const { currency, accounts } = sessionBooks();
    const checked = checkAccount(input, accounts, currency, null);
    const account: Account = {
      ...checked,
      id: Math.max(0, ...accounts.map(one => one.id)) + 1,
      balance: 0,
      baseBalance: 0,
      system: false,
      archived: false,
      hasEntries: false,
    };

    accounts.push(account);

    return { ...account };
  });
}

// The account with `id` in the session's chart, for a change to it: where it's kept, and how it stands
// (its balances, and whether it has entries).
function sessionAccount(id: number) {
  const { currency, accounts, entries } = sessionBooks();
  const index = accounts.findIndex(account => account.id == id);
  const account = accounts[index];

  if(!account)
    throw new ApiError("This account no longer exists.");

  const books = { accounts, entries, base: currency };
  const standing = () => balanced(books).find(one => one.id == id) ?? account;

  return { accounts, account, books, index, standing };
}

export function updateAccount(id: number, input: AccountInput) {
  return respond((): Account => {
    const { accounts, account, books, index, standing } = sessionAccount(id);

    accounts[index] = { ...account, ...checkAccount(input, accounts, books.base, standing()) };

    return standing();
  });
}

// Hides an account from the list and from pickers; its entries stay in the history and reports (G5).
export function archiveAccount(id: number) {
  return respond((): Account => {
    const { accounts, account, index, standing } = sessionAccount(id);

    if(account.system)
      throw new ApiError("Ledger uses this account itself, so it can't be archived.");

    accounts[index] = { ...account, archived: true };

    return standing();
  });
}

export function restoreAccount(id: number) {
  return respond((): Account => {
    const { accounts, account, index, standing } = sessionAccount(id);

    accounts[index] = { ...account, archived: false };

    return standing();
  });
}

// Removes an account for good: only one with no entries (G5).
export function deleteAccount(id: number) {
  return respond((): void => {
    const { accounts, account, index, standing } = sessionAccount(id);

    if(account.system)
      throw new ApiError("Ledger uses this account itself, so it can't be deleted.");

    if(standing().hasEntries)
      throw new ApiError("This account has entries, so it can only be archived.");

    accounts.splice(index, 1);
  });
}

// The chart of accounts has been looked through (G10): the dashboard checklist's step is done.
export function markChartReviewed() {
  return respond((): void => {
    rememberOrganization({ ...rememberedOrganization(), chartReviewed: true });
  });
}

export function entries(filters: EntryFilters) {
  return respond((): EntryPage => {
    if(stub.failEntries)
      throw new ApiError("The entries couldn't be loaded.");

    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const search = filters.search.trim().toLowerCase();
    const matching = entries
      .filter(entry => (!filters.from || entry.date >= filters.from) && (!filters.to || entry.date <= filters.to))
      .filter(entry => filters.accountId == null || entry.lines.some(line => line.accountId == filters.accountId))
      .filter(entry => !search || entry.description.toLowerCase().includes(search) || entry.reference.toLowerCase().includes(search))
      .sort(newestFirst);
    const pages = Math.max(1, Math.ceil(matching.length / ENTRIES_PER_PAGE));
    const page = Math.min(Math.max(1, filters.page), pages);

    return {
      currency,
      rows: matching.slice((page - 1) * ENTRIES_PER_PAGE, page * ENTRIES_PER_PAGE).map(entry => ({
        id: entry.id,
        date: entry.date,
        reference: entry.reference,
        description: entry.description,
        accounts: [...new Set(entry.lines.map(line => accounts.find(account => account.id == line.accountId)?.name ?? ""))],
        amount: entry.lines.reduce((sum, line) => sum + Math.max(baseAmount(books, entry, line), 0), 0),
      })),
      total: matching.length,
      recorded: entries.length,
      page,
      pageSize: ENTRIES_PER_PAGE,
    };
  });
}

export function entry(id: number) {
  return respond((): EntryDetail | null => {
    if(stub.failEntries)
      throw new ApiError("The entry couldn't be loaded.");

    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const found = entries.find(one => one.id == id);

    if(!found)
      return null;

    const lines = found.lines.map(line => {
      const account = accounts.find(one => one.id == line.accountId);
      const base = baseAmount(books, found, line);

      return {
        account: account ? { id: account.id, code: account.code, name: account.name, currency: account.currency } : null,
        memo: line.memo,
        debit: line.debit,
        credit: line.credit,
        baseDebit: Math.max(base, 0),
        baseCredit: Math.max(-base, 0),
      };
    });

    return {
      currency,
      entry: { ...found, lines: found.lines.map(line => ({ ...line })) },
      lines,
      totals: { debit: lines.reduce((sum, line) => sum + line.baseDebit, 0), credit: lines.reduce((sum, line) => sum + line.baseCredit, 0) },
      rateCurrency: found.rate ? lines.find(line => line.account && line.account.currency != currency)?.account?.currency ?? null : null,
    };
  });
}

// Removes an entry for good (T5): its amounts come off every account it touched.
export function deleteEntry(id: number) {
  return respond((): void => {
    const { entries } = sessionBooks();
    const index = entries.findIndex(one => one.id == id);

    if(index < 0)
      throw new ApiError("This entry no longer exists.");

    entries.splice(index, 1);
  });
}

// Who's recording, as a real API knows from the session: the signed-in user the app keeps (C6).
function signedInName() {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem("mana:session") ?? "null");

    if(typeof saved == "object" && saved != null && "_user" in saved && typeof saved._user == "object" && saved._user != null && "name" in saved._user && typeof saved._user.name == "string")
      return saved._user.name;
  } catch {
    // Unreadable: nobody in particular.
  }

  return "You";
}

function nextReference(entries: readonly Entry[]) {
  const numbers = entries.map(entry => /^JE-(\d+)$/.exec(entry.reference)?.[1]).filter(number => number !== undefined).map(Number);

  return `JE-${String(Math.max(0, ...numbers) + 1).padStart(4, "0")}`;
}

export function entrySetup() {
  return respond((): EntrySetup => {
    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const others = [...new Set(accounts.map(account => account.currency).filter(code => code != currency))];
    const rates: Record<string, number> = {};

    for(const other of others) {
      const rate = latestRate(books, other, "9999-12-31");

      if(rate)
        rates[other] = rate;
    }

    return {
      currency,
      today: SAMPLE_TODAY,
      reference: nextReference(entries),
      booksStart: entries.find(entry => entry.opening)?.date ?? null,
      rates,
    };
  });
}

// What a real API would refuse in an entry (T1–T4, T10), on the field it's about: "description", "date",
// "reference", "lines" (a line's account or amounts, or too few lines), "rate" or "balance".
function checkEntry(input: EntryInput, books: Books, existing: Entry | null): Omit<Entry, "id" | "recordedBy" | "recordedAt" | "changedBy" | "changedAt"> {
  const description = input.description.trim();
  const reference = input.reference.trim();
  const opening = existing?.opening ?? false;
  const booksStart = books.entries.find(entry => entry.opening)?.date ?? null;

  if(!description)
    throw new ApiError("Describe what the entry is for.", "description");

  if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date)))
    throw new ApiError("Enter the entry's date.", "date");

  if(!opening && booksStart && input.date < booksStart)
    throw new ApiError(`Entries can't be dated before your books start (${booksStart}).`, "date");

  if(!reference)
    throw new ApiError("Enter a reference.", "reference");

  const clash = books.entries.find(entry => entry.reference.toLowerCase() == reference.toLowerCase() && entry.id != existing?.id);

  if(clash)
    throw new ApiError(`${clash.reference} is already used by “${clash.description}”.`, "reference");

  const lines = input.lines.filter(line => line.debit || line.credit || line.accountId);

  if(lines.length < 2)
    throw new ApiError("An entry needs at least two lines.", "lines");

  let other: string | null = null;

  for(const line of lines) {
    const account = books.accounts.find(one => one.id == line.accountId);
    const before = existing?.lines.some(old => old.accountId == line.accountId) ?? false;

    if(!account)
      throw new ApiError("Choose an account for each line.", "lines");

    if(account.archived && !before)
      throw new ApiError(`${account.name} is archived; restore it to record on it.`, "lines");

    if(!Number.isInteger(line.debit) || !Number.isInteger(line.credit) || line.debit < 0 || line.credit < 0 || (line.debit > 0) == (line.credit > 0))
      throw new ApiError("Each line needs a debit or a credit.", "lines");

    if(account.currency != books.base) {
      if(other && other != account.currency)
        throw new ApiError("An entry can have lines in one other currency at most.", "lines");

      other = account.currency;
    }
  }

  if(other && !(input.rate && input.rate > 0))
    throw new ApiError(`Enter the rate for ${other}.`, "rate");

  const rate = other ? input.rate : null;
  const entry = { date: input.date, reference, description, lines: lines.map(line => ({ accountId: line.accountId, memo: line.memo.trim(), debit: line.debit, credit: line.credit })), rate, opening };
  const balance = entry.lines.reduce((sum, line) => sum + baseAmount(books, { ...entry, id: 0, recordedBy: "", recordedAt: "", changedBy: null, changedAt: null }, line), 0);

  if(balance != 0)
    throw new ApiError(`Debits and credits differ by ${(Math.abs(balance) / 100).toFixed(2)}.`, "balance");

  return entry;
}

export function createEntry(input: EntryInput) {
  return respond((): Entry => {
    const { currency, accounts, entries } = sessionBooks();
    const checked = checkEntry(input, { accounts, entries, base: currency }, null);
    const entry: Entry = {
      ...checked,
      id: Math.max(0, ...entries.map(one => one.id)) + 1,
      recordedBy: signedInName(),
      recordedAt: new Date().toISOString(),
      changedBy: null,
      changedAt: null,
    };

    entries.push(entry);

    return { ...entry };
  });
}

export function updateEntry(id: number, input: EntryInput) {
  return respond((): Entry => {
    const { currency, accounts, entries } = sessionBooks();
    const index = entries.findIndex(one => one.id == id);
    const existing = entries[index];

    if(!existing)
      throw new ApiError("This entry no longer exists.");

    const entry: Entry = {
      ...existing,
      ...checkEntry(input, { accounts, entries, base: currency }, existing),
      changedBy: signedInName(),
      changedAt: new Date().toISOString(),
    };

    entries[index] = entry;

    return { ...entry };
  });
}

export function accountEntries(accountId: number, filters: Pick<EntryFilters, "from" | "to" | "page">) {
  return respond((): AccountEntryPage => {
    if(stub.failEntries)
      throw new ApiError("The account's entries couldn't be loaded.");

    const { accounts, entries } = sessionBooks();
    const account = accounts.find(one => one.id == accountId);

    if(!account)
      throw new ApiError("This account no longer exists.");

    const sign = account.type == "asset" || account.type == "expense" ? 1 : -1;
    let balance = 0;

    // Oldest first, to keep the balance running; then newest first, within the dates.
    const rows = [...entries].sort((a, b) => -newestFirst(a, b)).flatMap(entry => {
      const lines = entry.lines.filter(line => line.accountId == accountId);

      if(!lines.length)
        return [];

      const debit = lines.reduce((sum, line) => sum + line.debit, 0);
      const credit = lines.reduce((sum, line) => sum + line.credit, 0);

      balance += sign * (debit - credit);

      return [{ id: entry.id, date: entry.date, reference: entry.reference, description: entry.description, debit, credit, balance }];
    });
    const matching = rows.filter(row => (!filters.from || row.date >= filters.from) && (!filters.to || row.date <= filters.to)).reverse();
    const pages = Math.max(1, Math.ceil(matching.length / ENTRIES_PER_PAGE));
    const page = Math.min(Math.max(1, filters.page), pages);

    return {
      currency: account.currency,
      rows: matching.slice((page - 1) * ENTRIES_PER_PAGE, page * ENTRIES_PER_PAGE),
      total: matching.length,
      recorded: rows.length,
      page,
      pageSize: ENTRIES_PER_PAGE,
    };
  });
}

// The account the opening entry balances against (T9).
function openingEquity(accounts: readonly Account[]) {
  return accounts.find(account => account.code == "3900") ?? accounts.find(account => account.type == "equity" && account.system) ?? null;
}

export function openingBalances() {
  return respond((): OpeningBalances => {
    if(stub.failEntries)
      throw new ApiError("The opening balances couldn't be loaded.");

    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const opening = entries.find(entry => entry.opening) ?? null;
    const equity = openingEquity(accounts);
    const others = entries.filter(entry => !entry.opening).map(entry => entry.date).sort();
    const rates: Record<string, number> = {};

    for(const account of accounts) {
      if(account.currency != currency) {
        const rate = opening?.rate ?? latestRate(books, account.currency, "9999-12-31");

        if(rate)
          rates[account.currency] = rate;
      }
    }

    return {
      currency,
      booksStart: opening?.date ?? `${SAMPLE_TODAY.slice(0, 4)}-01-01`,
      entryId: opening?.id ?? null,
      earliestEntry: others[0] ?? null,
      rates,
      accounts: accounts
        .filter(account => account.type == "asset" || account.type == "liability" || account.type == "equity")
        .filter(account => account.id != equity?.id)
        .filter(account => !account.archived || opening?.lines.some(line => line.accountId == account.id))
        .map(account => {
          const sign = account.type == "asset" ? 1 : -1;
          const amount = opening?.lines.filter(line => line.accountId == account.id).reduce((sum, line) => sum + line.debit - line.credit, 0) ?? 0;

          return { id: account.id, code: account.code, name: account.name, type: account.type, currency: account.currency, amount: sign * amount };
        }),
    };
  });
}

// Keeps the opening balances as one entry (T9), dated the day the books start: an asset's balance as a
// debit, a liability's or equity's as a credit (a negative balance the other way), and the difference
// on Opening balance equity. It replaces the opening entry there was; balances of nothing remove it.
export function saveOpeningBalances(input: OpeningInput) {
  return respond((): Entry | null => {
    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const index = entries.findIndex(entry => entry.opening);
    const existing = entries[index] ?? null;
    const equity = openingEquity(accounts);
    const earliest = entries.filter(entry => !entry.opening).map(entry => entry.date).sort()[0];

    if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date)))
      throw new ApiError("Enter the day your books start.", "date");

    if(earliest && input.date > earliest)
      throw new ApiError(`Your first entry is dated ${earliest}, so the books can't start after that.`, "date");

    if(!equity)
      throw new ApiError("There's no Opening balance equity account to balance against.");

    const lines: EntryLine[] = [];
    let other: string | null = null;

    for(const { accountId, amount } of input.amounts) {
      const account = accounts.find(one => one.id == accountId);

      if(!amount)
        continue;

      if(!account || account.id == equity.id || !(account.type == "asset" || account.type == "liability" || account.type == "equity"))
        throw new ApiError("Opening balances are for balance-sheet accounts.", "amounts");

      if(!Number.isInteger(amount))
        throw new ApiError("Enter each balance like 1,250.50.", "amounts");

      if(account.currency != currency) {
        if(other && other != account.currency)
          throw new ApiError("Opening balances can be in one other currency at most.", "amounts");

        other = account.currency;
      }

      const debit = account.type == "asset" ? amount : -amount;

      lines.push({ accountId, memo: "", debit: Math.max(debit, 0), credit: Math.max(-debit, 0) });
    }

    const rate = other ? input.rates[other] ?? null : null;

    if(other && !(rate && rate > 0))
      throw new ApiError(`Enter the rate for ${other}.`, "rate");

    if(!lines.length) {
      if(index >= 0)
        entries.splice(index, 1);

      return null;
    }

    const draft: Entry = {
      id: existing?.id ?? Math.max(0, ...entries.map(one => one.id)) + 1,
      date: input.date,
      reference: existing?.reference ?? nextReference(entries),
      description: "Opening balances",
      lines,
      rate,
      opening: true,
      recordedBy: existing?.recordedBy ?? signedInName(),
      recordedAt: existing?.recordedAt ?? new Date().toISOString(),
      changedBy: existing ? signedInName() : null,
      changedAt: existing ? new Date().toISOString() : null,
    };
    const difference = lines.reduce((sum, line) => sum + baseAmount(books, draft, line), 0);

    if(difference)
      lines.push({ accountId: equity.id, memo: "The difference", debit: Math.max(-difference, 0), credit: Math.max(difference, 0) });

    if(existing)
      entries[index] = draft;
    else
      entries.unshift(draft);

    return { ...draft };
  });
}

