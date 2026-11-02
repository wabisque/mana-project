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
 *   dashboard       sample figures for the period, the last six months,
 *                   what's owed, and the latest entries — or, for a new
 *                   organization, nothing yet; fails while
 *                   stub.failDashboard is set
 *   accounts        the organization's chart of accounts: the small-business
 *                   template (G10), with sample balances for an established
 *                   organization and none for a new one; fails while
 *                   stub.failAccounts is set
 *   createAccount, updateAccount
 *                   check what they're given as a real API would (a name, a
 *                   unique name and code, a sub-type of the type, a currency
 *                   only for assets and liabilities, nothing locked changed
 *                   on an account with entries) and keep it for the session:
 *                   a reload starts from the template again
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
 */
import { ACCOUNT_TYPES } from "@/accounts";
import ApiError from "@/ApiError";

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

// What the dashboard shows, in the organization's base currency (D5) and its minor units: the period's
// figures (D4), the last six months, oldest first, whatever the period (D6), the balances of the
// Accounts receivable and Accounts payable accounts (D7), and the five latest entries, newest first,
// whoever recorded them (D8). For the first-run checklist (D9): how many entries the organization has,
// and whether its chart of accounts (started from a template) has been reviewed.
export interface Dashboard {
  currency: string;
  figures: Readonly<Record<"cash" | "income" | "expenses" | "profit", Figure>>;
  months: readonly MonthTotals[];
  owed: { receivable: number; payable: number };
  recent: readonly EntrySummary[];
  entryCount: number;
  chartReviewed: boolean;
}

const FIGURES: Readonly<Record<Period, Dashboard["figures"]>> = {
  month: {
    cash: { amount: 4231875, change: 6.2 },
    income: { amount: 2865000, change: 12.4 },
    expenses: { amount: 1941240, change: -3.1 },
    profit: { amount: 923760, change: 48.9 },
  },
  quarter: {
    cash: { amount: 4231875, change: 14.8 },
    income: { amount: 8124000, change: 8.7 },
    expenses: { amount: 6031890, change: 5.2 },
    profit: { amount: 2092110, change: 20.3 },
  },
  year: {
    cash: { amount: 4231875, change: 31.5 },
    income: { amount: 29746000, change: 18.2 },
    expenses: { amount: 23190465, change: 11.9 },
    profit: { amount: 6555535, change: 46.4 },
  },
};

const MONTHS: readonly MonthTotals[] = [
  { month: "2026-05", income: 2410000, expenses: 2034000 },
  { month: "2026-06", income: 2680000, expenses: 2195000 },
  { month: "2026-07", income: 2245000, expenses: 2301000 },
  { month: "2026-08", income: 2790000, expenses: 1987000 },
  { month: "2026-09", income: 2548000, expenses: 2003000 },
  { month: "2026-10", income: 2865000, expenses: 1941240 },
];

const RECENT: readonly EntrySummary[] = [
  { id: 142, date: "2026-10-31", reference: "JE-0142", description: "Sale to Accra Wholesale", account: "Sales", amount: 642000 },
  { id: 141, date: "2026-10-30", reference: "JE-0141", description: "Electricity, October", account: "Utilities", amount: -128540 },
  { id: 140, date: "2026-10-29", reference: "JE-0140", description: "Stock from Tema supplier", account: "Inventory", amount: -875000 },
  { id: 139, date: "2026-10-28", reference: "JE-0139", description: "Card sales, week 43", account: "Sales", amount: 391250 },
  { id: 138, date: "2026-10-27", reference: "JE-0138", description: "Staff wages, October", account: "Salaries", amount: -630000 },
];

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

const NEW_ORGANIZATION: Omit<Dashboard, "currency"> = {
  figures: {
    cash: { amount: 0, change: null },
    income: { amount: 0, change: null },
    expenses: { amount: 0, change: null },
    profit: { amount: 0, change: null },
  },
  months: MONTHS.map(({ month }) => ({ month, income: 0, expenses: 0 })),
  owed: { receivable: 0, payable: 0 },
  recent: [],
  entryCount: 0,
  chartReviewed: false,
};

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

    const organization = rememberedOrganization();

    if(organization.isNew)
      return { ...NEW_ORGANIZATION, currency: organization.currency, chartReviewed: organization.chartReviewed };

    return { currency: organization.currency, figures: FIGURES[period], months: MONTHS, owed: { receivable: 1842000, payable: 791550 }, recent: RECENT, entryCount: 142, chartReviewed: true };
  });
}

