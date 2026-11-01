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
 * A real API knows whose organization is asking from the session; the stub
 * remembers whether the last account to sign in or register is new, and its
 * currency, in sessionStorage, so a reload keeps it.
 */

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

// Switches for the stub, to see the pages' other states (D10).
export const stub = {
  failDashboard: false,
};

// Raised for an answer the page shows as it is (`message`), on the field it's about, if any.
export class ApiError extends Error {
  readonly field: string | null;

  constructor(message: string, field: string | null = null) {
    super(message);

    this.field = field;
  }
}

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

    rememberOrganization({ isNew: email.startsWith("new"), currency: "GHS" });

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

    rememberOrganization({ isNew: true, currency: registration.currency });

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

// Whose organization the stub answers for: whether it's new, and its currency.
interface StubOrganization {
  isNew: boolean;
  currency: string;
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

    if(typeof saved == "object" && saved != null && "isNew" in saved && "currency" in saved && typeof saved.isNew == "boolean" && typeof saved.currency == "string")
      return { isNew: saved.isNew, currency: saved.currency };
  } catch {
    // Unreadable: as if nothing were saved.
  }

  return { isNew: false, currency: "GHS" };
}

export function dashboard(period: Period) {
  return respond((): Dashboard => {
    if(stub.failDashboard)
      throw new ApiError("The dashboard couldn't be loaded.");

    const organization = rememberedOrganization();

    if(organization.isNew)
      return { ...NEW_ORGANIZATION, currency: organization.currency };

    return { currency: organization.currency, figures: FIGURES[period], months: MONTHS, owed: { receivable: 1842000, payable: 791550 }, recent: RECENT, entryCount: 142, chartReviewed: true };
  });
}