// The small-business template (G10), numbered by type (G2), with an established organization's
// balances: they balance (assets = liabilities + equity + income − expenses), and cash and bank,
// receivables and payables match the dashboard. A new organization starts from the same accounts with
// nothing recorded (and without the sample foreign and archived ones).
const TEMPLATE: readonly (readonly [code: string, name: string, type: AccountType, subType: string, baseBalance: number, extra?: Partial<Account>])[] = [
  ["1000", "Cash on hand", "asset", "Cash and bank", 215000],
  ["1010", "GCB current account", "asset", "Cash and bank", 2566875, { description: "Main operating account. Card and transfer sales land here." }],
  ["1020", "MTN Mobile Money", "asset", "Cash and bank", 850000],
  ["1030", "Ecobank USD account", "asset", "Cash and bank", 600000, { currency: "USD", balance: 50000 }],
  ["1100", "Accounts receivable", "asset", "Receivables", 1842000, { system: true }],
  ["1200", "Inventory", "asset", "Inventory", 3860000],
  ["1500", "Equipment", "asset", "Fixed assets", 6000000],
  ["1510", "Furniture and fittings", "asset", "Fixed assets", 420000, { description: "Shop counters, shelving and office furniture." }],
  ["1520", "Delivery van (sold)", "asset", "Fixed assets", 0, { archived: true }],
  ["2000", "Accounts payable", "liability", "Payables", 791550, { system: true }],
  ["2100", "VAT payable", "liability", "Tax", 312000],
  ["2110", "PAYE and SSNIT payable", "liability", "Tax", 186000],
  ["2500", "Bank loan", "liability", "Loans", 2000000],
  ["3000", "Owner's equity", "equity", "Owner's equity", 5000000],
  ["3100", "Retained earnings", "equity", "Retained earnings", 1508790, { system: true }],
  ["3900", "Opening balance equity", "equity", "Other equity", 0, { system: true }],
  ["4000", "Sales", "income", "Operating income", 26800000],
  ["4100", "Service income", "income", "Operating income", 2746000],
  ["4900", "Other income", "income", "Other income", 200000],
  ["5000", "Cost of goods sold", "expense", "Cost of sales", 14260000],
  ["6000", "Rent", "expense", "Operating expenses", 1800000],
  ["6010", "Salaries and wages", "expense", "Operating expenses", 4560000],
  ["6020", "Utilities", "expense", "Operating expenses", 1083465],
  ["6030", "Transport and fuel", "expense", "Operating expenses", 742000],
  ["6040", "Telephone and internet", "expense", "Operating expenses", 186000],
  ["6050", "Bank and mobile money fees", "expense", "Operating expenses", 98000],
  ["6060", "Office supplies", "expense", "Operating expenses", 121000],
  ["6070", "Repairs and maintenance", "expense", "Operating expenses", 240000],
  ["6900", "Other expenses", "expense", "Other expenses", 100000],
];

function chartOfAccounts(currency: string, isNew: boolean): Account[] {
  return TEMPLATE
    .filter(([, , , , , extra]) => !isNew || (extra?.currency === undefined && !extra?.archived))
    .map(([code, name, type, subType, baseBalance, extra], index) => {
      const account: Account = {
        id: index + 1,
        code,
        name,
        type,
        subType,
        currency,
        balance: baseBalance,
        baseBalance,
        description: "",
        system: false,
        archived: false,
        hasEntries: !isNew,
        ...extra,
      };

      return isNew ? { ...account, balance: 0, baseBalance: 0 } : account;
    });
}

// The session's chart of accounts: built from the template the first time it's asked for, and again
// when another organization signs in (one that's new or not, in another currency; reviewing the chart
// doesn't make it another).
let session: { organization: string; accounts: Account[] } | null = null;

function sessionAccounts() {
  const organization = rememberedOrganization();
  const key = JSON.stringify({ isNew: organization.isNew, currency: organization.currency });

  if(session?.organization != key)
    session = { organization: key, accounts: chartOfAccounts(organization.currency, organization.isNew) };

  return { currency: organization.currency, reviewed: organization.chartReviewed, accounts: session.accounts };
}

export function accounts() {
  return respond((): ChartOfAccounts => {
    if(stub.failAccounts)
      throw new ApiError("The accounts couldn't be loaded.");

    const { currency, reviewed, accounts } = sessionAccounts();

    return { currency, reviewed, accounts: accounts.map(account => ({ ...account })) };
  });
}

// What a real API would refuse in an account (G2, G4, G5, G7), on the field it's about.
function checkAccount(input: AccountInput, accounts: readonly Account[], base: string, existing: Account | null) {
  const name = input.name.trim();
  const code = input.code?.trim() || null;
  const others = accounts.filter(account => account !== existing);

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
    const { currency, accounts } = sessionAccounts();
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

export function updateAccount(id: number, input: AccountInput) {
  return respond((): Account => {
    const { currency, accounts } = sessionAccounts();
    const index = accounts.findIndex(account => account.id == id);
    const existing = accounts[index];

    if(!existing)
      throw new ApiError("This account no longer exists.");

    const account: Account = { ...existing, ...checkAccount(input, accounts, currency, existing) };

    accounts[index] = account;

    return { ...account };
  });
}

// The account with `id` in the session's chart, for a change to it.
function sessionAccount(id: number) {
  const { accounts } = sessionAccounts();
  const index = accounts.findIndex(account => account.id == id);
  const account = accounts[index];

  if(!account)
    throw new ApiError("This account no longer exists.");

  return { accounts, account, index };
}

// Hides an account from the list and from pickers; its entries stay in the history and reports (G5).
export function archiveAccount(id: number) {
  return respond((): Account => {
    const { accounts, account, index } = sessionAccount(id);

    if(account.system)
      throw new ApiError("Ledger uses this account itself, so it can't be archived.");

    const archived: Account = { ...account, archived: true };

    accounts[index] = archived;

    return { ...archived };
  });
}

export function restoreAccount(id: number) {
  return respond((): Account => {
    const { accounts, account, index } = sessionAccount(id);
    const restored: Account = { ...account, archived: false };

    accounts[index] = restored;

    return { ...restored };
  });
}

// Removes an account for good: only one with no entries (G5).
export function deleteAccount(id: number) {
  return respond((): void => {
    const { accounts, account, index } = sessionAccount(id);

    if(account.system)
      throw new ApiError("Ledger uses this account itself, so it can't be deleted.");

    if(account.hasEntries)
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

