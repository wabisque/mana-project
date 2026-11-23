/*
 * Stands in for Ledger's API until each of its calls exists there; those that
 * do have moved to their area's module over src/api/client.ts — signing in
 * and its kin (module A) to src/api/auth.ts. Who's signed in is the API's
 * now: adopt() makes the stub's world of people and organizations the API's
 * user's — their organizations, by the API's ids, with their role in each
 * (Mensah & Sons Trading with the sample books and a team, any other new) —
 * for the calls still here. signIn(), register(), me(), verifyEmail(),
 * resetPassword() and resendVerification() stay for the suites' fake API,
 * which answers as hex-project does through them, and for joining by
 * invitation (S9), a demo on the stub alone until Members leaves it.
 * Every call waits a moment, like a request would, then answers:
 *   signIn          only the password "password" works; an email starting
 *                   with "new" belongs to a new account: its email isn't
 *                   confirmed and its organization has nothing recorded.
 *                   Anyone else is in two organizations (S16): Mensah & Sons
 *                   Trading, with the sample books and a team, as its owner
 *                   (or as an admin, accountant or viewer, for an email
 *                   starting with that word), and Adjoa's Bakery, new, as an
 *                   accountant
 *   register        "taken@ledger.test" is already in use; a new account's
 *                   email isn't confirmed yet, and its organization is new,
 *                   in the currency chosen (one of CURRENCIES), and theirs
 *   switchOrganization
 *                   works in another of the user's organizations (S12)
 *   createOrganization
 *                   a new organization, which the user owns and works in
 *   me              the signed-in user, as the API has them now
 *   updateProfile   a name, and a new email, which waits for its link (S3):
 *                   "taken@ledger.test" is someone else's; verifyEmail
 *                   (any token but "expired") applies it
 *   resendEmailChange, cancelEmailChange
 *                   the pending email's link again, or no change after all
 *   changePassword  the current password is "password"; the new one needs
 *                   8 characters (A6)
 *   leaveOrganization
 *                   anyone but the owner leaves; one's only organization
 *                   can't be left
 *   organizationSettings, updateOrganization
 *                   its name, base currency (fixed once there are
 *                   transactions, D5) and fiscal year (S14), for its owner
 *                   and admins
 *   bookSettings, updateBooks
 *                   the reference prefix and next number (S8) and the lock
 *                   date (S7), for its owner and admins
 *   members         everyone in the organization and the invitations
 *                   waiting (S5, S9), for its owner and admins, who change
 *                   roles and remove people (changeRole, removeMember: never
 *                   the owner, and an admin never another admin), invite
 *                   (invite, resendInvitation, revokeInvitation); the owner
 *                   hands ownership to an admin (transferOwnership)
 *   invitation      an invitation by its token, for anyone (S9): it expires
 *                   after 7 days; acceptInvitation (signed in, with its
 *                   email) joins, declineInvitation turns it down. Someone
 *                   signed in is invited to Osei Pharmacy ("join-osei"; an
 *                   older one, "old-osei", has expired), and Efua Darko to
 *                   Mensah & Sons Trading ("join-mensah"). register() with
 *                   an invitation joins its organization instead of
 *                   starting one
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
 *   profitAndLoss, balanceSheet, trialBalance, generalLedger, cashFlow,
 *   vatSummary, ageing
 *                   the reports (P), worked out from the entries for a
 *                   period (a preset following the fiscal year, or custom)
 *                   or as at a day, with a column to compare (P3, P4):
 *                   accounts by type and sub-type, current year earnings
 *                   worked out (P9), and accounts in another currency at
 *                   the rate then, the difference an unrealised exchange
 *                   gain or loss (P10)
 *   contacts        the organization's customers and suppliers (K1), each
 *                   with what they owe and are owed; contact gives one with
 *                   their lines and ageing (P13); createContact,
 *                   updateContact, archiveContact, restoreContact and
 *                   deleteContact (only one no line names, K3) for anyone
 *                   who records. A line on Receivables or Payables names a
 *                   contact, and a charge its due date (K4)
 *   taxRates        the organization's tax rates (I3), VAT 20% the default;
 *                   createTaxRate, updateTaxRate, archiveTaxRate,
 *                   restoreTaxRate and deleteTaxRate for the owner and admins
 *   invoices        a page of the invoices (I11) by status, dates and a
 *                   search; fails while stub.failInvoices is set; invoice
 *                   gives one, with what's owed on it and its payments
 *   createInvoice, updateInvoice, deleteInvoice, issueInvoice, voidInvoice
 *                   a draft changes freely and isn't in the books; issuing
 *                   numbers it and makes its entry (I5, I8); an issued one
 *                   can be edited, its entry rewritten, or voided, its entry
 *                   taken out, while nothing's paid on it (I6)
 *   markSent, markNotSent
 *                   when an invoice went out to the customer (I10)
 *   documentParties who an invoice or credit note is from and to, as it's
 *                   printed (I9), for anyone in the organization
 *   recordPayment, removePayment
 *                   a payment on an invoice, settling it first (I7)
 *   paymentAccount  the account the latest payment recorded on a kind's
 *                   documents went into, for Record payment to start on
 *   creditNotes     a page of the credit notes (I1, I11) by status, dates
 *                   and a search; fails while stub.failCreditNotes is set;
 *                   creditNote gives one
 *   createCreditNote, voidCreditNote
 *                   a credit note made from an issued invoice, numbered and
 *                   in the books at once, settling the invoice first; voided,
 *                   its entry taken out
 * A real API knows who's asking, and in which organization, from the session;
 * the stub keeps its people and organizations (StubWorld) in sessionStorage,
 * so a reload keeps them. stub.start() starts it afresh.
 * An established organization's books are the sample year in sample.ts (an
 * opening entry, then about 260 entries to SAMPLE_TODAY); a new one's start
 * empty. Either way they're kept for the session, so what's recorded or
 * changed shows everywhere until a reload.
 */
import ApiError from "@/api/ApiError";
import { SAMPLE_CONTACTS, SAMPLE_TODAY, sampleYear } from "@/api/sample";
import type { SampleEntry } from "@/api/sample";
import { ACCOUNT_TYPE_ORDER, ACCOUNT_TYPES, CASH_FLOW_CLASSES, cashFlowBySubType, choosesCashFlow } from "@/shared/accounts";

// What a member of an organization may do (S5): the owner everything, an admin everything but ownership,
// an accountant the accounts and entries, a viewer nothing but read.
export type Role = "owner" | "admin" | "accountant" | "viewer";

// An organization the signed-in user belongs to (S6): its name, its base currency (D5), and their role in it.
export interface Membership {
  id: number;
  name: string;
  currency: string;
  role: Role;
}

// The signed-in user: who they are, a new email waiting to be confirmed (S3), the organizations they
// belong to, and the one they're working in (S12).
export interface User {
  email: string;
  name: string;
  verified: boolean;
  pendingEmail: string | null;
  organizationId: number;
  organizations: readonly Membership[];
}

// The base currencies an organization can choose at sign-up (D5), by ISO code.
export const CURRENCIES: readonly { code: string; name: string }[] = [
  { code: "GHS", name: "Ghanaian cedi" },
  { code: "NGN", name: "Nigerian naira" },
  { code: "USD", name: "US dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "Pound sterling" },
];

// Signing up (A1): with an invitation (S9), the account joins its organization instead of starting one, and
// its organization and currency aren't asked for. The password again, and the terms agreed to (A6, A7), for the
// API to check too.
export interface Registration {
  email: string;
  name: string;
  organization: string;
  currency: string;
  password: string;
  passwordConfirmation: string;
  terms: boolean;
  invitation?: string | null;
}

// Someone in the organization (S5): `you` is the signed-in user.
export interface Member {
  email: string;
  name: string;
  role: Role;
  you: boolean;
}

// An invitation waiting (S9): to an email, with a role, from someone, on a day; it expires 7 days later.
export interface Invitation {
  token: string;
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

// An invitation as /invite?token=… shows it (S9), to anyone with the link.
export interface InvitationDetails {
  token: string;
  email: string;
  role: Role;
  organization: string;
  invitedBy: string;
  expired: boolean;
}

// A new organization (S12): its name and base currency.
export interface NewOrganization {
  name: string;
  currency: string;
}

// What Profile changes (S13): your name, and an email, which waits for its link (S3).
export interface ProfileInput {
  name: string;
  email: string;
}

export interface PasswordInput {
  current: string;
  password: string;
}

// The organization as Settings › Organization shows it (S14): `fiscalYearStart` is the month the fiscal
// year starts in (1 for January, D2); once it has transactions, its base currency can't change (D5). Its
// address, phone, email, TIN and VAT registration number head its invoices and credit notes (I9); each
// may be empty.
export interface OrganizationSettings {
  name: string;
  currency: string;
  fiscalYearStart: number;
  address: string;
  phone: string;
  email: string;
  tin: string;
  vatNumber: string;
  hasTransactions: boolean;
}

export type OrganizationInput = Omit<OrganizationSettings, "hasTransactions">;

// Settings › Books (S7, S8): how journal references are made (the prefix, and the number the next entry
// gets), and invoices' and credit notes' numbers the same way (I8); the lock date (entries on or before it
// can't change; null for none), and the day the books start (the opening balances' date, T9), which it
// only shows.
export interface BookSettings {
  referencePrefix: string;
  nextReference: number;
  invoicePrefix: string;
  nextInvoice: number;
  creditNotePrefix: string;
  nextCreditNote: number;
  lockDate: string | null;
  booksStart: string | null;
}

export type BooksInput = Omit<BookSettings, "booksStart">;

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
  source: EntrySource | null;
}

// The document that made an entry, if one did: the entry is read-only, and changes through it. An
// invoice's or a bill's own entry (I5), or a payment recorded on one (I7), each with the document's id and
// number; or a credit note's (I1), with its own id and number and the document's it credits.
export type EntrySource =
  | { kind: "invoice"; id: number; number: string }
  | { kind: "bill"; id: number; number: string }
  | { kind: "payment"; id: number; number: string; on: InvoiceKind }
  | { kind: "credit"; id: number; number: string; invoiceId: number; invoiceNumber: string; on: InvoiceKind };

// A line on a Receivables or Payables account names its contact (K4), and a charge on it (a debit on
// Receivables, a credit on Payables) the day it's due; any other line has neither.
export interface EntryLine {
  accountId: number;
  memo: string;
  debit: number;
  credit: number;
  contactId: number | null;
  dueDate: string | null;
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
  lockDate: string | null;
  locked: boolean;
}

export interface EntryDetailLine {
  account: { id: number; code: string | null; name: string; currency: string } | null;
  contact: { id: number; name: string } | null;
  dueDate: string | null;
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

// What the journal form starts from: today, the next reference (from Books' prefix and next number, S8),
// the day the books start (the opening entry's date, if there is one), the lock date (S7), and the rate
// last used for each other currency (T4, T10).
export interface EntrySetup {
  currency: string;
  today: string;
  reference: string;
  booksStart: string | null;
  lockDate: string | null;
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
// for each other currency (the opening entry's, or the last one used); and the lock date (S7).
export interface OpeningBalances {
  currency: string;
  booksStart: string;
  entryId: number | null;
  earliestEntry: string | null;
  lockDate: string | null;
  rates: Readonly<Record<string, number>>;
  accounts: readonly OpeningAccount[];
}

// A Receivables or Payables account (`party`) has its balance split by who owes it, or whom it's owed
// (K6): each contact's amount, positive, and the day it's due; `amount` is their sum.
export interface OpeningAccount {
  id: number;
  code: string | null;
  name: string;
  type: AccountType;
  currency: string;
  amount: number;
  party: boolean;
  parties: readonly OpeningParty[];
}

export interface OpeningParty {
  contactId: number;
  amount: number;
  dueDate: string;
}

export interface OpeningInput {
  date: string;
  amounts: readonly { accountId: number; amount: number; parties: readonly OpeningParty[] }[];
  rates: Readonly<Record<string, number>>;
}

// What a report covers (P3): a preset period, following the fiscal year, or a custom one (`from`–`to`);
// or a day (`asAt`, today if null); and what it's compared with (P4): nothing, the period (or a month)
// before, or the same period (or day) last year.
export type ReportPeriod = "this-month" | "last-month" | "this-quarter" | "last-quarter" | "this-year" | "last-year" | "year-to-date" | "custom";
export type ReportCompare = "none" | "previous" | "year";

export interface RangeOptions {
  period: ReportPeriod;
  from: string | null;
  to: string | null;
  compare: ReportCompare;
}

export interface AsAtOptions {
  asAt: string | null;
  compare: ReportCompare;
}

// A report's column: the dates it covers (`from` null for a balance on a day), the first the one asked
// for, the second, if any, what it's compared with.
export interface ReportColumn {
  from: string | null;
  to: string;
}

// A statement's accounts (P5): by type (a section), then sub-type (a group), each account's amount in each
// column, positive on its type's normal side (G8), in the base currency's minor units, with totals. A row
// with no account (`accountId` null) is worked out: current year earnings, an unrealised exchange gain.
export interface StatementSection {
  label: string;
  groups: readonly StatementGroup[];
  totals: readonly number[];
}

export interface StatementGroup {
  label: string;
  rows: readonly StatementRow[];
  totals: readonly number[];
}

export interface StatementRow {
  accountId: number | null;
  code: string | null;
  name: string;
  amounts: readonly number[];
}

// Profit and loss for a period (P1): income, cost of sales, gross profit, expenses, net profit; and
// whether anything was recorded in it (P15).
export interface ProfitAndLoss {
  currency: string;
  columns: readonly ReportColumn[];
  income: StatementSection;
  costOfSales: StatementSection;
  expenses: StatementSection;
  grossProfit: readonly number[];
  netProfit: readonly number[];
  recorded: boolean;
}

// The balance sheet on a day (P1): assets, liabilities and equity (with current year earnings, P9), and
// liabilities and equity together, which equal the assets; whether anything was recorded by then.
export interface BalanceSheet {
  currency: string;
  columns: readonly ReportColumn[];
  assets: StatementSection;
  liabilities: StatementSection;
  equity: StatementSection;
  liabilitiesAndEquity: readonly number[];
  recorded: boolean;
}

// The trial balance on a day (P1): each account's balance as a debit or a credit in each column, in the
// base currency (an account in another currency at the rate then, P10). Income and expenses are since
// the fiscal year started; what came before is "Earlier years' earnings", and the unrealised exchange gain
// over the year a line of its own (rows with no account), so debits equal credits.
export interface TrialBalance {
  currency: string;
  columns: readonly ReportColumn[];
  rows: readonly TrialRow[];
  totals: { debit: readonly number[]; credit: readonly number[] };
  recorded: boolean;
}

export interface TrialRow {
  accountId: number | null;
  code: string | null;
  name: string;
  type: AccountType;
  subType: string;
  debit: readonly number[];
  credit: readonly number[];
}

// The general ledger for a period (P1): each account with a balance or lines in it (or just the one
// asked for), in code order — its balance before the period, every line in it, oldest first, with the
// balance after each, and its balance at the end, all in the account's own currency and on its type's
// normal side (G8). Income and expenses start from the fiscal year's start.
export interface GeneralLedger {
  currency: string;
  columns: readonly ReportColumn[];
  accounts: readonly LedgerAccount[];
  recorded: boolean;
}

export interface LedgerAccount {
  accountId: number;
  code: string | null;
  name: string;
  currency: string;
  opening: number;
  lines: readonly LedgerLine[];
  debit: number;
  credit: number;
  closing: number;
}

export interface LedgerLine {
  entryId: number;
  date: string;
  reference: string;
  description: string;
  memo: string;
  debit: number;
  credit: number;
  balance: number;
}

// The cash flow statement for a period (P11), the direct method: cash and bank at the start; what each
// account on the other side of the cash lines brought in or paid out, by its class (operating, investing,
// financing, P11), with each class's net; the net change; what exchange rates did to cash in another
// currency; and cash and bank at the end, which those add up to. Per column, in the base currency.
export interface CashFlow {
  currency: string;
  columns: readonly ReportColumn[];
  start: readonly number[];
  operating: CashFlowSection;
  investing: CashFlowSection;
  financing: CashFlowSection;
  netChange: readonly number[];
  exchange: readonly number[];
  end: readonly number[];
  recorded: boolean;
}

export interface CashFlowSection {
  rows: readonly StatementRow[];
  totals: readonly number[];
}

// The VAT summary for a period (P12): each account under the Tax sub-type, what it collected (its credits)
// and paid (its debits: input tax, and payments to the tax office), and the net to pay (negative, to
// reclaim), per column, in the base currency; and their totals.
export interface VatSummary {
  currency: string;
  columns: readonly ReportColumn[];
  rows: readonly VatRow[];
  totals: VatTotals;
  recorded: boolean;
}

export interface VatTotals {
  collected: readonly number[];
  paid: readonly number[];
  net: readonly number[];
}

export interface VatRow extends VatTotals {
  accountId: number;
  code: string | null;
  name: string;
}

// Aged receivables or payables as at a day (P13): each contact with something owed on that side, by how
// overdue (their payments settling their oldest charges first), in name order; the totals; and the side's
// accounts' balance on the day, which the totals agree with when every line names its contact (K4).
export type AgeingSide = "Receivables" | "Payables";

export interface AgeingReport {
  currency: string;
  side: AgeingSide;
  asAt: string;
  rows: readonly AgeingRow[];
  totals: Ageing;
  balance: number;
  recorded: boolean;
}

export interface AgeingRow {
  contactId: number;
  name: string;
  archived: boolean;
  ageing: Ageing;
}

// A customer, a supplier, or both (K1).
export type ContactKind = "customer" | "supplier" | "both";

// One contact (K1), with what they owe the organization on its Receivables accounts (`owes`) and what it
// owes them on its Payables accounts (`owed`), in the base currency's minor units; whether a line names
// them, so they can only be archived (K3). Their address and TIN are for the invoices made out to them (I9).
export interface Contact {
  id: number;
  name: string;
  kind: ContactKind;
  email: string;
  phone: string;
  address: string;
  tin: string;
  terms: number;
  notes: string;
  archived: boolean;
  owes: number;
  owed: number;
  hasLines: boolean;
}

// What the New and Edit contact pages send (K1).
export type ContactInput = Pick<Contact, "name" | "kind" | "email" | "phone" | "address" | "tin" | "terms" | "notes">;

export interface ContactList {
  currency: string;
  contacts: readonly Contact[];
}

// A tax rate (I3): its name; its percentage in hundredths of a percent (2000 is 20%, 250 is 2.5%), so sums
// stay exact; and the Tax account its tax goes to, so the VAT summary (P12) shows it (null for none: a
// rate of 0, like Exempt, needs none). One is the default for new lines. `usedOn` counts the invoice and
// bill lines that use it: once one does, its percentage is fixed and it can only be archived.
export interface TaxRate {
  id: number;
  name: string;
  rate: number;
  accountId: number | null;
  isDefault: boolean;
  archived: boolean;
  usedOn: number;
}

// What the New and Edit tax rate dialog sends (I3).
export type TaxRateInput = Pick<TaxRate, "name" | "rate" | "accountId" | "isDefault">;

// One line of an invoice or bill (I2): what it's for, its account (income on an invoice, expense or asset
// on a bill), how many at what price (in minor units), and its tax rate. Its amount is the quantity times
// the price, before tax or including it, as the document says.
export interface InvoiceLine {
  description: string;
  accountId: number;
  quantity: number;
  price: number;
  taxRateId: number;
}

// Where an invoice is (I6, I7): a draft isn't in the books; an issued one awaits payment, is part paid or
// paid, or is overdue — something owed past its due date; one whose credit notes credit all of it is
// credited (I1).
export type InvoiceStatus = "draft" | "issued" | "partPaid" | "paid" | "credited" | "overdue" | "void";

// The tax on an invoice for one of its rates.
export interface InvoiceTax {
  taxRateId: number;
  name: string;
  amount: number;
}

// Whether a document is an invoice the organization issues to a customer, or a bill a supplier sends it —
// a purchase invoice (I1). The two are worked out the same way, with the sides of the books turned round.
export type InvoiceKind = "invoice" | "bill";

// An invoice or a bill (I1–I8), with what it adds up to in the base currency's minor units: before tax, the
// tax by rate, the total, and what's still owed — to the organization on an invoice, by it on a bill. A
// draft invoice has no number and no entry; issuing gives it both. A bill has the supplier's own number
// from the start, and an entry once it's entered.
export interface Invoice {
  id: number;
  kind: InvoiceKind;
  number: string | null;
  contactId: number;
  contactName: string;
  date: string;
  dueDate: string;
  pricesIncludeTax: boolean;
  lines: readonly InvoiceLine[];
  notes: string;
  status: InvoiceStatus;
  net: number;
  taxes: readonly InvoiceTax[];
  total: number;
  owed: number;
  payments: readonly InvoicePayment[];
  // Its credit notes that aren't void (I1), and how much of each line's quantity they credit.
  credits: readonly InvoiceCredit[];
  credited: readonly number[];
  entryId: number | null;
  createdBy: string;
  issuedBy: string | null;
  issuedAt: string | null;
  // Who last changed it once issued, and when (I6).
  changedBy: string | null;
  changedAt: string | null;
  // Who voided it, and when (I6): its entry is out of the books, and its number isn't used again.
  voidedBy: string | null;
  voidedAt: string | null;
  // Who marked it as sent to the customer, and when (I10); a bill is never sent.
  sentBy: string | null;
  sentAt: string | null;
}

// Who a printed invoice or credit note is from and to (I9): the organization, with what invoices show
// from Settings › Organization, and the contact, with their address and TIN (amending K1); and the
// currency its amounts are in.
export interface DocumentParty {
  name: string;
  address: string;
  phone: string;
  email: string;
  tin: string;
  vatNumber: string;
}

export interface DocumentParties {
  currency: string;
  from: DocumentParty;
  to: DocumentParty;
}

// A payment recorded on an invoice (I7): its entry (and that entry's reference), when it was paid, how
// much, the cash or bank account it went into, its own reference (a transfer or MoMo ID), and who recorded it.
export interface InvoicePayment {
  entryId: number;
  entryReference: string;
  date: string;
  amount: number;
  accountId: number;
  accountName: string;
  reference: string;
  recordedBy: string;
}

// What Record payment sends (I7).
export type PaymentInput = Pick<InvoicePayment, "date" | "amount" | "accountId" | "reference">;

// What the invoice form sends (I2).
export type InvoiceInput = Pick<Invoice, "contactId" | "date" | "dueDate" | "pricesIncludeTax" | "lines" | "notes">;

// What the bill form sends: an invoice's, and the supplier's own number for it (I8).
export interface BillInput extends InvoiceInput {
  number: string;
}

// Which invoices the list shows (I11): all, drafts, those awaiting payment (issued with something owed,
// part paid too, not past due), overdue ones, paid ones, or voided ones.
export type InvoiceShow = "all" | "draft" | "awaiting" | "overdue" | "paid" | "void";

// What the list of invoices is filtered by (I11): which to show; dates included at both ends, either
// open; text in the number or the customer's name; and the page (from 1).
export interface InvoiceFilters {
  show: InvoiceShow;
  from: string | null;
  to: string | null;
  search: string;
  page: number;
}

// A page of invoices, newest first: how many match the dates and search for each Show (the tabs' counts),
// what's owed on every issued invoice and how much of it is overdue, how many invoices there are at all,
// and the stub's today, which due dates are counted from.
export interface InvoicePage {
  currency: string;
  rows: readonly Invoice[];
  total: number;
  counts: Readonly<Record<InvoiceShow, number>>;
  owed: number;
  overdue: number;
  recorded: number;
  page: number;
  pageSize: number;
  today: string;
}

// A line of a credit note (I1): the invoice's line it credits (by its place on the invoice) and how much
// of its quantity; its description, account, price and tax rate are that line's.
export interface CreditNoteLine extends InvoiceLine {
  line: number;
}

// Whether a credit note is in the books, or voided, its entry taken out.
export type CreditNoteStatus = "issued" | "void";

// A credit note (I1, I8), made from an issued invoice — or from a bill, a supplier's credit note: some or
// all of its lines' quantities at their prices and tax, with what that adds up to, as the document's does.
// It's in the books from the start, numbered from Books (or with the supplier's own number); its entry
// reverses the document's for those amounts.
export interface CreditNote {
  id: number;
  kind: InvoiceKind;
  number: string;
  invoiceId: number;
  invoiceNumber: string;
  contactId: number;
  contactName: string;
  date: string;
  reason: string;
  pricesIncludeTax: boolean;
  lines: readonly CreditNoteLine[];
  net: number;
  taxes: readonly InvoiceTax[];
  total: number;
  status: CreditNoteStatus;
  entryId: number | null;
  issuedBy: string;
  issuedAt: string;
  voidedBy: string | null;
  voidedAt: string | null;
}

// What Credit this invoice sends (I1): the day, why (printed on it), and how much of each line's quantity.
export interface CreditNoteInput {
  date: string;
  reason: string;
  lines: readonly { line: number; quantity: number }[];
}

// What crediting a bill sends: an invoice's credit, and the supplier's own number for their credit note.
export interface SupplierCreditNoteInput extends CreditNoteInput {
  number: string;
}

// One of an invoice's credit notes, as the invoice lists it.
export interface InvoiceCredit {
  id: number;
  number: string;
  date: string;
  total: number;
}

// Which credit notes the list shows: all, those in the books, or voided ones.
export type CreditNoteShow = "all" | "issued" | "void";

// What the list of credit notes is filtered by: which to show; dates included at both ends, either open;
// text in its number, its invoice's or the customer's name; and the page (from 1).
export interface CreditNoteFilters {
  show: CreditNoteShow;
  from: string | null;
  to: string | null;
  search: string;
  page: number;
}

// A page of credit notes, newest first, with how many match for each Show and how many there are at all.
export interface CreditNotePage {
  currency: string;
  rows: readonly CreditNote[];
  total: number;
  counts: Readonly<Record<CreditNoteShow, number>>;
  recorded: number;
  page: number;
  pageSize: number;
}

// What's owed, by how overdue on a date (P13): not yet due, 1–30, 31–60, 61–90 and over 90 days, and the
// total, in the base currency's minor units. Credit left over (paid more than charged) counts as not yet due.
export interface Ageing {
  notDue: number;
  upTo30: number;
  upTo60: number;
  upTo90: number;
  over90: number;
  total: number;
}

// One side of a contact (K2): what they owe on Receivables, or are owed on Payables, as at `today`; its
// ageing, and its lines, newest first, each a charge (with its due date) or a payment, and the balance after it.
export interface ContactSide {
  ageing: Ageing;
  lines: readonly ContactLine[];
}

export interface ContactLine {
  entryId: number;
  date: string;
  reference: string;
  description: string;
  account: string;
  dueDate: string | null;
  charged: number;
  paid: number;
  balance: number;
}

// A contact's page: the contact, today, and their receivable and payable sides — each shown for the kind
// they are, or when lines are on it.
export interface ContactDetail {
  currency: string;
  today: string;
  contact: Contact;
  receivable: ContactSide | null;
  payable: ContactSide | null;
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

// The five account types (G1); their sub-types are in src/shared/accounts.ts.
export type AccountType = "asset" | "liability" | "equity" | "income" | "expense";

// Where an account's cash goes in the cash flow statement (P11).
export type CashFlowClass = "operating" | "investing" | "financing";

// One account in the chart (G1–G8). `balance` is in the account's own currency, `baseBalance` in the
// organization's, both in minor units and positive on the type's normal side (G8). The system's own
// accounts can be renamed but not archived or deleted (G5); one with entries can only be archived, and
// its type, sub-type and currency are fixed (G4). `cashFlow` overrides the class its sub-type gives it in
// the cash flow statement (P11), or is null.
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
  cashFlow: CashFlowClass | null;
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
  cashFlow: CashFlowClass | null;
}

// The chart of accounts, and the organization's base currency.
// The organization's accounts, and whether the chart (started from a template) has been reviewed (G10).
export interface ChartOfAccounts {
  currency: string;
  reviewed: boolean;
  accounts: readonly Account[];
}

// Switches for the stub, to see the pages' other states (D10), and a way to start it afresh: for an
// organization that's new or established (the sample books), in a currency, with you in a role. `delay`
// is how long an answer takes, a server's round trip (tests shorten it); `pending`, how many answers are
// on their way (tests wait for none).
export const stub = {
  failAccounts: false,
  failDashboard: false,
  failEntries: false,
  failInvoices: false,
  failBills: false,
  failCreditNotes: false,
  delay: 600,
  pending: 0,
  start(options: { isNew?: boolean; currency?: string; role?: Role } = {}) {
    const person = savedPerson() ?? SAMPLE_PERSON;

    saveWorld(options.isNew
      ? newWorld({ ...person, verified: true }, "Your organization", options.currency ?? "GHS")
      : establishedWorld({ ...person, verified: true }, options.role ?? "owner", options.currency ?? "GHS"));
  },
};

function respond<TResult>(answer: () => TResult) {
  stub.pending++;

  return new Promise<TResult>((resolve, reject) => {
    setTimeout(() => {
      stub.pending--;

      try {
        resolve(answer());
      } catch(error) {
        reject(error);
      }
    }, stub.delay);
  });
}

export function signIn(email: string, password: string) {
  return respond((): User => {
    if(password != "password")
      throw new ApiError("Wrong email or password.");

    const name = email.split("@")[0] ?? email;
    const role = SIGN_IN_ROLES.find(one => email.startsWith(one)) ?? "owner";

    saveWorld(email.startsWith("new")
      ? newWorld({ email, name, verified: false }, "Your organization", "GHS")
      : establishedWorld({ email, name, verified: true }, role, "GHS"));

    return userOf(world());
  });
}

export function register(registration: Registration) {
  return respond((): User => {
    if(registration.email == "taken@ledger.test")
      throw new ApiError("An account with this email already exists.", "email");

    if(registration.password.length < 8)
      throw new ApiError("Use at least 8 characters.", "password");

    // With an invitation: its organization, with its role, and nothing of their own. The link proved the email.
    if(registration.invitation) {
      const { organization, invitation } = findInvitation(world(), registration.invitation);

      if(invitation.email != registration.email.trim().toLowerCase())
        throw new ApiError(`This invitation is for ${invitation.email}.`, "email");

      if(invitationExpired(invitation))
        throw new ApiError("This invitation has expired.");

      const person = { email: invitation.email, name: registration.name.trim() };

      organization.invitations = organization.invitations.filter(one => one.token != invitation.token);
      organization.members.push({ ...person, role: invitation.role });
      saveWorld({ user: { ...person, verified: true, pendingEmail: null }, currentId: organization.id, organizations: [organization] });

      return userOf(world());
    }

    if(!CURRENCIES.some(currency => currency.code == registration.currency))
      throw new ApiError("Choose one of the currencies listed.", "currency");

    saveWorld(newWorld({ email: registration.email, name: registration.name, verified: false }, registration.organization, registration.currency));

    return userOf(world());
  });
}

export function resetPassword(token: string, password: string) {
  return respond(() => {
    if(token == "expired")
      throw new ApiError("This reset link has expired.");

    if(password.length < 8)
      throw new ApiError("Use at least 8 characters.", "password");
  });
}

// Confirms an email from its link: the account's own, or a new one waiting (S3), which becomes the email.
export function verifyEmail(token: string) {
  return respond(() => {
    if(token == "expired")
      throw new ApiError("This confirmation link has expired.");

    changeWorld(current => {
      const { pendingEmail } = current.user;

      if(pendingEmail)
        renamePerson(current, { email: pendingEmail });

      current.user.verified = true;
      current.user.pendingEmail = null;
    });
  });
}

export function resendVerification(_email: string) {
  return respond(() => undefined);
}

// The signed-in user as the API has them now.
export function me() {
  return respond(() => userOf(world()));
}

// Your name, and a new email, which only becomes yours once its link is opened (S3): until then the old one
// signs in, and `pendingEmail` says what's waiting.
export function updateProfile(input: ProfileInput) {
  return respond((): User => {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();

    if(!name)
      throw new ApiError("Enter your name.", "name");

    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new ApiError("Enter an email address, like ama@example.com.", "email");

    if(email == "taken@ledger.test")
      throw new ApiError("Another account uses this email.", "email");

    const next = changeWorld(current => {
      renamePerson(current, { name });

      if(email != current.user.email)
        current.user.pendingEmail = email;
    });

    return userOf(next);
  });
}

export function resendEmailChange() {
  return respond(() => {
    if(!world().user.pendingEmail)
      throw new ApiError("There's no new email waiting.");
  });
}

export function cancelEmailChange() {
  return respond((): User => userOf(changeWorld(current => {
    current.user.pendingEmail = null;
  })));
}

export function changePassword(input: PasswordInput) {
  return respond(() => {
    if(input.current != "password")
      throw new ApiError("That isn't your current password.", "current");

    if(input.password.length < 8)
      throw new ApiError("Use at least 8 characters.", "password");

    if(input.password == input.current)
      throw new ApiError("Choose a password you aren't using now.", "password");
  });
}

// Leaves an organization (S10): anyone but its owner, who'd transfer ownership first. Leaving the one you
// work in moves you to another; your only one can't be left.
export function leaveOrganization(id: number) {
  return respond((): User => userOf(changeWorld(current => {
    const organization = current.organizations.find(one => one.id == id);
    const membership = organization?.members.find(member => member.email == current.user.email);

    if(!organization || !membership)
      throw new ApiError("You're not a member of that organization.");

    if(membership.role == "owner")
      throw new ApiError(`You own ${organization.name}: transfer ownership to an admin before you leave.`);

    const first = current.organizations.find(one => one.id != id && isMember(one, current.user.email));

    if(!first)
      throw new ApiError(`${organization.name} is your only organization, so you can't leave it.`);

    organization.members = organization.members.filter(member => member != membership);

    if(current.currentId == id)
      current.currentId = first.id;
  })));
}

export function organizationSettings() {
  return respond((): OrganizationSettings => {
    const organization = currentOrganization();

    requireRole(organization, ["owner", "admin"]);

    const { name, currency, fiscalYearStart, address, phone, email, tin, vatNumber } = organization;

    return { name, currency, fiscalYearStart, address, phone, email, tin, vatNumber, hasTransactions: sessionBooks().entries.length > 0 };
  });
}

// A TIN or VAT registration number as tax documents write it: letters, digits and hyphens (C0001234567, or
// a Ghana Card's GHA-123456789-0), once it's trimmed and in capitals.
function isTaxNumber(text: string) {
  return /^[A-Z0-9-]+$/.test(text);
}

export function updateOrganization(input: OrganizationInput) {
  return respond((): User => {
    const name = input.name.trim();
    const email = input.email.trim();
    const tin = input.tin.trim().toUpperCase();
    const vatNumber = input.vatNumber.trim().toUpperCase();

    if(!name)
      throw new ApiError("Enter the organization's name.", "name");

    if(!CURRENCIES.some(currency => currency.code == input.currency))
      throw new ApiError("Choose one of the currencies listed.", "currency");

    if(!Number.isInteger(input.fiscalYearStart) || input.fiscalYearStart < 1 || input.fiscalYearStart > 12)
      throw new ApiError("Choose a month.", "fiscalYearStart");

    if(email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
      throw new ApiError("Enter an email like name@company.com.", "email");

    if(tin && !isTaxNumber(tin))
      throw new ApiError("Enter the TIN as on your tax documents, e.g. C0001234567 or GHA-123456789-0.", "tin");

    if(vatNumber && !isTaxNumber(vatNumber))
      throw new ApiError("Enter the VAT registration number as GRA gave it: letters, digits and hyphens.", "vatNumber");

    return userOf(changeWorld(current => {
      const organization = currentOrganization(current);

      requireRole(organization, ["owner", "admin"], current);

      if(input.currency != organization.currency && sessionBooks().entries.length)
        throw new ApiError("The base currency can't change now that the organization has transactions.", "currency");

      organization.name = name;
      organization.currency = input.currency;
      organization.fiscalYearStart = input.fiscalYearStart;
      organization.address = input.address.trim();
      organization.phone = input.phone.trim();
      organization.email = email;
      organization.tin = tin;
      organization.vatNumber = vatNumber;
    }));
  });
}

export function bookSettings() {
  return respond((): BookSettings => {
    const organization = currentOrganization();

    requireRole(organization, ["owner", "admin"]);

    return booksOf(organization);
  });
}

// The prefix: letters, digits and dashes, 1 to 8 of them. The next number: a whole number from 1, whose
// reference no entry has. The lock date: a day, not after today.
// A prefix for references and numbers (S8, I8): 1 to 8 letters, digits or dashes.
function isPrefix(text: string) {
  return /^[A-Za-z0-9-]{1,8}$/.test(text);
}

function isNextNumber(number: number) {
  return Number.isInteger(number) && number >= 1;
}

export function updateBooks(input: BooksInput) {
  return respond((): BookSettings => {
    requireRole(currentOrganization(), ["owner", "admin"]);

    const prefix = input.referencePrefix.trim();
    const invoicePrefix = input.invoicePrefix.trim();
    const creditNotePrefix = input.creditNotePrefix.trim();

    if(!isPrefix(prefix))
      throw new ApiError("Use 1 to 8 letters, digits or dashes.", "referencePrefix");

    if(!isNextNumber(input.nextReference))
      throw new ApiError("Enter a whole number from 1.", "nextReference");

    // An invoice's entry takes the invoice's number as its reference (I5), so each kind has a prefix of its own.
    if(!isPrefix(invoicePrefix))
      throw new ApiError("Use 1 to 8 letters, digits or dashes.", "invoicePrefix");

    if(invoicePrefix.toUpperCase() == prefix.toUpperCase())
      throw new ApiError("Use a prefix of its own, not journal entries'.", "invoicePrefix");

    if(!isNextNumber(input.nextInvoice))
      throw new ApiError("Enter a whole number from 1.", "nextInvoice");

    if(!isPrefix(creditNotePrefix))
      throw new ApiError("Use 1 to 8 letters, digits or dashes.", "creditNotePrefix");

    if(creditNotePrefix.toUpperCase() == prefix.toUpperCase() || creditNotePrefix.toUpperCase() == invoicePrefix.toUpperCase())
      throw new ApiError("Use a prefix of its own, not journal entries' or invoices'.", "creditNotePrefix");

    if(!isNextNumber(input.nextCreditNote))
      throw new ApiError("Enter a whole number from 1.", "nextCreditNote");

    const reference = `${prefix}${String(input.nextReference).padStart(4, "0")}`;

    if(sessionBooks().entries.some(entry => entry.reference == reference))
      throw new ApiError(`${reference} is already an entry's reference.`, "nextReference");

    const invoiceNumber = `${invoicePrefix}${String(input.nextInvoice).padStart(4, "0")}`;

    if(sessionBooks().invoices.some(invoice => invoice.kind == "invoice" && invoice.number?.toLowerCase() == invoiceNumber.toLowerCase()))
      throw new ApiError(`${invoiceNumber} is already an invoice's number.`, "nextInvoice");

    const creditNumber = `${creditNotePrefix}${String(input.nextCreditNote).padStart(4, "0")}`;

    if(sessionBooks().creditNotes.some(note => note.kind == "invoice" && note.number.toLowerCase() == creditNumber.toLowerCase()))
      throw new ApiError(`${creditNumber} is already a credit note's number.`, "nextCreditNote");

    if(input.lockDate !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(input.lockDate) || input.lockDate > SAMPLE_TODAY))
      throw new ApiError("Choose a day that isn't after today.", "lockDate");

    const next = changeWorld(current => {
      const changing = currentOrganization(current);

      requireRole(changing, ["owner", "admin"], current);

      changing.referencePrefix = prefix;
      changing.nextReference = input.nextReference;
      changing.invoicePrefix = invoicePrefix;
      changing.nextInvoice = input.nextInvoice;
      changing.creditNotePrefix = creditNotePrefix;
      changing.nextCreditNote = input.nextCreditNote;
      changing.lockDate = input.lockDate;
    });

    return booksOf(currentOrganization(next));
  });
}

export function members() {
  return respond((): MemberList => {
    const from = world();
    const organization = currentOrganization(from);

    requireRole(organization, ["owner", "admin"], from);

    return memberList(organization, from);
  });
}

// A member's new role (S10): never the owner's (that's transferring ownership), nor your own; an admin
// doesn't change another admin's.
export function changeRole(email: string, role: Role) {
  return respond((): MemberList => {
    if(role == "owner")
      throw new ApiError("Ownership is transferred, not given as a role.");

    const next = changeWorld(current => {
      const member = manageable(current, email);

      member.role = role;
    });

    return memberList(currentOrganization(next), next);
  });
}

// Takes someone out of the organization (S10), on the same terms as changing their role. What they
// recorded stays, with their name.
export function removeMember(email: string) {
  return respond((): MemberList => {
    const next = changeWorld(current => {
      const member = manageable(current, email);
      const organization = currentOrganization(current);

      organization.members = organization.members.filter(one => one != member);
    });

    return memberList(currentOrganization(next), next);
  });
}

// The owner hands ownership to an admin (S10), and becomes an admin.
export function transferOwnership(email: string) {
  return respond((): User => userOf(changeWorld(current => {
    const organization = currentOrganization(current);

    requireRole(organization, ["owner"], current);

    const member = organization.members.find(one => one.email == email);
    const you = organization.members.find(one => one.email == current.user.email);

    if(!member || member.role != "admin" || !you)
      throw new ApiError("Ownership can only go to an admin.");

    member.role = "owner";
    you.role = "admin";
  })));
}

// Invites an email with a role (S9): not someone who's in already, or invited already.
export function invite(input: InvitationInput) {
  return respond((): MemberList => {
    const email = input.email.trim().toLowerCase();

    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new ApiError("Enter an email address, like kofi@example.com.", "email");

    if(input.role == "owner")
      throw new ApiError("Choose admin, accountant or viewer.", "role");

    const next = changeWorld(current => {
      const organization = currentOrganization(current);

      requireRole(organization, ["owner", "admin"], current);

      const member = organization.members.find(one => one.email == email);

      if(member)
        throw new ApiError(`${member.name} is already in ${organization.name}.`, "email");

      if(organization.invitations.some(one => one.email == email))
        throw new ApiError("This email has been invited already: resend that invitation instead.", "email");

      organization.invitations.push({ token: `invite-${Date.now().toString(36)}-${organization.invitations.length}`, email, role: input.role, invitedBy: current.user.name, sentAt: SAMPLE_TODAY });
    });

    return memberList(currentOrganization(next), next);
  });
}

// Sends an invitation again, for another 7 days.
export function resendInvitation(token: string) {
  return respond((): MemberList => {
    const next = changeWorld(current => {
      const organization = currentOrganization(current);

      requireRole(organization, ["owner", "admin"], current);

      const invitation = organization.invitations.find(one => one.token == token);

      if(!invitation)
        throw new ApiError("That invitation isn't waiting any more.");

      invitation.sentAt = SAMPLE_TODAY;
    });

    return memberList(currentOrganization(next), next);
  });
}

export function revokeInvitation(token: string) {
  return respond((): MemberList => {
    const next = changeWorld(current => {
      const organization = currentOrganization(current);

      requireRole(organization, ["owner", "admin"], current);
      organization.invitations = organization.invitations.filter(one => one.token != token);
    });

    return memberList(currentOrganization(next), next);
  });
}

// An invitation by its token, for anyone with the link.
export function invitation(token: string) {
  return respond((): InvitationDetails => {
    const { organization, invitation: found } = findInvitation(world(), token);
    const { email, role, invitedBy } = found;

    return { token, email, role, organization: organization.name, invitedBy, expired: invitationExpired(found) };
  });
}

// Accepts an invitation (S9): signed in, with its email. Its organization joins the account, with its
// role, and becomes the one you work in.
export function acceptInvitation(token: string) {
  return respond((): User => userOf(changeWorld(current => {
    const { organization, invitation: found } = findInvitation(current, token);

    if(found.email != current.user.email)
      throw new ApiError(`This invitation is for ${found.email}.`);

    if(invitationExpired(found))
      throw new ApiError("This invitation has expired.");

    organization.invitations = organization.invitations.filter(one => one != found);

    if(!isMember(organization, found.email))
      organization.members.push({ email: found.email, name: current.user.name, role: found.role });

    current.currentId = organization.id;
  })));
}

export function declineInvitation(token: string) {
  return respond(() => {
    changeWorld(current => {
      const { organization, invitation: found } = findInvitation(current, token);

      if(found.email != current.user.email)
        throw new ApiError(`This invitation is for ${found.email}.`);

      organization.invitations = organization.invitations.filter(one => one != found);
    });
  });
}

function memberList(organization: StubOrganization, from: StubWorld): MemberList {
  return {
    members: organization.members.map(member => ({ ...member, you: member.email == from.user.email })),
    invitations: organization.invitations.map(one => ({ ...one, expiresAt: addDays(one.sentAt, INVITATION_DAYS) })),
  };
}

// A member the signed-in user may change or remove (S10): the owner and admins may, but never the owner,
// nor themselves; an admin never another admin.
function manageable(from: StubWorld, email: string) {
  const organization = currentOrganization(from);

  requireRole(organization, ["owner", "admin"], from);

  const you = organization.members.find(one => one.email == from.user.email);
  const member = organization.members.find(one => one.email == email);

  if(!member)
    throw new ApiError("They're not in the organization any more.");

  if(member.role == "owner")
    throw new ApiError("The owner's role can't change: they'd transfer ownership.");

  if(member.email == from.user.email)
    throw new ApiError("You can't change your own role.");

  if(you?.role == "admin" && member.role == "admin")
    throw new ApiError("Only the owner can change or remove an admin.");

  return member;
}

function findInvitation(from: StubWorld, token: string) {
  for(const organization of from.organizations) {
    const invitation = organization.invitations.find(one => one.token == token);

    if(invitation)
      return { organization, invitation };
  }

  throw new ApiError("This invitation isn't valid: it may have been revoked or used.");
}

function invitationExpired(invitation: StubInvitation) {
  return addDays(invitation.sentAt, INVITATION_DAYS) < SAMPLE_TODAY;
}

function isMember(organization: StubOrganization, email: string) {
  return organization.members.some(member => member.email == email);
}

// The day `days` after `date` ("2026-10-31").
function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// The numbers used with a prefix: "JE-0042" is 42 with "JE-"; anything else counts as 0.
function numbersWith(prefix: string, used: readonly string[]) {
  return used.map(text => text.startsWith(prefix) ? Number(text.slice(prefix.length)) : 0).filter(Number.isInteger);
}

// What Settings › Books shows: the next reference, invoice and credit note are each the one set, or the
// one after the highest used.
function booksOf(organization: StubOrganization): BookSettings {
  const { entries, invoices, creditNotes } = sessionBooks();
  const used = numbersWith(organization.referencePrefix, entries.map(entry => entry.reference));
  // Suppliers' numbers on bills and their credit notes are theirs, not ours.
  const invoiced = numbersWith(organization.invoicePrefix, invoices.flatMap(invoice => invoice.kind == "invoice" && invoice.number ? [invoice.number] : []));
  const credited = numbersWith(organization.creditNotePrefix, creditNotes.flatMap(note => note.kind == "invoice" ? [note.number] : []));

  return {
    referencePrefix: organization.referencePrefix,
    nextReference: organization.nextReference ?? Math.max(0, ...used) + 1,
    invoicePrefix: organization.invoicePrefix,
    nextInvoice: organization.nextInvoice ?? Math.max(0, ...invoiced) + 1,
    creditNotePrefix: organization.creditNotePrefix,
    nextCreditNote: organization.nextCreditNote ?? Math.max(0, ...credited) + 1,
    lockDate: organization.lockDate,
    booksStart: entries.find(entry => entry.opening)?.date ?? null,
  };
}

// What only some roles may do (S5): anyone else is refused, as a real API would.
function requireRole(organization: StubOrganization, roles: readonly Role[], from: StubWorld = world()) {
  const role = organization.members.find(member => member.email == from.user.email)?.role;

  if(role && roles.includes(role))
    return;

  if(roles.includes("accountant"))
    throw new ApiError("Viewers can't change the books. The owner or an admin can give you another role.");

  throw new ApiError(roles.includes("admin") ? "Only the organization's owner or an admin can do this." : "Only the organization's owner can do this.");
}

// Who records and changes the books (S5): everyone but viewers.
const RECORDERS: readonly Role[] = ["owner", "admin", "accountant"];

function requireRecorder() {
  requireRole(currentOrganization(), RECORDERS);
}

// Whether a day is in the locked period (S7): on or before the lock date.
function isLocked(date: string, lockDate: string | null = currentOrganization().lockDate) {
  return lockDate != null && date <= lockDate;
}

// Refuses an entry a document made (I5, I7) from changing or going here: it changes through the document.
function requireNoSource(entry: Entry) {
  if(entry.source?.kind == "invoice")
    throw new ApiError(`Invoice ${entry.source.number} made this entry: change it there.`);

  if(entry.source?.kind == "bill")
    throw new ApiError(`Bill ${entry.source.number} made this entry: change it there.`);

  if(entry.source?.kind == "payment")
    throw new ApiError(`This is a payment on ${entry.source.on} ${entry.source.number}: remove it there.`);

  if(entry.source?.kind == "credit")
    throw new ApiError(`Credit note ${entry.source.number} made this entry: void it there.`);
}

// Refuses an entry already in the locked period (S7) from changing or going.
function requireUnlocked(entry: Entry, doing: string) {
  const { lockDate } = currentOrganization();

  if(isLocked(entry.date, lockDate))
    throw new ApiError(`The books are locked up to ${lockDate}, so this entry can't be ${doing}.`);
}

// The reference the next entry is offered (S8): the prefix, and the next number as Books shows it.
function suggestedReference(organization: StubOrganization) {
  return `${organization.referencePrefix}${String(booksOf(organization).nextReference).padStart(4, "0")}`;
}

// After an entry is recorded with the prefix and a number at or past the next one set in Books, the next
// one moves past it (S8). With none set, the next follows the highest used anyway.
function advanceReference(reference: string) {
  changeWorld(current => {
    const organization = currentOrganization(current);
    const { referencePrefix, nextReference } = organization;
    const number = reference.startsWith(referencePrefix) ? Number(reference.slice(referencePrefix.length)) : Number.NaN;

    if(nextReference != null && Number.isInteger(number) && number >= nextReference)
      organization.nextReference = number + 1;
  });
}

// The signed-in person's new name or email, in every organization they're in.
function renamePerson(from: StubWorld, change: Partial<StubPerson>) {
  for(const organization of from.organizations) {
    for(const member of organization.members) {
      if(member.email == from.user.email)
        Object.assign(member, change);
    }
  }

  Object.assign(from.user, change);
}

// Works in another of the user's organizations (S12).
export function switchOrganization(id: number) {
  return respond((): User => {
    const next = changeWorld(current => {
      const organization = current.organizations.find(one => one.id == id);

      if(!organization || !organization.members.some(member => member.email == current.user.email))
        throw new ApiError("You're not a member of that organization.");

      current.currentId = id;
    });

    return userOf(next);
  });
}

// A new organization (S12), which the user owns and starts working in: its chart of accounts starts from
// the template, and it has nothing recorded (D9).
export function createOrganization(input: NewOrganization) {
  return respond((): User => {
    const name = input.name.trim();

    if(!name)
      throw new ApiError("Enter the organization's name.", "name");

    if(!CURRENCIES.some(currency => currency.code == input.currency))
      throw new ApiError("Choose one of the currencies listed.", "currency");

    const next = changeWorld(current => {
      const id = Math.max(0, ...current.organizations.map(one => one.id)) + 1;
      const { email, name: person } = current.user;

      current.organizations.push({ ...organizationDefaults(id, name, input.currency, true), members: [{ email, name: person, role: "owner" }], invitations: [] });
      current.currentId = id;
    });

    return userOf(next);
  });
}

// The stub's people and organizations (S16), as a real API keeps them: who's signed in, the organizations
// they belong to with everyone in each and the invitations waiting, and which one they're working in. An
// organization that's new starts from the template with nothing recorded; an established one has the
// sample books (sample.ts).
interface StubWorld {
  user: StubPerson & { verified: boolean; pendingEmail: string | null };
  currentId: number;
  organizations: StubOrganization[];
}

interface StubPerson {
  email: string;
  name: string;
}

interface StubMember extends StubPerson {
  role: Role;
}

interface StubInvitation {
  token: string;
  email: string;
  role: Role;
  invitedBy: string;
  sentAt: string;
}

interface StubOrganization {
  id: number;
  name: string;
  currency: string;
  isNew: boolean;
  chartReviewed: boolean;
  fiscalYearStart: number;
  address: string;
  phone: string;
  email: string;
  tin: string;
  vatNumber: string;
  referencePrefix: string;
  nextReference: number | null;
  invoicePrefix: string;
  nextInvoice: number | null;
  creditNotePrefix: string;
  nextCreditNote: number | null;
  lockDate: string | null;
  members: StubMember[];
  invitations: StubInvitation[];
}

const WORLD_KEY = "ledger:stub-world";
const SAMPLE_PERSON: StubPerson = { email: "ama@mensah.test", name: "Ama Mensah" };
const SIGN_IN_ROLES: readonly Role[] = ["admin", "accountant", "viewer"];
// How long an invitation works (S9).
const INVITATION_DAYS = 7;

// The world as last saved: in sessionStorage, or in memory where there's no storage.
let unsavedWorld: StubWorld | null = null;

function world(): StubWorld {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(WORLD_KEY) ?? "null");

    if(isStubWorld(saved))
      return saved;
  } catch {
    // Unreadable or no storage: as if nothing were saved.
  }

  // Nothing saved: an established organization, owned by whoever the app has signed in.
  const fresh = unsavedWorld ?? establishedWorld({ ...(savedPerson() ?? SAMPLE_PERSON), verified: true }, "owner", "GHS");

  saveWorld(fresh);

  return fresh;
}

function saveWorld(next: StubWorld) {
  unsavedWorld = next;

  try {
    sessionStorage.setItem(WORLD_KEY, JSON.stringify(next));
  } catch {
    // Kept in memory instead.
  }
}

// Changes the world and saves it. A change that's refused throws before it changes anything.
function changeWorld(change: (current: StubWorld) => void) {
  const next = world();

  change(next);
  saveWorld(next);

  return next;
}

// The world, as far as it can be told from its outline: it's the stub's own saving.
function isStubWorld(value: unknown): value is StubWorld {
  return typeof value == "object" && value != null
    && "user" in value && typeof value.user == "object" && value.user != null && "email" in value.user
    && "currentId" in value && typeof value.currentId == "number"
    && "organizations" in value && Array.isArray(value.organizations) && value.organizations.length > 0;
}

function organizationDefaults(id: number, name: string, currency: string, isNew: boolean) {
  return { id, name, currency, isNew, chartReviewed: !isNew, fiscalYearStart: 1, address: "", phone: "", email: "", tin: "", vatNumber: "", referencePrefix: "JE-", nextReference: null, invoicePrefix: "INV-", nextInvoice: null, creditNotePrefix: "CN-", nextCreditNote: null, lockDate: null };
}

// Someone with an established organization (the sample books and a team, them in `role`; with anyone but
// an owner, Kofi owns it), and a place as an accountant in a new one.
function establishedWorld(person: StubPerson & { verified: boolean }, role: Role, currency: string): StubWorld {
  const team: StubMember[] = [
    { email: "kofi@mensah.test", name: "Kofi Boateng", role: role == "owner" ? "admin" : "owner" },
    { email: "esi.owusu@mail.test", name: "Esi Owusu", role: "accountant" },
    { email: "yaw@mensah.test", name: "Yaw Asante", role: "viewer" },
  ];
  const { email, name } = person;

  return {
    user: { ...person, pendingEmail: null },
    currentId: 1,
    organizations: [
      {
        ...organizationDefaults(1, "Mensah & Sons Trading", currency, false),
        address: "14 Liberation Road, Accra\nGA-123-4567",
        phone: "030 200 0000",
        email: "accounts@mensah.test",
        tin: "C0001234567",
        vatNumber: "V0012345678",
        members: [{ email, name, role }, ...team.filter(member => member.email != email)],
        invitations: [{ token: "join-mensah", email: "efua.darko@mail.test", role: "accountant", invitedBy: "Kofi Boateng", sentAt: "2026-10-31" }],
      },
      {
        ...organizationDefaults(2, "Adjoa's Bakery", currency, true),
        members: [{ email: "adjoa@bakery.test", name: "Adjoa Owusu", role: "owner" }, { email, name, role: "accountant" }],
        invitations: [],
      },
      // One you're invited to (S9), not in yet.
      {
        ...organizationDefaults(3, "Osei Pharmacy", currency, true),
        members: [{ email: "kwame@oseipharmacy.test", name: "Kwame Osei", role: "owner" }],
        invitations: [
          { token: "join-osei", email, role: "viewer", invitedBy: "Kwame Osei", sentAt: "2026-11-01" },
          { token: "old-osei", email, role: "accountant", invitedBy: "Kwame Osei", sentAt: "2026-10-20" },
        ],
      },
    ],
  };
}

// The world as the API's signed-in user has it: who they are, and their organizations, by the API's ids, with
// their role in each and the one they're working in. An organization the world has already keeps its books,
// team and invitations; a new one is the sample's (books, team, invitations, and an invitation to Osei
// Pharmacy) when it's Mensah & Sons Trading, as hex-project's seeder makes it, and otherwise starts empty.
// Switching and creating organizations (S12) stay here until they leave the stub too.
export function adopt(user: User) {
  const saved = savedWorld();
  const kept = saved?.user.email == user.email ? saved.organizations : [];
  const { email, name } = user;
  const organizations: StubOrganization[] = user.organizations.map(({ id, name: title, currency, role }) => {
    const known = kept.find(one => one.id == id);

    if(known)
      return { ...known, name: title, currency, members: [{ email, name, role }, ...known.members.filter(member => member.email != email)] };

    if(title == "Mensah & Sons Trading") {
      const sample = establishedWorld({ email, name, verified: user.verified }, role, currency).organizations[0];

      if(sample)
        return { ...sample, id };
    }

    return { ...organizationDefaults(id, title, currency, true), members: [{ email, name, role }], invitations: [] };
  });
  const theirs = new Set(organizations.map(one => one.id));
  const others = kept.filter(one => !theirs.has(one.id) && !isMember(one, email));

  if(!others.length && user.organizations.some(one => one.name == "Mensah & Sons Trading")) {
    const invited = establishedWorld({ email, name, verified: user.verified }, "owner", "GHS").organizations[2];
    const id = Math.max(0, ...organizations.map(one => one.id)) + 1;

    if(invited)
      others.push({ ...invited, id: theirs.has(invited.id) ? id : invited.id });
  }

  saveWorld({
    user: { email, name, verified: user.verified, pendingEmail: user.pendingEmail },
    currentId: user.organizationId,
    organizations: [...organizations, ...others],
  });
}

// The world saved, if there's one: no fresh one made.
function savedWorld(): StubWorld | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(WORLD_KEY) ?? "null");

    if(isStubWorld(saved))
      return saved;
  } catch {
    // Unreadable or no storage.
  }

  return unsavedWorld;
}

// Someone who's just registered: one new organization, theirs.
function newWorld(person: StubPerson & { verified: boolean }, organization: string, currency: string): StubWorld {
  const { email, name } = person;

  return {
    user: { ...person, pendingEmail: null },
    currentId: 1,
    organizations: [{ ...organizationDefaults(1, organization, currency, true), members: [{ email, name, role: "owner" }], invitations: [] }],
  };
}

// The organization the user is working in.
function currentOrganization(from: StubWorld = world()) {
  const organization = from.organizations.find(one => one.id == from.currentId) ?? from.organizations[0];

  if(!organization)
    throw new ApiError("You don't belong to an organization.");

  return organization;
}

// The user as the app keeps them: their organizations with their role in each.
function userOf(from: StubWorld): User {
  const { email, name, verified, pendingEmail } = from.user;

  return {
    email,
    name,
    verified,
    pendingEmail,
    organizationId: currentOrganization(from).id,
    organizations: from.organizations.flatMap(organization => {
      const membership = organization.members.find(member => member.email == email);

      return membership ? [{ id: organization.id, name: organization.name, currency: organization.currency, role: membership.role }] : [];
    }),
  };
}

export function dashboard(period: Period) {
  return respond((): Dashboard => {
    if(stub.failDashboard)
      throw new ApiError("The dashboard couldn't be loaded.");

    const { currency, reviewed, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const range = periodRange(period, SAMPLE_TODAY, currentOrganization().fiscalYearStart);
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
      cashFlow: null,
      system: false,
      archived: false,
      hasEntries: false,
      ...extra,
    }));
}

// What the sample year books, in date order: a journal entry, or an invoice's or bill's entry.
type Booked = { kind: "journal"; date: string; sample: SampleEntry } | { kind: "invoice"; date: string; invoice: StubInvoice };

// The sample year (sample.ts): its entries, with their accounts found by code and their contacts by name,
// and its invoices, the issued ones numbered INV-0001 on in date order, each with the entry issuing made
// (I13) — except a voided one, whose entry has come out again (I6) — and its bills, under the supplier's
// numbers, each with the entry entering made. The entries are numbered in date order; the journal entries'
// references count only them.
function bookedYear(accounts: readonly Account[], contacts: readonly StubContact[], taxRates: readonly StubTaxRate[]) {
  const idOf = (code: string) => accounts.find(account => account.code == code)?.id ?? 0;
  const contactOf = (name: string) => contacts.find(contact => contact.name == name)?.id ?? 0;
  const rateOf = (name: string) => taxRates.find(rate => rate.name == name)?.id ?? 0;
  const year = sampleYear();
  const invoices: StubInvoice[] = year.invoices.map((sample, index) => ({
    id: index + 1,
    kind: sample.kind,
    number: sample.number,
    contactId: contactOf(sample.contact),
    date: sample.date,
    dueDate: sample.dueDate,
    pricesIncludeTax: sample.pricesIncludeTax,
    lines: sample.lines.map(line => ({ description: line.description, accountId: idOf(line.account), quantity: line.quantity, price: line.price, taxRateId: rateOf(line.rate) })),
    notes: sample.notes,
    entryId: null,
    createdBy: sample.recordedBy,
    issuedBy: null,
    issuedAt: null,
    changedBy: null,
    changedAt: null,
    voidedBy: sample.voided ? sample.recordedBy : null,
    voidedAt: sample.voided ? `${sample.voided}T10:00:00Z` : null,
    // Each invoice issued went out the same afternoon (I10); the voided one never did.
    sentBy: sample.kind == "invoice" && sample.issued && !sample.voided ? sample.recordedBy : null,
    sentAt: sample.kind == "invoice" && sample.issued && !sample.voided ? `${sample.date}T15:30:00Z` : null,
  }));
  const issued = invoices.filter((_, index) => year.invoices[index]?.issued);
  const made = [
    ...year.entries.map((sample): Booked => ({ kind: "journal", date: sample.date, sample })),
    ...issued.map((invoice): Booked => ({ kind: "invoice", date: invoice.date, invoice })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  let journal = 0;
  let numbered = 0;
  let id = 0;

  const entries = made.flatMap((item): Entry[] => {
    const recordedAt = (at: number) => `${item.date}T${String(8 + at % 9).padStart(2, "0")}:${String(at * 7 % 60).padStart(2, "0")}:00Z`;

    if(item.kind == "invoice") {
      const { invoice } = item;

      // An invoice is numbered from INV-0001 in date order; a bill keeps the supplier's number.
      if(invoice.kind == "invoice")
        invoice.number = `INV-${String(++numbered).padStart(4, "0")}`;

      invoice.issuedBy = invoice.createdBy;

      // Voided since: numbered, but its entry is out of the books.
      if(invoice.voidedAt != null) {
        invoice.issuedAt = recordedAt(id + 1);

        return [];
      }

      invoice.entryId = ++id;
      invoice.issuedAt = recordedAt(id);

      return [invoiceEntry(invoice, { accounts, taxRates, contacts }, id, invoice.createdBy, recordedAt(id))];
    }

    id++;

    const { sample } = item;
    // A payment on one of the sample's invoices (I7): it settles that invoice, and its Receivables line names it.
    const paid = sample.pays == null ? null : invoices[sample.pays] ?? null;
    const source: EntrySource | null = paid?.number ? { kind: "payment", id: paid.id, number: paid.number, on: paid.kind } : null;

    return [{
      id,
      date: sample.date,
      reference: `JE-${String(++journal).padStart(4, "0")}`,
      description: sample.description,
      lines: sample.lines.map(([code, debit, credit, memo = "", party]) => ({ accountId: idOf(code), memo: source && party ? source.number : memo, debit, credit, contactId: party ? contactOf(party.contact) : null, dueDate: party?.due ?? null })),
      rate: sample.rate,
      opening: sample.opening,
      recordedBy: sample.recordedBy,
      recordedAt: recordedAt(id),
      changedBy: null,
      changedAt: null,
      source,
    }];
  });

  return { entries, invoices };
}

// The session's books, for each organization: its chart of accounts and its entries, built the first time
// they're asked for, and again if it's become another kind (new or not, in another currency; reviewing
// the chart doesn't make it another). Switching away and back keeps what was recorded.
const booksByOrganization = new Map<number, { kind: string; accounts: Account[]; entries: Entry[]; contacts: StubContact[]; taxRates: StubTaxRate[]; invoices: StubInvoice[]; creditNotes: StubCreditNote[] }>();

// A contact as the stub keeps it; what they owe and are owed is worked out from the lines.
type StubContact = Omit<Contact, "owes" | "owed" | "hasLines">;

// A tax rate as the stub keeps it; the lines that use it are counted.
type StubTaxRate = Omit<TaxRate, "usedOn">;

// An invoice as the stub keeps it; what it adds up to, what's owed, its payments and its status are
// worked out.
type StubInvoice = Omit<Invoice, "contactName" | "status" | "net" | "taxes" | "total" | "owed" | "payments" | "credits" | "credited">;

// A credit note as the stub keeps it; its invoice's number, the customer's name, what it adds up to and
// its status are worked out.
type StubCreditNote = Omit<CreditNote, "invoiceNumber" | "contactName" | "net" | "taxes" | "total" | "status">;

// The rates every organization starts with (I3): Ghana's VAT, 20% on the price since January 2026 (VAT 15%,
// NHIL 2.5% and GETFund 2.5%, no longer stacked), the default; zero-rated supplies, such as exports; and
// exempt ones, with no tax and no account.
function starterTaxRates(accounts: readonly Account[]): StubTaxRate[] {
  const vat = accounts.find(account => account.code == "2100")?.id ?? null;

  return [
    { id: 1, name: "VAT 20%", rate: 2000, accountId: vat, isDefault: true, archived: false },
    { id: 2, name: "Zero-rated", rate: 0, accountId: vat, isDefault: false, archived: false },
    { id: 3, name: "Exempt", rate: 0, accountId: null, isDefault: false, archived: false },
  ];
}

// The sample's customers and suppliers (sample.ts), numbered in its order.
function sampleContacts(): StubContact[] {
  return SAMPLE_CONTACTS.map((contact, index) => ({ ...contact, id: index + 1, archived: false }));
}

function sessionBooks() {
  const organization = currentOrganization();
  const kind = JSON.stringify({ isNew: organization.isNew, currency: organization.currency });
  let books = booksByOrganization.get(organization.id);

  if(books?.kind != kind) {
    const accounts = chartOfAccounts(organization.currency, organization.isNew);
    const contacts = organization.isNew ? [] : sampleContacts();
    const taxRates = starterTaxRates(accounts);
    const year = organization.isNew ? { entries: [], invoices: [] } : bookedYear(accounts, contacts, taxRates);

    books = { kind, accounts, entries: year.entries, contacts, taxRates, invoices: year.invoices, creditNotes: [] };
    booksByOrganization.set(organization.id, books);
  }

  return { currency: organization.currency, reviewed: organization.chartReviewed, accounts: books.accounts, entries: books.entries, contacts: books.contacts, taxRates: books.taxRates, invoices: books.invoices, creditNotes: books.creditNotes };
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

  return { own, base: rate ? Math.round(own * rate) : recorded, recorded, hasEntries };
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

// The period up to `today` (D2: this month, quarter or year, following the fiscal year, which starts in the
// month `yearStart`, S14), and the period before it of the same length: the same days of the month,
// quarter or year before. A start before January falls in the year before (Date.UTC counts back).
function periodRange(period: Period, today: string, yearStart = 1) {
  const { year, month, day } = dateParts(today);
  // How many months into the fiscal year `today` is.
  const into = (month - yearStart + 12) % 12;
  const startMonth = period == "month" ? month : period == "quarter" ? month - into % 3 : month - into;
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

  if(input.cashFlow != null && (!choosesCashFlow(input.type, input.subType) || !(input.cashFlow in CASH_FLOW_CLASSES)))
    throw new ApiError("Only a balance-sheet account that isn't cash or bank has a cash-flow class.", "cashFlow");

  // A class that's the sub-type's own is no override.
  const cashFlow = input.cashFlow == null || input.cashFlow == cashFlowBySubType(input.type, input.subType) ? null : input.cashFlow;

  return { ...input, name, code, description: input.description.trim(), cashFlow };
}

export function createAccount(input: AccountInput) {
  return respond((): Account => {
    requireRecorder();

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
    requireRecorder();

    const { accounts, account, books, index, standing } = sessionAccount(id);

    accounts[index] = { ...account, ...checkAccount(input, accounts, books.base, standing()) };

    return standing();
  });
}

// Hides an account from the list and from pickers; its entries stay in the history and reports (G5).
export function archiveAccount(id: number) {
  return respond((): Account => {
    requireRecorder();

    const { accounts, account, index, standing } = sessionAccount(id);

    if(account.system)
      throw new ApiError("Ledger uses this account itself, so it can't be archived.");

    accounts[index] = { ...account, archived: true };

    return standing();
  });
}

export function restoreAccount(id: number) {
  return respond((): Account => {
    requireRecorder();

    const { accounts, account, index, standing } = sessionAccount(id);

    accounts[index] = { ...account, archived: false };

    return standing();
  });
}

// Removes an account for good: only one with no entries (G5).
export function deleteAccount(id: number) {
  return respond((): void => {
    requireRecorder();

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
    requireRecorder();

    changeWorld(current => {
      currentOrganization(current).chartReviewed = true;
    });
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

    const { currency, accounts, entries, contacts } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const found = entries.find(one => one.id == id);

    if(!found)
      return null;

    const lines = found.lines.map(line => {
      const account = accounts.find(one => one.id == line.accountId);
      const contact = contacts.find(one => one.id == line.contactId);
      const base = baseAmount(books, found, line);

      return {
        account: account ? { id: account.id, code: account.code, name: account.name, currency: account.currency } : null,
        contact: contact ? { id: contact.id, name: contact.name } : null,
        dueDate: line.dueDate,
        memo: line.memo,
        debit: line.debit,
        credit: line.credit,
        baseDebit: Math.max(base, 0),
        baseCredit: Math.max(-base, 0),
      };
    });

    const { lockDate } = currentOrganization();

    return {
      currency,
      entry: { ...found, lines: found.lines.map(line => ({ ...line })) },
      lines,
      totals: { debit: lines.reduce((sum, line) => sum + line.baseDebit, 0), credit: lines.reduce((sum, line) => sum + line.baseCredit, 0) },
      rateCurrency: found.rate ? lines.find(line => line.account && line.account.currency != currency)?.account?.currency ?? null : null,
      lockDate,
      locked: isLocked(found.date, lockDate),
    };
  });
}

// Removes an entry for good (T5): its amounts come off every account it touched. Not one in the locked
// period (S7).
export function deleteEntry(id: number) {
  return respond((): void => {
    requireRecorder();

    const { entries } = sessionBooks();
    const index = entries.findIndex(one => one.id == id);
    const found = entries[index];

    if(!found)
      throw new ApiError("This entry no longer exists.");

    requireNoSource(found);
    requireUnlocked(found, "deleted");
    entries.splice(index, 1);
  });
}

// Who's recording, as a real API knows from the session: the signed-in user the app keeps (C6).
function signedInName() {
  return savedPerson()?.name ?? "You";
}

// The signed-in user the app keeps in its session store, if there is one.
function savedPerson(): StubPerson | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem("mana:session") ?? "null");

    if(typeof saved == "object" && saved != null && "_user" in saved && typeof saved._user == "object" && saved._user != null && "name" in saved._user && typeof saved._user.name == "string" && "email" in saved._user && typeof saved._user.email == "string")
      return { email: saved._user.email, name: saved._user.name };
  } catch {
    // Unreadable: nobody in particular.
  }

  return null;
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

    const organization = currentOrganization();

    return {
      currency,
      today: SAMPLE_TODAY,
      reference: suggestedReference(organization),
      booksStart: entries.find(entry => entry.opening)?.date ?? null,
      lockDate: organization.lockDate,
      rates,
    };
  });
}

// Whether an account's lines name a contact (K4): those on Receivables and Payables.
function isParty(account: Account) {
  return account.subType == "Receivables" || account.subType == "Payables";
}

// Whether a line on a party account is a charge — owed by a customer (a debit on Receivables) or to a
// supplier (a credit on Payables) — rather than a payment.
function isCharge(account: Account, line: Pick<EntryLine, "debit" | "credit">) {
  return account.subType == "Receivables" ? line.debit > 0 : line.credit > 0;
}

// A line as it's kept: its contact on a party account, and its due date on a charge; neither elsewhere.
function partyLine(books: Books, line: EntryLine, memo: string): EntryLine {
  const account = books.accounts.find(one => one.id == line.accountId);
  const party = account != null && isParty(account);

  return {
    accountId: line.accountId,
    memo,
    debit: line.debit,
    credit: line.credit,
    contactId: party ? line.contactId : null,
    dueDate: party && isCharge(account, line) ? line.dueDate : null,
  };
}

// What a real API would refuse in a line on a party account (K4): no contact, an archived one (unless
// it's already on the entry), the wrong kind (a supplier on Receivables, a customer on Payables), or a
// charge without a due date, or due before the entry's date.
function checkParty(line: EntryLine, account: Account, date: string, contacts: readonly StubContact[], before: boolean) {
  const contact = contacts.find(one => one.id == line.contactId);
  const receivable = account.subType == "Receivables";

  if(!contact)
    throw new ApiError(`Choose ${receivable ? "the customer" : "the supplier"} for the ${account.name} line.`, "lines");

  if(contact.archived && !before)
    throw new ApiError(`${contact.name} is archived; restore them to record with them.`, "lines");

  if(contact.kind == (receivable ? "supplier" : "customer"))
    throw new ApiError(`${contact.name} is a ${contact.kind}: the ${account.name} line needs a ${receivable ? "customer" : "supplier"}.`, "lines");

  if(!isCharge(account, line))
    return;

  if(!line.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(line.dueDate) || Number.isNaN(Date.parse(line.dueDate)))
    throw new ApiError(`Enter when the ${account.name} line is due.`, "lines");

  if(line.dueDate < date)
    throw new ApiError(`The ${account.name} line can't be due before the entry's date.`, "lines");
}

// What a real API would refuse in an entry (T1–T4, T10), on the field it's about: "description", "date",
// "reference", "lines" (a line's account or amounts, or too few lines), "rate" or "balance".
function checkEntry(input: EntryInput, books: Books, contacts: readonly StubContact[], existing: Entry | null): Omit<Entry, "id" | "recordedBy" | "recordedAt" | "changedBy" | "changedAt"> {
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

  const { lockDate } = currentOrganization();

  if(isLocked(input.date, lockDate))
    throw new ApiError(`The books are locked up to ${lockDate}: choose a later day.`, "date");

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

    if(isParty(account))
      checkParty(line, account, input.date, contacts, existing?.lines.some(old => old.contactId == line.contactId) ?? false);

    if(account.currency != books.base) {
      if(other && other != account.currency)
        throw new ApiError("An entry can have lines in one other currency at most.", "lines");

      other = account.currency;
    }
  }

  if(other && !(input.rate && input.rate > 0))
    throw new ApiError(`Enter the rate for ${other}.`, "rate");

  const rate = other ? input.rate : null;
  const entry = { date: input.date, reference, description, lines: lines.map(line => partyLine(books, line, line.memo.trim())), rate, opening, source: null };
  const balance = entry.lines.reduce((sum, line) => sum + baseAmount(books, { ...entry, id: 0, recordedBy: "", recordedAt: "", changedBy: null, changedAt: null }, line), 0);

  if(balance != 0)
    throw new ApiError(`Debits and credits differ by ${(Math.abs(balance) / 100).toFixed(2)}.`, "balance");

  return entry;
}

export function createEntry(input: EntryInput) {
  return respond((): Entry => {
    requireRecorder();

    const { currency, accounts, entries, contacts } = sessionBooks();
    const checked = checkEntry(input, { accounts, entries, base: currency }, contacts, null);
    const entry: Entry = {
      ...checked,
      id: Math.max(0, ...entries.map(one => one.id)) + 1,
      recordedBy: signedInName(),
      recordedAt: new Date().toISOString(),
      changedBy: null,
      changedAt: null,
    };

    entries.push(entry);
    advanceReference(entry.reference);

    return { ...entry };
  });
}

export function updateEntry(id: number, input: EntryInput) {
  return respond((): Entry => {
    requireRecorder();

    const { currency, accounts, entries, contacts } = sessionBooks();
    const index = entries.findIndex(one => one.id == id);
    const existing = entries[index];

    if(!existing)
      throw new ApiError("This entry no longer exists.");

    requireNoSource(existing);
    requireUnlocked(existing, "changed");

    const entry: Entry = {
      ...existing,
      ...checkEntry(input, { accounts, entries, base: currency }, contacts, existing),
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

// A Receivables or Payables account's opening balance, by contact (K6): each a contact of the right kind,
// an amount above zero and a due date, and together the account's balance.
function openingParties(account: Account, amount: number, parties: readonly OpeningParty[], contacts: readonly StubContact[]) {
  const receivable = account.subType == "Receivables";

  if(!parties.length)
    throw new ApiError(`Split ${account.name}'s balance by who ${receivable ? "owes it" : "it's owed to"}.`, "amounts");

  for(const party of parties) {
    const contact = contacts.find(one => one.id == party.contactId);

    if(!contact || contact.kind == (receivable ? "supplier" : "customer"))
      throw new ApiError(`Choose ${receivable ? "a customer" : "a supplier"} for each of ${account.name}'s amounts.`, "amounts");

    if(!Number.isInteger(party.amount) || party.amount <= 0)
      throw new ApiError(`Enter each of ${account.name}'s amounts like 1,250.50.`, "amounts");

    if(!/^\d{4}-\d{2}-\d{2}$/.test(party.dueDate) || Number.isNaN(Date.parse(party.dueDate)))
      throw new ApiError(`Enter when each of ${account.name}'s amounts is due.`, "amounts");
  }

  if(parties.reduce((sum, party) => sum + party.amount, 0) != amount)
    throw new ApiError(`${account.name}'s amounts don't add up to its balance.`, "amounts");

  return parties;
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
      lockDate: currentOrganization().lockDate,
      rates,
      accounts: accounts
        .filter(account => account.type == "asset" || account.type == "liability" || account.type == "equity")
        .filter(account => account.id != equity?.id)
        .filter(account => !account.archived || opening?.lines.some(line => line.accountId == account.id))
        .map(account => {
          const sign = account.type == "asset" ? 1 : -1;
          const lines = opening?.lines.filter(line => line.accountId == account.id) ?? [];
          const amount = lines.reduce((sum, line) => sum + line.debit - line.credit, 0);
          const parties = lines.flatMap(line => line.contactId == null ? [] : [{ contactId: line.contactId, amount: sign * (line.debit - line.credit), dueDate: line.dueDate ?? opening?.date ?? "" }]);

          return { id: account.id, code: account.code, name: account.name, type: account.type, currency: account.currency, amount: sign * amount, party: isParty(account), parties };
        }),
    };
  });
}

// Keeps the opening balances as one entry (T9), dated the day the books start: an asset's balance as a
// debit, a liability's or equity's as a credit (a negative balance the other way), and the difference
// on Opening balance equity. It replaces the opening entry there was; balances of nothing remove it.
export function saveOpeningBalances(input: OpeningInput) {
  return respond((): Entry | null => {
    requireRecorder();

    const { currency, accounts, entries, contacts } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const index = entries.findIndex(entry => entry.opening);
    const existing = entries[index] ?? null;
    const equity = openingEquity(accounts);
    const earliest = entries.filter(entry => !entry.opening).map(entry => entry.date).sort()[0];

    if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date)))
      throw new ApiError("Enter the day your books start.", "date");

    if(earliest && input.date > earliest)
      throw new ApiError(`Your first entry is dated ${earliest}, so the books can't start after that.`, "date");

    const { lockDate } = currentOrganization();

    if(existing && isLocked(existing.date, lockDate))
      throw new ApiError(`The books are locked up to ${lockDate}, so the opening balances can't be changed.`);

    if(isLocked(input.date, lockDate))
      throw new ApiError(`The books are locked up to ${lockDate}: choose a later day.`, "date");

    if(!equity)
      throw new ApiError("There's no Opening balance equity account to balance against.");

    const lines: EntryLine[] = [];
    let other: string | null = null;

    for(const { accountId, amount, parties } of input.amounts) {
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

      const sign = account.type == "asset" ? 1 : -1;

      if(isParty(account)) {
        lines.push(...openingParties(account, amount, parties, contacts).map(party => ({ accountId, memo: "", debit: Math.max(sign * party.amount, 0), credit: Math.max(-sign * party.amount, 0), contactId: party.contactId, dueDate: party.dueDate })));

        continue;
      }

      lines.push({ accountId, memo: "", debit: Math.max(sign * amount, 0), credit: Math.max(-sign * amount, 0), contactId: null, dueDate: null });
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
      reference: existing?.reference ?? suggestedReference(currentOrganization()),
      description: "Opening balances",
      lines,
      rate,
      opening: true,
      recordedBy: existing?.recordedBy ?? signedInName(),
      recordedAt: existing?.recordedAt ?? new Date().toISOString(),
      changedBy: existing ? signedInName() : null,
      changedAt: existing ? new Date().toISOString() : null,
      source: null,
    };
    const difference = lines.reduce((sum, line) => sum + baseAmount(books, draft, line), 0);

    if(difference)
      lines.push({ accountId: equity.id, memo: "The difference", debit: Math.max(-difference, 0), credit: Math.max(difference, 0), contactId: null, dueDate: null });

    if(existing)
      entries[index] = draft;
    else
      entries.unshift(draft);

    advanceReference(draft.reference);

    return { ...draft };
  });
}


// A contact's lines on one side's accounts (Receivables or Payables), oldest first, with the balance after
// each; and their charges, each with what's left of it once their payments have settled their oldest
// charges first (P13, I7), and any credit left over. With `upTo`, only the lines dated by then count.
function settledSide(books: Books, contactId: number, side: "Receivables" | "Payables", upTo?: string) {
  const charges: { entryId: number; invoiceId: number | null; amount: number; dueDate: string }[] = [];
  const lines: ContactLine[] = [];
  // What payments recorded on an invoice (I7) and its credit notes (I1) paid, by the invoice's id; every
  // other payment is pooled.
  const onInvoice = new Map<number, number>();
  let paid = 0;
  let balance = 0;

  for(const entry of [...books.entries].sort((a, b) => -newestFirst(a, b))) {
    if(upTo && entry.date > upTo)
      continue;

    for(const line of entry.lines) {
      const account = books.accounts.find(one => one.id == line.accountId);

      if(line.contactId != contactId || account?.subType != side)
        continue;

      // Owed, in the base currency: a debit on Receivables, a credit on Payables.
      const owed = (side == "Receivables" ? 1 : -1) * baseAmount(books, entry, line);
      const charge = isCharge(account, line);
      const settles = entry.source ? settledInvoice(entry.source) : null;

      balance += owed;

      if(charge)
        charges.push({ entryId: entry.id, invoiceId: entry.source?.kind == "invoice" || entry.source?.kind == "bill" ? entry.source.id : null, amount: owed, dueDate: line.dueDate ?? entry.date });
      else if(settles != null)
        onInvoice.set(settles, (onInvoice.get(settles) ?? 0) - owed);
      else
        paid -= owed;

      lines.push({ entryId: entry.id, date: entry.date, reference: entry.reference, description: entry.description, account: account.name, dueDate: charge ? line.dueDate : null, charged: charge ? owed : 0, paid: charge ? 0 : -owed, balance });
    }
  }

  // A payment or credit note on an invoice settles that invoice first; anything it can't settle there joins
  // the pool.
  const towards = charges.map(charge => {
    const available = charge.invoiceId == null ? 0 : onInvoice.get(charge.invoiceId) ?? 0;
    const used = Math.max(0, Math.min(charge.amount, available));

    if(charge.invoiceId != null)
      onInvoice.set(charge.invoiceId, available - used);

    return { ...charge, left: charge.amount - used };
  });

  for(const rest of onInvoice.values())
    paid += rest;

  // The pool settles the oldest charges first, as ageing does (P13).
  const settled = towards.map(charge => {
    const used = Math.min(charge.left, paid);

    paid -= used;

    return { ...charge, left: charge.left - used };
  });

  return { charges: settled, lines, balance, credit: paid };
}

// The invoice an entry settles first, if it's a payment recorded on one (I7) or a credit note (I1).
function settledInvoice(source: EntrySource) {
  switch(source.kind) {
    case "payment":
      return source.id;
    case "credit":
      return source.invoiceId;
    default:
      return null;
  }
}

// Who a contact owes or is owed, on one side (K2, P13): their lines, and what's left of each charge,
// bracketed by how far past its due date it is on `today`. With `upTo`, only the lines dated by then count
// (an ageing report as at a day); without, all of them.
function contactSide(books: Books, contactId: number, side: "Receivables" | "Payables", today: string, upTo?: string): ContactSide {
  const ageing: Ageing = { notDue: 0, upTo30: 0, upTo60: 0, upTo90: 0, over90: 0, total: 0 };
  const { charges, lines, balance, credit } = settledSide(books, contactId, side, upTo);

  for(const { left, dueDate } of charges) {
    const overdue = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / (24 * 60 * 60 * 1000));

    if(overdue <= 0)
      ageing.notDue += left;
    else if(overdue <= 30)
      ageing.upTo30 += left;
    else if(overdue <= 60)
      ageing.upTo60 += left;
    else if(overdue <= 90)
      ageing.upTo90 += left;
    else
      ageing.over90 += left;
  }

  // Paid more than was charged: a credit, not yet due.
  ageing.notDue -= credit;
  ageing.total = balance;

  return { ageing, lines: lines.reverse() };
}

// A contact as the API answers: what they owe and are owed, and whether any line names them.
function contactOf(books: Books, contact: StubContact): Contact {
  const named = books.entries.some(entry => entry.lines.some(line => line.contactId == contact.id));

  return {
    ...contact,
    owes: named ? contactSide(books, contact.id, "Receivables", SAMPLE_TODAY).ageing.total : 0,
    owed: named ? contactSide(books, contact.id, "Payables", SAMPLE_TODAY).ageing.total : 0,
    hasLines: named,
  };
}

export function contacts() {
  return respond((): ContactList => {
    const { currency, accounts, entries, contacts } = sessionBooks();
    const books = { accounts, entries, base: currency };

    return { currency, contacts: contacts.map(contact => contactOf(books, contact)).sort((a, b) => a.name.localeCompare(b.name)) };
  });
}

export function contact(id: number) {
  return respond((): ContactDetail | null => {
    const { currency, accounts, entries, contacts } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const found = contacts.find(one => one.id == id);

    if(!found)
      return null;

    const receivable = contactSide(books, id, "Receivables", SAMPLE_TODAY);
    const payable = contactSide(books, id, "Payables", SAMPLE_TODAY);

    return {
      currency,
      today: SAMPLE_TODAY,
      contact: contactOf(books, found),
      receivable: found.kind != "supplier" || receivable.lines.length ? receivable : null,
      payable: found.kind != "customer" || payable.lines.length ? payable : null,
    };
  });
}

// What a real API would refuse in a contact (K1), on the field it's about: no name, or one another
// contact has; an email that isn't one; terms that aren't whole days from 0 to 365; a kind their lines
// rule out (a customer with lines on Payables can't become only a customer, and so on).
function checkContact(input: ContactInput, contacts: readonly StubContact[], books: Books, existing: StubContact | null): ContactInput {
  const name = input.name.trim();
  const email = input.email.trim();
  const tin = input.tin.trim().toUpperCase();

  if(!name)
    throw new ApiError("Enter the contact's name.", "name");

  const clash = contacts.find(one => one.name.toLowerCase() == name.toLowerCase() && one.id != existing?.id);

  if(clash)
    throw new ApiError(`There's already a contact called ${clash.name}.`, "name");

  if(input.kind != "customer" && input.kind != "supplier" && input.kind != "both")
    throw new ApiError("Choose customer, supplier or both.", "kind");

  if(email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    throw new ApiError("Enter an email like name@company.com.", "email");

  if(tin && !isTaxNumber(tin))
    throw new ApiError("Enter the TIN as on their tax documents, e.g. C0001234567 or GHA-123456789-0.", "tin");

  if(!Number.isInteger(input.terms) || input.terms < 0 || input.terms > 365)
    throw new ApiError("Enter a whole number of days, from 0 to 365.", "terms");

  if(existing) {
    const sides = new Set(books.entries.flatMap(entry => entry.lines.filter(line => line.contactId == existing.id).map(line => books.accounts.find(one => one.id == line.accountId)?.subType)));

    if(input.kind == "supplier" && sides.has("Receivables"))
      throw new ApiError("They have lines on Receivables, so they stay a customer (or both).", "kind");

    if(input.kind == "customer" && sides.has("Payables"))
      throw new ApiError("They have lines on Payables, so they stay a supplier (or both).", "kind");
  }

  return { name, kind: input.kind, email, phone: input.phone.trim(), address: input.address.trim(), tin, terms: input.terms, notes: input.notes.trim() };
}

// The contact with `id`, for a change to it: where it's kept, and the books it's worked out from.
function sessionContact(id: number) {
  const { currency, accounts, entries, contacts } = sessionBooks();
  const index = contacts.findIndex(one => one.id == id);
  const found = contacts[index];

  if(!found)
    throw new ApiError("This contact no longer exists.");

  return { books: { accounts, entries, base: currency }, contacts, found, index };
}

export function createContact(input: ContactInput) {
  return respond((): Contact => {
    requireRecorder();

    const { currency, accounts, entries, contacts } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const created: StubContact = { ...checkContact(input, contacts, books, null), id: Math.max(0, ...contacts.map(one => one.id)) + 1, archived: false };

    contacts.push(created);

    return contactOf(books, created);
  });
}

export function updateContact(id: number, input: ContactInput) {
  return respond((): Contact => {
    requireRecorder();

    const { books, contacts, found, index } = sessionContact(id);
    const changed: StubContact = { ...found, ...checkContact(input, contacts, books, found) };

    contacts[index] = changed;

    return contactOf(books, changed);
  });
}

// Hides a contact from pickers and the list; their lines stay, in reports too (K3).
export function archiveContact(id: number) {
  return respond((): Contact => {
    requireRecorder();

    const { books, contacts, found, index } = sessionContact(id);

    contacts[index] = { ...found, archived: true };

    return contactOf(books, { ...found, archived: true });
  });
}

export function restoreContact(id: number) {
  return respond((): Contact => {
    requireRecorder();

    const { books, contacts, found, index } = sessionContact(id);

    contacts[index] = { ...found, archived: false };

    return contactOf(books, { ...found, archived: false });
  });
}

// Removes a contact for good: only one no line names (K3).
export function deleteContact(id: number) {
  return respond((): void => {
    requireRecorder();

    const { books, contacts, found, index } = sessionContact(id);

    if(contactOf(books, found).hasLines)
      throw new ApiError("Lines name this contact, so they can only be archived.");

    contacts.splice(index, 1);
  });
}

// ---------- Tax rates (I3) ----------

// The lines on invoices (drafts too) that use a rate.
function linesUsing(rate: StubTaxRate) {
  const { invoices, creditNotes } = sessionBooks();

  return [...invoices, ...creditNotes].reduce((sum, document) => sum + document.lines.filter(line => line.taxRateId == rate.id).length, 0);
}

function taxRateOf(rate: StubTaxRate): TaxRate {
  return { ...rate, usedOn: linesUsing(rate) };
}

// Every rate, the archived ones too, in the order they were added; anyone in the organization reads them,
// since every invoice and bill line picks one.
export function taxRates() {
  return respond((): readonly TaxRate[] => sessionBooks().taxRates.map(taxRateOf));
}

// The input, checked and tidied: a name of its own; a percentage from 0 to 100, to two places; a Tax
// account (one is needed above 0%); and not the default if archived.
function checkTaxRate(input: TaxRateInput, rates: readonly StubTaxRate[], accounts: readonly Account[], existing: StubTaxRate | null): TaxRateInput {
  const name = input.name.trim();

  if(!name)
    throw new ApiError("Enter the rate's name.", "name");

  const clash = rates.find(one => one.name.toLowerCase() == name.toLowerCase() && one.id != existing?.id);

  if(clash)
    throw new ApiError(`There's already a rate called ${clash.name}.`, "name");

  if(!Number.isInteger(input.rate) || input.rate < 0 || input.rate > 10000)
    throw new ApiError("Enter a percentage from 0 to 100, to at most two places.", "rate");

  if(existing && input.rate != existing.rate && linesUsing(existing))
    throw new ApiError("Lines on invoices or bills use it, so its percentage stays: add a new rate instead.", "rate");

  const account = accounts.find(one => one.id == input.accountId);

  if(input.accountId != null && (!account || account.subType != "Tax" || account.archived))
    throw new ApiError("Choose one of your Tax accounts.", "accountId");

  if(input.rate > 0 && input.accountId == null)
    throw new ApiError("Choose the Tax account its tax goes to.", "accountId");

  if(existing?.isDefault && !input.isDefault)
    throw new ApiError("There's always a default: make another rate the default instead.", "isDefault");

  if(existing?.archived && input.isDefault)
    throw new ApiError("Restore it before making it the default.", "isDefault");

  return { name, rate: input.rate, accountId: input.accountId, isDefault: input.isDefault };
}

// The rate with `id`, for a change to it, and where it's kept.
function sessionTaxRate(id: number) {
  const { accounts, taxRates } = sessionBooks();
  const index = taxRates.findIndex(one => one.id == id);
  const found = taxRates[index];

  if(!found)
    throw new ApiError("This tax rate no longer exists.");

  return { accounts, rates: taxRates, found, index };
}

// Makes `id` the only default.
function soleDefault(rates: StubTaxRate[], id: number) {
  for(const [index, rate] of rates.entries())
    rates[index] = { ...rate, isDefault: rate.id == id };
}

export function createTaxRate(input: TaxRateInput) {
  return respond((): TaxRate => {
    requireRole(currentOrganization(), ["owner", "admin"]);

    const { accounts, taxRates } = sessionBooks();
    const created: StubTaxRate = { ...checkTaxRate(input, taxRates, accounts, null), id: Math.max(0, ...taxRates.map(one => one.id)) + 1, archived: false };

    taxRates.push(created);

    if(created.isDefault)
      soleDefault(taxRates, created.id);

    return taxRateOf(created);
  });
}

export function updateTaxRate(id: number, input: TaxRateInput) {
  return respond((): TaxRate => {
    requireRole(currentOrganization(), ["owner", "admin"]);

    const { accounts, rates, found, index } = sessionTaxRate(id);
    const changed: StubTaxRate = { ...found, ...checkTaxRate(input, rates, accounts, found) };

    rates[index] = changed;

    if(changed.isDefault)
      soleDefault(rates, changed.id);

    return taxRateOf(changed);
  });
}

// Hides a rate from new lines; lines already using it keep it (I3). The default stays.
export function archiveTaxRate(id: number) {
  return respond((): TaxRate => {
    requireRole(currentOrganization(), ["owner", "admin"]);

    const { rates, found, index } = sessionTaxRate(id);

    if(found.isDefault)
      throw new ApiError("It's the default: make another rate the default first.");

    rates[index] = { ...found, archived: true };

    return taxRateOf(rates[index]);
  });
}

export function restoreTaxRate(id: number) {
  return respond((): TaxRate => {
    requireRole(currentOrganization(), ["owner", "admin"]);

    const { rates, found, index } = sessionTaxRate(id);

    rates[index] = { ...found, archived: false };

    return taxRateOf(rates[index]);
  });
}

// Removes a rate for good: only one no line uses, and not the default.
export function deleteTaxRate(id: number) {
  return respond((): void => {
    requireRole(currentOrganization(), ["owner", "admin"]);

    const { rates, found, index } = sessionTaxRate(id);

    if(linesUsing(found))
      throw new ApiError("Lines on invoices or bills use it, so it can only be archived.");

    if(found.isDefault)
      throw new ApiError("It's the default: make another rate the default first.");

    rates.splice(index, 1);
  });
}

// ---------- Invoices and bills (I) ----------

// What an invoice's or bill's figures and entry are worked out from.
interface InvoiceBooks {
  accounts: readonly Account[];
  taxRates: readonly StubTaxRate[];
  contacts: readonly StubContact[];
}

// What sets a bill apart from an invoice (I1): who it's with, which accounts its lines go on, which side of
// the books its total goes on, and the words its pages and refusals use for it.
interface DocumentSide {
  // The contact it's with, and the kind of contact that can't be ("a customer", a supplier).
  party: string;
  notParty: ContactKind;
  // The sub-type its total goes on, and whether its total is a debit there (an invoice's is).
  partySubType: "Receivables" | "Payables";
  debitsParty: boolean;
  // Which accounts its lines can go on, and what to call them.
  lineAccounts: (account: Account) => boolean;
  lineAccountsName: string;
  // Its name, and what putting it in the books is called.
  noun: string;
  nouns: string;
  issue: string;
  issued: string;
  // Its entry's description, a payment's, and a credit note's, each naming the contact.
  description: (name: string) => string;
  paymentDescription: (name: string) => string;
  creditDescription: (name: string) => string;
  // Which way a payment goes from the cash or bank account.
  paidInto: string;
  fails: () => boolean;
}

const DOCUMENT_SIDES: Readonly<Record<InvoiceKind, DocumentSide>> = {
  invoice: {
    party: "customer",
    notParty: "supplier",
    partySubType: "Receivables",
    debitsParty: true,
    lineAccounts: account => account.type == "income",
    lineAccountsName: "an income account",
    noun: "invoice",
    nouns: "invoices",
    issue: "issue",
    issued: "issued",
    description: name => `Invoice to ${name}`,
    paymentDescription: name => `Payment from ${name}`,
    creditDescription: name => `Credit note to ${name}`,
    paidInto: "went into",
    fails: () => stub.failInvoices,
  },
  bill: {
    party: "supplier",
    notParty: "customer",
    partySubType: "Payables",
    debitsParty: false,
    // What's bought: expenses, and assets other than money and what customers owe (stock, equipment).
    lineAccounts: account => account.type == "expense" || (account.type == "asset" && account.subType != "Cash and bank" && account.subType != "Receivables"),
    lineAccountsName: "an expense or asset account",
    noun: "bill",
    nouns: "bills",
    issue: "enter",
    issued: "entered",
    description: name => `Bill from ${name}`,
    paymentDescription: name => `Payment to ${name}`,
    creditDescription: name => `Credit note from ${name}`,
    paidInto: "was paid from",
    fails: () => stub.failBills,
  },
};

// The first letter of a word in capitals: "Bill".
function capital(word: string) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

// A line's amount before tax and its tax (I3), to the nearest minor unit: with prices before tax, the tax
// is the rate on the amount; with prices that include it, the tax is worked out of the amount.
function lineFigures(line: InvoiceLine, rate: number, inclusive: boolean) {
  const amount = Math.round(line.quantity * line.price);
  const net = inclusive ? Math.round(amount * 10000 / (10000 + rate)) : amount;

  return { net, tax: inclusive ? amount - net : Math.round(amount * rate / 10000) };
}

// What a document adds up to: each line's amount before tax and tax, the tax by rate (in the order the
// rates first appear), and the totals.
function invoiceFigures(invoice: Pick<StubInvoice, "lines" | "pricesIncludeTax">, taxRates: readonly StubTaxRate[]) {
  const taxes: InvoiceTax[] = [];
  const lines = invoice.lines.map(line => {
    const rate = taxRates.find(one => one.id == line.taxRateId);
    const figures = lineFigures(line, rate?.rate ?? 0, invoice.pricesIncludeTax);
    const found = taxes.find(one => one.taxRateId == line.taxRateId);

    if(found)
      found.amount += figures.tax;
    else if(figures.tax)
      taxes.push({ taxRateId: line.taxRateId, name: rate?.name ?? "Tax", amount: figures.tax });

    return { line, ...figures };
  });
  const net = lines.reduce((sum, one) => sum + one.net, 0);
  const tax = lines.reduce((sum, one) => sum + one.tax, 0);

  return { lines, taxes, net, total: net + tax };
}

// The account a document's total goes on: the first Receivables account in the chart for an invoice, the
// first Payables one for a bill.
function partyAccount(accounts: readonly Account[], kind: InvoiceKind) {
  const subType = DOCUMENT_SIDES[kind].partySubType;

  return [...accounts].sort((a, b) => (a.code ?? "").localeCompare(b.code ?? "")).find(account => account.subType == subType && !account.archived) ?? null;
}

// An amount on one side or the other of an entry line.
function posting(amount: number, debit: boolean) {
  return debit ? { debit: amount, credit: 0 } : { debit: 0, credit: amount };
}

// The entry a document makes once it's in the books (I5): its total on Receivables (debited, for an
// invoice) or Payables (credited, for a bill), naming the contact with the due date, against each line's
// account (before tax) and each rate's Tax account on the other side; its reference the document's number.
// A credit note's (`reversed`) is the same turned round, with no due date and the contact's line last.
function documentLines(document: Pick<StubInvoice, "kind" | "lines" | "pricesIncludeTax" | "contactId"> & { dueDate: string | null }, books: InvoiceBooks, memo: string, reversed: boolean): EntryLine[] {
  const figures = invoiceFigures(document, books.taxRates);
  const account = partyAccount(books.accounts, document.kind);
  const side = DOCUMENT_SIDES[document.kind];
  const partyDebit = side.debitsParty != reversed;

  if(!account)
    throw new ApiError(`Add a ${side.partySubType} account to your chart first.`);

  const party: EntryLine = { accountId: account.id, memo, ...posting(figures.total, partyDebit), contactId: document.contactId, dueDate: reversed ? null : document.dueDate };
  const lines: EntryLine[] = figures.lines.filter(one => one.net).map(one => ({ accountId: one.line.accountId, memo: one.line.description, ...posting(one.net, !partyDebit), contactId: null, dueDate: null }));

  for(const tax of figures.taxes) {
    const accountId = books.taxRates.find(rate => rate.id == tax.taxRateId)?.accountId;

    if(accountId != null && tax.amount)
      lines.push({ accountId, memo: tax.name, ...posting(tax.amount, !partyDebit), contactId: null, dueDate: null });
  }

  return reversed ? [...lines, party] : [party, ...lines];
}

function invoiceEntry(invoice: StubInvoice, books: InvoiceBooks, id: number, recordedBy: string, recordedAt: string): Entry {
  const contact = books.contacts.find(one => one.id == invoice.contactId);
  const number = invoice.number ?? "";

  return {
    id,
    date: invoice.date,
    reference: number,
    description: DOCUMENT_SIDES[invoice.kind].description(contact?.name ?? `a ${DOCUMENT_SIDES[invoice.kind].party}`),
    lines: documentLines(invoice, books, number, false),
    rate: null,
    opening: false,
    recordedBy,
    recordedAt,
    changedBy: null,
    changedAt: null,
    source: { kind: invoice.kind, id: invoice.id, number },
  };
}

// The books as invoices, bills and credit notes are worked out from them.
type InvoiceWorld = InvoiceBooks & Books & { creditNotes: readonly StubCreditNote[] };

// Whether a document is a draft: not in the books, and not voided either.
function isDraft(invoice: StubInvoice) {
  return invoice.entryId == null && invoice.voidedAt == null;
}

// A document as the API answers: what it adds up to, what's still owed on it — what's left of its charge
// once the contact's payments have settled their oldest charges first (I7) — and so its status.
function invoiceOf(books: InvoiceWorld, invoice: StubInvoice): Invoice {
  const figures = invoiceFigures(invoice, books.taxRates);
  const contactName = books.contacts.find(one => one.id == invoice.contactId)?.name ?? "";
  const notes = books.creditNotes.filter(note => note.invoiceId == invoice.id && note.voidedAt == null);
  const credits = notes.map(note => ({ id: note.id, number: note.number, date: note.date, total: invoiceFigures(note, books.taxRates).total }));
  // How much of each line its credit notes credit, to three places as quantities are.
  const credited = invoice.lines.map((_, index) => Math.round(notes.reduce((sum, note) => sum + note.lines.filter(line => line.line == index).reduce((within, line) => within + line.quantity, 0), 0) * 1000) / 1000);
  const base = { ...invoice, contactName, net: figures.net, taxes: figures.taxes, total: figures.total, credits, credited };

  if(invoice.voidedAt != null)
    return { ...base, status: "void", owed: 0, payments: [] };

  if(isDraft(invoice))
    return { ...base, status: "draft", owed: 0, payments: [] };

  const owed = settledSide(books, invoice.contactId, DOCUMENT_SIDES[invoice.kind].partySubType).charges.find(charge => charge.entryId == invoice.entryId)?.left ?? 0;
  const payments = invoicePayments(books, invoice.id);
  const late = owed > 0 && invoice.dueDate < SAMPLE_TODAY;
  // Every line credited in full: whatever was paid on it is now the contact's credit.
  const creditedInFull = invoice.lines.every((line, index) => (credited[index] ?? 0) >= line.quantity);

  return { ...base, owed, payments, status: owed == 0 ? creditedInFull ? "credited" : "paid" : late ? "overdue" : owed < figures.total ? "partPaid" : "issued" };
}

// The payments recorded on a document (I7), oldest first: each its entry's cash or bank line.
function invoicePayments(books: Books, invoiceId: number): InvoicePayment[] {
  return books.entries
    .filter(entry => entry.source?.kind == "payment" && entry.source.id == invoiceId)
    .sort((a, b) => -newestFirst(a, b))
    .map(entry => {
      const cash = entry.lines.find(line => books.accounts.find(one => one.id == line.accountId)?.subType == "Cash and bank");
      const account = books.accounts.find(one => one.id == cash?.accountId);

      return {
        entryId: entry.id,
        entryReference: entry.reference,
        date: entry.date,
        amount: (cash?.debit ?? 0) + (cash?.credit ?? 0),
        accountId: cash?.accountId ?? 0,
        accountName: account?.name ?? "An account that's gone",
        reference: cash?.memo ?? "",
        recordedBy: entry.recordedBy,
      };
    });
}

// A quantity a line can have: more than 0, to at most three places (2.5 kg, 0.125 t).
function isQuantity(quantity: number) {
  return Number.isFinite(quantity) && quantity > 0 && quantity <= 1_000_000 && Math.abs(Math.round(quantity * 1000) - quantity * 1000) < 1e-6;
}

// A document's input, checked and tidied (I2): a customer (on an invoice) or a supplier (on a bill); a
// date, not before the books start, and a due date not before it; one line or more, each described, on an
// income account (an expense or asset account on a bill), with a quantity, a price and a tax rate; and a
// total above 0. What the document already had stays allowed though archived since.
function checkInvoice(kind: InvoiceKind, input: InvoiceInput, books: InvoiceBooks & Books, existing: StubInvoice | null): InvoiceInput {
  const side = DOCUMENT_SIDES[kind];
  const contact = books.contacts.find(one => one.id == input.contactId);
  const booksStart = books.entries.find(entry => entry.opening)?.date ?? null;

  if(!contact || contact.kind == side.notParty)
    throw new ApiError(`Choose a ${side.party}.`, "contactId");

  if(contact.archived && contact.id != existing?.contactId)
    throw new ApiError(kind == "invoice" ? `${contact.name} is archived; restore them to invoice them.` : `${contact.name} is archived; restore them to enter their bills.`, "contactId");

  if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date)))
    throw new ApiError(`Enter the ${side.noun}'s date.`, "date");

  if(booksStart && input.date < booksStart)
    throw new ApiError(`${capital(side.nouns)} can't be dated before your books start (${booksStart}).`, "date");

  if(!/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) || Number.isNaN(Date.parse(input.dueDate)) || input.dueDate < input.date)
    throw new ApiError(`Enter a due date on or after the ${side.noun}'s date.`, "dueDate");

  if(!input.lines.length)
    throw new ApiError(`${kind == "invoice" ? "An" : "A"} ${side.noun} needs a line.`, "lines");

  const lines = input.lines.map((line, index): InvoiceLine => {
    const which = input.lines.length > 1 ? `Line ${index + 1}: ` : "";
    const description = line.description.trim();
    const account = books.accounts.find(one => one.id == line.accountId);
    const rate = books.taxRates.find(one => one.id == line.taxRateId);

    if(!description)
      throw new ApiError(`${which}describe what it's for.`, "lines");

    if(!account || !side.lineAccounts(account))
      throw new ApiError(`${which}choose ${side.lineAccountsName}.`, "lines");

    if(account.archived && !existing?.lines.some(old => old.accountId == account.id))
      throw new ApiError(`${which}${account.name} is archived; restore it to use it.`, "lines");

    if(!isQuantity(line.quantity))
      throw new ApiError(`${which}enter a quantity above 0, to at most three places.`, "lines");

    if(!Number.isSafeInteger(line.price) || line.price < 0)
      throw new ApiError(`${which}enter a price of 0 or more.`, "lines");

    if(!rate || (rate.archived && !existing?.lines.some(old => old.taxRateId == rate.id)))
      throw new ApiError(`${which}choose a tax rate.`, "lines");

    return { description, accountId: line.accountId, quantity: line.quantity, price: line.price, taxRateId: line.taxRateId };
  });

  if(invoiceFigures({ lines, pricesIncludeTax: input.pricesIncludeTax }, books.taxRates).total <= 0)
    throw new ApiError(`The ${side.noun} adds up to nothing: give a line a price.`, "lines");

  return { contactId: contact.id, date: input.date, dueDate: input.dueDate, pricesIncludeTax: input.pricesIncludeTax, lines, notes: input.notes.trim() };
}

// A supplier's own number for a bill or credit note (I8): required, at most 40 characters, and not one
// they've already used for another of the same.
function checkSupplierNumber(number: string, contactId: number, used: readonly { id: number; contactId: number; number: string | null }[], existingId: number | null, books: InvoiceBooks, what: string) {
  const trimmed = number.trim();
  const supplier = books.contacts.find(one => one.id == contactId)?.name ?? "This supplier";

  if(!trimmed)
    throw new ApiError(`Enter the supplier's number for the ${what}.`, "number");

  if(trimmed.length > 40)
    throw new ApiError("Keep the number to 40 characters.", "number");

  if(used.some(one => one.id != existingId && one.contactId == contactId && one.number?.toLowerCase() == trimmed.toLowerCase()))
    throw new ApiError(`${supplier}${supplier.endsWith("s") ? "'" : "'s"} ${what} ${trimmed} is already in.`, "number");

  return trimmed;
}

// The session's books, as invoices and bills are worked out from them.
function invoiceBooks() {
  const { currency, accounts, entries, contacts, taxRates, invoices, creditNotes } = sessionBooks();

  return { books: { accounts, entries, contacts, taxRates, creditNotes, base: currency }, entries, invoices, creditNotes };
}

// The document of a kind with `id`, for a change to it, and where it's kept.
function sessionInvoice(kind: InvoiceKind, id: number) {
  const { books, entries, invoices } = invoiceBooks();
  const index = invoices.findIndex(one => one.id == id && one.kind == kind);
  const found = invoices[index];

  if(!found)
    throw new ApiError(`This ${DOCUMENT_SIDES[kind].noun} no longer exists.`);

  return { books, entries, invoices, found, index };
}

// One document of a kind, or null.
function oneInvoice(kind: InvoiceKind, id: number) {
  const { books, invoices } = invoiceBooks();
  const found = invoices.find(one => one.id == id && one.kind == kind);

  return found ? invoiceOf(books, found) : null;
}

export function invoice(id: number) {
  return respond((): Invoice | null => oneInvoice("invoice", id));
}

// The cash or bank account the latest payment recorded on a kind's documents went into (or was paid
// from), for Record payment to start on (I7); null when none has been recorded yet.
export function paymentAccount(kind: InvoiceKind) {
  return respond((): number | null => {
    const { books } = invoiceBooks();
    const latest = books.entries
      .filter(entry => entry.source?.kind == "payment" && entry.source.on == kind)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || b.id - a.id)[0];

    return latest?.lines.find(line => books.accounts.find(one => one.id == line.accountId)?.subType == "Cash and bank")?.accountId ?? null;
  });
}

export function bill(id: number) {
  return respond((): Invoice | null => oneInvoice("bill", id));
}

const INVOICES_PER_PAGE = 25;

// Whether a document is one the list's Show picks.
function shows(invoice: Invoice, show: InvoiceShow) {
  switch(show) {
    case "all":
      return true;
    case "awaiting":
      return invoice.status == "issued" || invoice.status == "partPaid";
    // Nothing owed: paid, or credited in full.
    case "paid":
      return invoice.status == "paid" || invoice.status == "credited";
    default:
      return invoice.status == show;
  }
}

// A page of a kind's documents (I11): what's owed on them, and of it what's overdue.
function invoicePage(kind: InvoiceKind, filters: InvoiceFilters): InvoicePage {
  if(DOCUMENT_SIDES[kind].fails())
    throw new ApiError(`The ${DOCUMENT_SIDES[kind].nouns} couldn't be loaded.`);

  const { books, invoices } = invoiceBooks();
  const search = filters.search.trim().toLowerCase();
  const all = invoices.filter(one => one.kind == kind).map(one => invoiceOf(books, one));
  const matching = all
    .filter(one => (!filters.from || one.date >= filters.from) && (!filters.to || one.date <= filters.to))
    .filter(one => !search || (one.number ?? "").toLowerCase().includes(search) || one.contactName.toLowerCase().includes(search))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const shown = matching.filter(one => shows(one, filters.show));
  const pages = Math.max(1, Math.ceil(shown.length / INVOICES_PER_PAGE));
  const page = Math.min(Math.max(1, filters.page), pages);
  const count = (show: InvoiceShow) => matching.filter(one => shows(one, show)).length;

  return {
    currency: books.base,
    rows: shown.slice((page - 1) * INVOICES_PER_PAGE, page * INVOICES_PER_PAGE),
    total: shown.length,
    counts: { all: count("all"), draft: count("draft"), awaiting: count("awaiting"), overdue: count("overdue"), paid: count("paid"), void: count("void") },
    owed: all.reduce((sum, one) => sum + one.owed, 0),
    overdue: all.filter(one => one.status == "overdue").reduce((sum, one) => sum + one.owed, 0),
    recorded: all.length,
    page,
    pageSize: INVOICES_PER_PAGE,
    today: SAMPLE_TODAY,
  };
}

export function invoices(filters: InvoiceFilters) {
  return respond((): InvoicePage => invoicePage("invoice", filters));
}

export function bills(filters: InvoiceFilters) {
  return respond((): InvoicePage => invoicePage("bill", filters));
}

// Saves a draft (I6): not in the books. An invoice has no number until it's issued (I8); a bill has the
// supplier's own.
function createDocument(kind: InvoiceKind, input: InvoiceInput, number: string | null) {
  requireRecorder();

  const { books, invoices } = invoiceBooks();
  const created: StubInvoice = {
    ...checkInvoice(kind, input, books, null),
    id: Math.max(0, ...invoices.map(one => one.id)) + 1,
    kind,
    number: null,
    entryId: null,
    createdBy: signedInName(),
    issuedBy: null,
    issuedAt: null,
    changedBy: null,
    changedAt: null,
    voidedBy: null,
    voidedAt: null,
    sentBy: null,
    sentAt: null,
  };

  if(number !== null)
    created.number = checkSupplierNumber(number, created.contactId, invoices.filter(one => one.kind == "bill"), null, books, "bill");

  invoices.push(created);

  return invoiceOf(books, created);
}

export function createInvoice(input: InvoiceInput) {
  return respond((): Invoice => createDocument("invoice", input, null));
}

export function createBill(input: BillInput) {
  return respond((): Invoice => createDocument("bill", input, input.number));
}

// Saves a draft's changes; or, once it's in the books, a document's (I6), while nothing's paid on it, its
// entry rewritten, neither its date nor its new one in the locked period (S7).
function updateDocument(kind: InvoiceKind, id: number, input: InvoiceInput, number: string | null) {
  requireRecorder();

  const { books, entries, invoices, found, index } = sessionInvoice(kind, id);
  const supplierNumber = (contactId: number) => number === null ? found.number : checkSupplierNumber(number, contactId, invoices.filter(one => one.kind == "bill"), found.id, books, "bill");

  if(isDraft(found)) {
    const checked = checkInvoice(kind, input, books, found);

    invoices[index] = { ...found, ...checked, number: supplierNumber(checked.contactId) };

    return invoiceOf(books, invoices[index]);
  }

  requireChangeable(books, found, "changed");

  const checked = checkInvoice(kind, input, books, found);
  const { lockDate } = currentOrganization();

  if(isLocked(checked.date, lockDate))
    throw new ApiError(`The books are locked up to ${lockDate}: date it later.`, "date");

  const entryIndex = entries.findIndex(one => one.id == found.entryId);
  const entry = entries[entryIndex];
  const changedAt = new Date().toISOString();
  const changed: StubInvoice = { ...found, ...checked, number: supplierNumber(checked.contactId), changedBy: signedInName(), changedAt };

  if(!entry)
    throw new ApiError(`${found.number}'s entry is missing.`);

  entries[entryIndex] = { ...invoiceEntry(changed, books, entry.id, entry.recordedBy, entry.recordedAt), changedBy: changed.changedBy, changedAt };
  invoices[index] = changed;

  return invoiceOf(books, changed);
}

export function updateInvoice(id: number, input: InvoiceInput) {
  return respond((): Invoice => updateDocument("invoice", id, input, null));
}

export function updateBill(id: number, input: BillInput) {
  return respond((): Invoice => updateDocument("bill", id, input, input.number));
}

// Refuses changing or voiding a document in the books (I6) once it's void, once anything's paid on it — a
// payment recorded on it, a credit note, or a payment entered in Transactions that settles it — or while
// it's in the locked period (S7).
function requireChangeable(books: InvoiceWorld, invoice: StubInvoice, doing: string) {
  const current = invoiceOf(books, invoice);
  const { lockDate } = currentOrganization();

  if(current.status == "void")
    throw new ApiError(`${invoice.number} is void, so it can't be ${doing}.`);

  if(current.credits.length)
    throw new ApiError(`${invoice.number} has a credit note, so it can't be ${doing}.`);

  if(current.owed < current.total)
    throw new ApiError(`Something's paid on ${invoice.number}, so it can't be ${doing}.`);

  if(isLocked(invoice.date, lockDate))
    throw new ApiError(`The books are locked up to ${lockDate}, so ${invoice.number} can't be ${doing}.`);
}

// Removes a draft for good; one in the books stays there.
function deleteDocument(kind: InvoiceKind, id: number) {
  requireRecorder();

  const { invoices, found, index } = sessionInvoice(kind, id);

  if(!isDraft(found))
    throw new ApiError(`${found.number} has been ${DOCUMENT_SIDES[kind].issued}, so it stays in the books.`);

  invoices.splice(index, 1);
}

export function deleteInvoice(id: number) {
  return respond((): void => deleteDocument("invoice", id));
}

export function deleteBill(id: number) {
  return respond((): void => deleteDocument("bill", id));
}

// The number the next invoice is issued with (I8): the next as Books shows it, past any number an
// invoice or an entry already has.
function nextInvoiceNumber(organization: StubOrganization, entries: readonly Entry[], invoices: readonly StubInvoice[]) {
  const taken = new Set([...entries.map(entry => entry.reference.toLowerCase()), ...invoices.flatMap(one => one.kind == "invoice" && one.number ? [one.number.toLowerCase()] : [])]);
  let next = booksOf(organization).nextInvoice;

  while(taken.has(`${organization.invoicePrefix}${String(next).padStart(4, "0")}`.toLowerCase()))
    next++;

  return next;
}

// Puts a draft in the books (I5): checked again and given its entry — an invoice issued, numbered from
// Books (I8); a bill entered, under the supplier's number. Not dated on or before the lock date (S7).
function issueDocument(kind: InvoiceKind, id: number) {
  requireRecorder();

  const side = DOCUMENT_SIDES[kind];
  const { books, entries, invoices, found, index } = sessionInvoice(kind, id);

  if(!isDraft(found))
    throw new ApiError(`${found.number} has already been ${side.issued}.`);

  const checked = checkInvoice(kind, found, books, found);
  const { lockDate } = currentOrganization();

  if(isLocked(checked.date, lockDate))
    throw new ApiError(`The books are locked up to ${lockDate}: date it later to ${side.issue} it.`, "date");

  const next = kind == "invoice" ? nextInvoiceNumber(currentOrganization(), entries, invoices) : 0;
  const number = kind == "invoice" ? `${currentOrganization().invoicePrefix}${String(next).padStart(4, "0")}` : found.number;
  const entryId = Math.max(0, ...entries.map(one => one.id)) + 1;
  const issuedAt = new Date().toISOString();
  const issued: StubInvoice = { ...found, ...checked, number, entryId, issuedBy: signedInName(), issuedAt };

  entries.push(invoiceEntry(issued, books, entryId, signedInName(), issuedAt));
  invoices[index] = issued;

  if(kind == "invoice") {
    changeWorld(current => {
      const organization = currentOrganization(current);

      if(organization.nextInvoice != null && next >= organization.nextInvoice)
        organization.nextInvoice = next + 1;
    });
  }

  return invoiceOf(books, issued);
}

export function issueInvoice(id: number) {
  return respond((): Invoice => issueDocument("invoice", id));
}

export function enterBill(id: number) {
  return respond((): Invoice => issueDocument("bill", id));
}

// Voids a document in the books (I6) while nothing's paid on it: its entry comes out of the books; it
// stays, marked void, and its number isn't used again (I8).
function voidDocument(kind: InvoiceKind, id: number) {
  requireRecorder();

  const { books, entries, invoices, found, index } = sessionInvoice(kind, id);

  if(isDraft(found))
    throw new ApiError("A draft isn't in the books: delete it instead.");

  requireChangeable(books, found, "voided");

  const voided: StubInvoice = { ...found, entryId: null, voidedBy: signedInName(), voidedAt: new Date().toISOString() };
  const entryIndex = entries.findIndex(one => one.id == found.entryId);

  if(entryIndex != -1)
    entries.splice(entryIndex, 1);

  invoices[index] = voided;

  return invoiceOf(books, voided);
}

export function voidInvoice(id: number) {
  return respond((): Invoice => voidDocument("invoice", id));
}

export function voidBill(id: number) {
  return respond((): Invoice => voidDocument("bill", id));
}

// Marks an invoice in the books as sent to the customer (I10): today, and who. It doesn't touch the
// books, so a paid invoice, or one in the locked period, can be marked too.
export function markSent(id: number) {
  return respond((): Invoice => {
    requireRecorder();

    const { books, invoices, found, index } = sessionInvoice("invoice", id);

    if(isDraft(found))
      throw new ApiError("Issue the invoice before marking it as sent.");

    if(found.voidedAt != null)
      throw new ApiError(`${found.number} is void.`);

    if(found.sentAt != null)
      throw new ApiError(`${found.number} is already marked as sent.`);

    invoices[index] = { ...found, sentBy: signedInName(), sentAt: new Date().toISOString() };

    return invoiceOf(books, invoices[index]);
  });
}

// Clears an invoice's being sent (I10), if it was marked by mistake.
export function markNotSent(id: number) {
  return respond((): Invoice => {
    requireRecorder();

    const { books, invoices, found, index } = sessionInvoice("invoice", id);

    if(found.sentAt == null)
      throw new ApiError(`${found.number ?? "This invoice"} isn't marked as sent.`);

    invoices[index] = { ...found, sentBy: null, sentAt: null };

    return invoiceOf(books, invoices[index]);
  });
}

// Who a printed invoice or credit note is from and to (I9): the organization's details, which only its
// owner and admins can change, and the contact's. Anyone in the organization reads them, since everyone
// can download an invoice (I12).
export function documentParties(contactId: number) {
  return respond((): DocumentParties => {
    const organization = currentOrganization();
    const contact = sessionBooks().contacts.find(one => one.id == contactId);

    if(!contact)
      throw new ApiError("This contact no longer exists.");

    return {
      currency: organization.currency,
      from: { name: organization.name, address: organization.address, phone: organization.phone, email: organization.email, tin: organization.tin, vatNumber: organization.vatNumber },
      to: { name: contact.name, address: contact.address, phone: contact.phone, email: contact.email, tin: contact.tin, vatNumber: "" },
    };
  });
}

// An amount written out for a refusal: "6,649.80".
function amountWords(amount: number) {
  return new Intl.NumberFormat("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount / 100);
}

// Records a payment on an invoice or bill in the books (I7): a date not before the document's nor in the
// locked period (S7); an amount above 0 and no more than what's owed on it (a larger payment is entered in
// Transactions, settling the contact's oldest documents first); a cash or bank account in the base
// currency (I4) that isn't archived; and an optional reference. It makes an entry, numbered as journal
// entries are (S8) — for an invoice, the account debited and Accounts receivable credited; for a bill,
// Accounts payable debited and the account credited — naming the contact, marked as a payment on the
// document so that it settles that one first.
export function recordPayment(id: number, input: PaymentInput) {
  return respond((): Invoice => {
    requireRecorder();

    const { books, entries, invoices } = invoiceBooks();
    const found = invoices.find(one => one.id == id);

    if(!found)
      throw new ApiError("This invoice or bill no longer exists.");

    const side = DOCUMENT_SIDES[found.kind];
    const current = invoiceOf(books, found);
    const party = partyAccount(books.accounts, found.kind);
    const account = books.accounts.find(one => one.id == input.accountId);
    const reference = input.reference.trim();
    const { lockDate } = currentOrganization();

    if(isDraft(found))
      throw new ApiError(`${capital(side.issue)} the ${side.noun} before recording a payment on it.`);

    if(current.status == "void")
      throw new ApiError(`${found.number} is void.`);

    if(current.owed <= 0)
      throw new ApiError(`Nothing is owed on ${found.number}.`);

    if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date)))
      throw new ApiError("Enter the day it was paid.", "date");

    if(input.date < found.date)
      throw new ApiError(`A payment can't be dated before its ${side.noun}.`, "date");

    if(isLocked(input.date, lockDate))
      throw new ApiError(`The books are locked up to ${lockDate}: date it later.`, "date");

    if(!Number.isInteger(input.amount) || input.amount <= 0)
      throw new ApiError("Enter an amount above 0.", "amount");

    if(input.amount > current.owed)
      throw new ApiError(`Only ${amountWords(current.owed)} is owed on ${found.number}. A larger payment goes in Transactions, where it settles the ${side.party}'s oldest ${side.nouns} first.`, "amount");

    if(!account || account.subType != "Cash and bank" || account.archived)
      throw new ApiError(`Choose the cash or bank account it ${side.paidInto}.`, "accountId");

    if(account.currency != books.base)
      throw new ApiError(found.kind == "invoice" ? `Payments on invoices go into ${books.base} accounts.` : `Payments on bills come from ${books.base} accounts.`, "accountId");

    if(reference.length > 60)
      throw new ApiError("Keep the reference to 60 characters.", "reference");

    if(!party)
      throw new ApiError(`Add a ${side.partySubType} account to your chart first.`);

    const number = found.number ?? "";
    const organization = currentOrganization();
    const entry: Entry = {
      id: Math.max(0, ...entries.map(one => one.id)) + 1,
      date: input.date,
      reference: suggestedReference(organization),
      description: side.paymentDescription(current.contactName),
      lines: [
        { accountId: account.id, memo: reference, ...posting(input.amount, side.debitsParty), contactId: null, dueDate: null },
        { accountId: party.id, memo: number, ...posting(input.amount, !side.debitsParty), contactId: found.contactId, dueDate: null },
      ],
      rate: null,
      opening: false,
      recordedBy: signedInName(),
      recordedAt: new Date().toISOString(),
      changedBy: null,
      changedAt: null,
      source: { kind: "payment", id: found.id, number, on: found.kind },
    };

    entries.push(entry);
    advanceReference(entry.reference);

    return invoiceOf(books, found);
  });
}

// Removes a payment recorded on an invoice or bill (I7), taking its entry out, unless it's in the locked
// period (S7).
export function removePayment(entryId: number) {
  return respond((): Invoice => {
    requireRecorder();

    const { books, entries, invoices } = invoiceBooks();
    const index = entries.findIndex(one => one.id == entryId);
    const entry = entries[index];
    const found = invoices.find(one => entry?.source?.kind == "payment" && one.id == entry.source.id);

    if(!entry || !found)
      throw new ApiError("This payment no longer exists.");

    requireUnlocked(entry, "removed");
    entries.splice(index, 1);

    return invoiceOf(books, found);
  });
}

// ---------- Credit notes (I1) ----------

// A credit note as the API answers: its document's number, the contact's name, what it adds up to, and
// whether it's void.
function creditNoteOf(books: InvoiceWorld, invoices: readonly StubInvoice[], note: StubCreditNote): CreditNote {
  const figures = invoiceFigures(note, books.taxRates);

  return {
    ...note,
    invoiceNumber: invoices.find(one => one.id == note.invoiceId)?.number ?? "",
    contactName: books.contacts.find(one => one.id == note.contactId)?.name ?? "",
    net: figures.net,
    taxes: figures.taxes,
    total: figures.total,
    status: note.voidedAt == null ? "issued" : "void",
  };
}

// The entry a credit note makes (I1): its document's reversed for its amounts — on an invoice's, each
// line's account and each rate's Tax account debited against Accounts receivable credited with the total;
// on a bill's, Accounts payable debited against them — naming the contact; its reference its number.
function creditNoteEntry(note: StubCreditNote, books: InvoiceWorld, invoiceNumber: string, id: number): Entry {
  const contact = books.contacts.find(one => one.id == note.contactId);
  const side = DOCUMENT_SIDES[note.kind];

  return {
    id,
    date: note.date,
    reference: note.number,
    description: side.creditDescription(contact?.name ?? `a ${side.party}`),
    lines: documentLines({ ...note, dueDate: null }, books, invoiceNumber, true),
    rate: null,
    opening: false,
    recordedBy: note.issuedBy,
    recordedAt: note.issuedAt,
    changedBy: null,
    changedAt: null,
    source: { kind: "credit", id: note.id, number: note.number, invoiceId: note.invoiceId, invoiceNumber, on: note.kind },
  };
}

// The number the next credit note takes (I8): the next as Books shows it, past any number a credit note
// of ours or an entry already has.
function nextCreditNoteNumber(organization: StubOrganization, entries: readonly Entry[], creditNotes: readonly StubCreditNote[]) {
  const taken = new Set([...entries.map(entry => entry.reference.toLowerCase()), ...creditNotes.flatMap(note => note.kind == "invoice" ? [note.number.toLowerCase()] : [])]);
  let next = booksOf(organization).nextCreditNote;

  while(taken.has(`${organization.creditNotePrefix}${String(next).padStart(4, "0")}`.toLowerCase()))
    next++;

  return next;
}

// Which credit notes the list's Show picks.
function showsCreditNote(note: CreditNote, show: CreditNoteShow) {
  return show == "all" || note.status == show;
}

// A page of credit notes of a kind: ours, made from invoices, or suppliers', made from bills.
function creditNotePage(kind: InvoiceKind, filters: CreditNoteFilters): CreditNotePage {
  if(stub.failCreditNotes)
    throw new ApiError("The credit notes couldn't be loaded.");

  const { books, invoices, creditNotes } = invoiceBooks();
  const search = filters.search.trim().toLowerCase();
  const all = creditNotes.filter(note => note.kind == kind).map(note => creditNoteOf(books, invoices, note));
  const matching = all
    .filter(one => (!filters.from || one.date >= filters.from) && (!filters.to || one.date <= filters.to))
    .filter(one => !search || [one.number, one.invoiceNumber, one.contactName].some(text => text.toLowerCase().includes(search)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const shown = matching.filter(one => showsCreditNote(one, filters.show));
  const pages = Math.max(1, Math.ceil(shown.length / INVOICES_PER_PAGE));
  const page = Math.min(Math.max(1, filters.page), pages);
  const count = (show: CreditNoteShow) => matching.filter(one => showsCreditNote(one, show)).length;

  return {
    currency: books.base,
    rows: shown.slice((page - 1) * INVOICES_PER_PAGE, page * INVOICES_PER_PAGE),
    total: shown.length,
    counts: { all: count("all"), issued: count("issued"), void: count("void") },
    recorded: all.length,
    page,
    pageSize: INVOICES_PER_PAGE,
  };
}

export function creditNotes(filters: CreditNoteFilters) {
  return respond((): CreditNotePage => creditNotePage("invoice", filters));
}

export function supplierCreditNotes(filters: CreditNoteFilters) {
  return respond((): CreditNotePage => creditNotePage("bill", filters));
}

export function creditNote(id: number) {
  return respond((): CreditNote | null => {
    const { books, invoices, creditNotes } = invoiceBooks();
    const found = creditNotes.find(one => one.id == id);

    return found ? creditNoteOf(books, invoices, found) : null;
  });
}

// Credits a document in the books (I1): a date not before the document's nor in the locked period (S7); a
// reason; and for its lines, quantities of 0 or more, to three places, no more than each has left to
// credit, at least one above 0. A credit note on an invoice is numbered from Books (I8); a supplier's has
// their own number (`number`). It's in the books at once: its entry settles the document first, and a
// credit beyond what's owed on it stays with the contact, settling their oldest charges.
function createDocumentCredit(kind: InvoiceKind, invoiceId: number, input: CreditNoteInput, number: string | null) {
  requireRecorder();

  const side = DOCUMENT_SIDES[kind];
  const { books, entries, invoices, creditNotes } = invoiceBooks();
  const invoice = invoices.find(one => one.id == invoiceId && one.kind == kind);
  const reason = input.reason.trim();
  const { lockDate } = currentOrganization();

  if(!invoice)
    throw new ApiError(`This ${side.noun} no longer exists.`);

  const current = invoiceOf(books, invoice);

  if(current.status == "draft")
    throw new ApiError(`${capital(side.issue)} the ${side.noun} before crediting it.`);

  if(current.status == "void")
    throw new ApiError(`${invoice.number} is void, so there's nothing to credit.`);

  if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date)))
    throw new ApiError("Enter the credit note's date.", "date");

  if(input.date < invoice.date)
    throw new ApiError(`A credit note can't be dated before its ${side.noun}.`, "date");

  if(isLocked(input.date, lockDate))
    throw new ApiError(`The books are locked up to ${lockDate}: date it later.`, "date");

  if(!reason)
    throw new ApiError("Say why it's credited.", "reason");

  if(reason.length > 200)
    throw new ApiError("Keep the reason to 200 characters.", "reason");

  const lines = input.lines.flatMap((asked): CreditNoteLine[] => {
    const line = invoice.lines[asked.line];
    const left = Math.round(((line?.quantity ?? 0) - (current.credited[asked.line] ?? 0)) * 1000) / 1000;
    const which = invoice.lines.length > 1 ? `Line ${asked.line + 1}: ` : "";

    if(!line)
      throw new ApiError(`Credit the ${side.noun}'s own lines.`, "lines");

    if(asked.quantity == 0)
      return [];

    if(!isQuantity(asked.quantity))
      throw new ApiError(`${which}enter a quantity of 0 or more, to at most three places.`, "lines");

    if(asked.quantity > left)
      throw new ApiError(`${which}${left == 0 ? "it's all credited already." : `only ${left} left to credit.`}`, "lines");

    return [{ ...line, quantity: asked.quantity, line: asked.line }];
  });

  if(!lines.length)
    throw new ApiError("Credit at least one line.", "lines");

  if(invoiceFigures({ lines, pricesIncludeTax: invoice.pricesIncludeTax }, books.taxRates).total <= 0)
    throw new ApiError("The credit adds up to nothing: credit a line with a price.", "lines");

  const organization = currentOrganization();
  const next = number === null ? nextCreditNoteNumber(organization, entries, creditNotes) : 0;
  const entryId = Math.max(0, ...entries.map(one => one.id)) + 1;
  const note: StubCreditNote = {
    id: Math.max(0, ...creditNotes.map(one => one.id)) + 1,
    kind,
    number: number === null
      ? `${organization.creditNotePrefix}${String(next).padStart(4, "0")}`
      : checkSupplierNumber(number, invoice.contactId, creditNotes.filter(one => one.kind == "bill"), null, books, "credit note"),
    invoiceId: invoice.id,
    contactId: invoice.contactId,
    date: input.date,
    reason,
    pricesIncludeTax: invoice.pricesIncludeTax,
    lines,
    entryId,
    issuedBy: signedInName(),
    issuedAt: new Date().toISOString(),
    voidedBy: null,
    voidedAt: null,
  };

  entries.push(creditNoteEntry(note, books, invoice.number ?? "", entryId));
  creditNotes.push(note);

  if(number === null) {
    changeWorld(world => {
      const changing = currentOrganization(world);

      if(changing.nextCreditNote != null && next >= changing.nextCreditNote)
        changing.nextCreditNote = next + 1;
    });
  }

  return creditNoteOf(books, invoices, note);
}

export function createCreditNote(invoiceId: number, input: CreditNoteInput) {
  return respond((): CreditNote => createDocumentCredit("invoice", invoiceId, input, null));
}

export function createSupplierCreditNote(billId: number, input: SupplierCreditNoteInput) {
  return respond((): CreditNote => createDocumentCredit("bill", billId, input, input.number));
}

// Voids a credit note (I1), unless it's in the locked period (S7): its entry comes out, so what it credited
// is owed again; it stays, marked void, and its number isn't used again (I8).
export function voidCreditNote(id: number) {
  return respond((): CreditNote => {
    requireRecorder();

    const { books, entries, invoices, creditNotes } = invoiceBooks();
    const index = creditNotes.findIndex(one => one.id == id);
    const found = creditNotes[index];
    const { lockDate } = currentOrganization();

    if(!found)
      throw new ApiError("This credit note no longer exists.");

    if(found.voidedAt != null)
      throw new ApiError(`${found.number} is already void.`);

    if(isLocked(found.date, lockDate))
      throw new ApiError(`The books are locked up to ${lockDate}, so ${found.number} can't be voided.`);

    const entryIndex = entries.findIndex(one => one.id == found.entryId);

    if(entryIndex != -1)
      entries.splice(entryIndex, 1);

    const voided: StubCreditNote = { ...found, entryId: null, voidedBy: signedInName(), voidedAt: new Date().toISOString() };

    creditNotes[index] = voided;

    return creditNoteOf(books, invoices, voided);
  });
}

// ---------- Reports (P) ----------

const DAY = 24 * 60 * 60 * 1000;

// The dates a report covers (P3), and those it's compared with (P4). Whole months, quarters and years,
// following the fiscal year (which starts in the month `yearStart`, S14); year to date runs from its start
// to `today`. The period before is the month, quarter or year before (for year to date, as far into the
// fiscal year before; for a custom period, as many days just before it); last year is a year earlier.
function reportRange(options: RangeOptions, today: string, yearStart: number) {
  const { year, month, day } = dateParts(today);
  const into = (month - yearStart + 12) % 12;
  const span = (startMonth: number, months: number) => ({ from: isoDate(Date.UTC(year, startMonth - 1, 1)), to: isoDate(Date.UTC(year, startMonth - 1 + months, 0)) });
  const earlier = (range: { from: string; to: string }, months: number) => ({ from: shiftMonths(range.from, -months), to: monthEnd(range.to, -months) });
  let current: { from: string; to: string };
  let previous: { from: string; to: string };

  switch(options.period) {
    case "this-month":
    case "last-month":
      current = span(month - (options.period == "last-month" ? 1 : 0), 1);
      previous = earlier(current, 1);
      break;
    case "this-quarter":
    case "last-quarter":
      current = span(month - into % 3 - (options.period == "last-quarter" ? 3 : 0), 3);
      previous = earlier(current, 3);
      break;
    case "this-year":
    case "last-year":
      current = span(month - into - (options.period == "last-year" ? 12 : 0), 12);
      previous = earlier(current, 12);
      break;
    case "year-to-date":
      current = { from: isoDate(Date.UTC(year, month - into - 1, 1)), to: isoDate(Date.UTC(year, month - 1, day)) };
      previous = { from: shiftMonths(current.from, -12), to: shiftMonths(current.to, -12) };
      break;
    case "custom": {
      const from = options.from ?? today;
      const to = options.to && options.to >= from ? options.to : from;
      const length = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);

      current = { from, to };
      previous = { from: isoDate(Date.parse(`${from}T00:00:00Z`) - length - DAY), to: isoDate(Date.parse(`${from}T00:00:00Z`) - DAY) };
      break;
    }
  }

  const compared = options.compare == "previous" ? previous : options.compare == "year" ? { from: shiftMonths(current.from, -12), to: shiftMonths(current.to, -12) } : null;

  return compared ? [current, compared] : [current];
}

// A day `months` months on (or back), the same day of the month, or its last if it's shorter.
function shiftMonths(date: string, months: number) {
  const { year, month, day } = dateParts(date);
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();

  return isoDate(Date.UTC(year, month - 1 + months, Math.min(day, last)));
}

// The last day of the month `months` months on from a day's.
function monthEnd(date: string, months: number) {
  const { year, month } = dateParts(date);

  return isoDate(Date.UTC(year, month + months, 0));
}

// The day before a day.
function dayBefore(date: string) {
  return isoDate(Date.parse(`${date}T00:00:00Z`) - DAY);
}

// The first day of the fiscal year a day falls in.
function fiscalYearStart(date: string, yearStart: number) {
  const { year, month } = dateParts(date);

  return isoDate(Date.UTC(year, month - 1 - (month - yearStart + 12) % 12, 1));
}

// What the accounts in other currencies are worth on a day at the latest rate then, less what they were
// recorded at (P10): positive, an unrealised gain.
function revaluation(books: Books, to: string) {
  return books.accounts
    .filter(account => account.currency != books.base)
    .reduce((sum, account) => {
      const { base, recorded } = accountTotals(books, account, to);

      return sum + base - recorded;
    }, 0);
}

// Income less expenses over a period (either end open), in the base currency, without revaluation.
function profitBetween(books: Books, from: string | undefined, to: string) {
  return -typeTotal(books, { type: "income", from, to }) - typeTotal(books, { type: "expense", from, to });
}

// The unrealised exchange gain over a period: how much more the accounts in other currencies are worth
// at its end than the day before it starts, beyond what was recorded.
function unrealisedGain(books: Books, from: string, to: string) {
  return revaluation(books, to) - revaluation(books, dayBefore(from));
}

// A section of a statement: its sub-types' groups (in the type's order, empty ones left out), each with its
// rows and totals, and the section's totals. An archived account with nothing in any column is left out.
function statementSection(label: string, groups: readonly { label: string; rows: readonly StatementRow[] }[], width: number): StatementSection {
  const sum = (rows: readonly StatementRow[]) => Array.from({ length: width }, (_, index) => rows.reduce((total, row) => total + (row.amounts[index] ?? 0), 0));
  const built = groups.filter(group => group.rows.length).map(group => ({ label: group.label, rows: group.rows, totals: sum(group.rows) }));

  return { label, groups: built, totals: sum(built.flatMap(group => group.rows)) };
}

// The rows of a type's accounts under a sub-type, in code order, each with its amount in each column.
function accountRows(books: Books, type: AccountType, subType: string, amount: (account: Account, column: number) => number, width: number): StatementRow[] {
  return books.accounts
    .filter(account => account.type == type && account.subType == subType)
    .sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""))
    .map(account => ({ accountId: account.id, code: account.code, name: account.name, amounts: Array.from({ length: width }, (_, column) => amount(account, column)), archived: account.archived }))
    .filter(row => !row.archived || row.amounts.some(Boolean))
    .map(({ accountId, code, name, amounts }) => ({ accountId, code, name, amounts }));
}

const sumOf = (a: readonly number[], b: readonly number[], sign = 1) => a.map((value, index) => value + sign * (b[index] ?? 0));

export function profitAndLoss(options: RangeOptions) {
  return respond((): ProfitAndLoss => {
    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const columns = reportRange(options, SAMPLE_TODAY, currentOrganization().fiscalYearStart);
    const width = columns.length;
    const amount = (sign: number) => (account: Account, column: number) => {
      const range = columns[column];

      return range ? sign * typeTotal(books, { accounts: [account.id], from: range.from, to: range.to }) : 0;
    };
    const gains = columns.map(range => unrealisedGain(books, range.from, range.to));
    const gain = gains.some(Boolean) ? (gains[0] ?? 0) >= 0 ? "income" : "expense" : null;
    const worked: StatementRow = { accountId: null, code: null, name: gain == "expense" ? "Unrealised exchange loss" : "Unrealised exchange gain", amounts: gains.map(value => gain == "expense" ? -value : value) };
    const groups = (type: AccountType, subTypes: readonly string[], other: string) => subTypes.map(subType => ({
      label: subType,
      rows: [...accountRows(books, type, subType, amount(type == "income" ? -1 : 1), width), ...gain == type && subType == other ? [worked] : []],
    }));
    const expenseTypes = ACCOUNT_TYPES.expense.subTypes;
    const income = statementSection("Income", groups("income", ACCOUNT_TYPES.income.subTypes, "Other income"), width);
    const costOfSales = statementSection("Cost of sales", groups("expense", expenseTypes.filter(subType => subType == "Cost of sales"), ""), width);
    const expenses = statementSection("Expenses", groups("expense", expenseTypes.filter(subType => subType != "Cost of sales"), "Other expenses"), width);
    const grossProfit = sumOf(income.totals, costOfSales.totals, -1);
    const first = columns[0];

    return {
      currency,
      columns,
      income,
      costOfSales,
      expenses,
      grossProfit,
      netProfit: sumOf(grossProfit, expenses.totals, -1),
      recorded: first != null && entries.some(entry => !entry.opening && entry.date >= first.from && entry.date <= first.to),
    };
  });
}

export function balanceSheet(options: AsAtOptions) {
  return respond((): BalanceSheet => {
    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const yearStart = currentOrganization().fiscalYearStart;
    const asAt = options.asAt ?? SAMPLE_TODAY;
    const days = options.compare == "previous" ? [asAt, shiftMonths(asAt, -1)] : options.compare == "year" ? [asAt, shiftMonths(asAt, -12)] : [asAt];
    const width = days.length;
    const amount = (sign: number) => (account: Account, column: number) => sign * accountTotals(books, account, days[column] ?? asAt).base;
    const groups = (type: AccountType, sign: number) => ACCOUNT_TYPES[type].subTypes.map(subType => ({ label: subType, rows: accountRows(books, type, subType, amount(sign), width) }));
    // Profit before this fiscal year folds into retained earnings; this year's is current year earnings (P9),
    // each with the unrealised exchange gain over it (P10).
    const earlier = days.map(day => {
      const start = fiscalYearStart(day, yearStart);

      return profitBetween(books, undefined, dayBefore(start)) + revaluation(books, dayBefore(start));
    });
    const current = days.map(day => {
      const start = fiscalYearStart(day, yearStart);

      return profitBetween(books, start, day) + unrealisedGain(books, start, day);
    });
    const equityGroups = groups("equity", -1).map(group => group.label == "Retained earnings" && earlier.some(Boolean)
      ? { ...group, rows: [...group.rows, { accountId: null, code: null, name: "Earlier years' earnings", amounts: earlier }] }
      : group);
    const assets = statementSection("Assets", groups("asset", 1), width);
    const liabilities = statementSection("Liabilities", groups("liability", -1), width);
    const equity = statementSection("Equity", [...equityGroups, { label: "Current year earnings", rows: [{ accountId: null, code: null, name: "Current year earnings", amounts: current }] }], width);

    return {
      currency,
      columns: days.map(day => ({ from: null, to: day })),
      assets,
      liabilities,
      equity,
      liabilitiesAndEquity: sumOf(liabilities.totals, equity.totals),
      recorded: entries.some(entry => entry.date <= asAt),
    };
  });
}

// A balance on a day, as a trial balance shows it: a debit (positive, debit minus credit) or a credit.
function sides(amounts: readonly number[]) {
  return { debit: amounts.map(amount => Math.max(amount, 0)), credit: amounts.map(amount => Math.max(-amount, 0)) };
}

export function trialBalance(options: AsAtOptions) {
  return respond((): TrialBalance => {
    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const yearStart = currentOrganization().fiscalYearStart;
    const asAt = options.asAt ?? SAMPLE_TODAY;
    const days = options.compare == "previous" ? [asAt, shiftMonths(asAt, -1)] : options.compare == "year" ? [asAt, shiftMonths(asAt, -12)] : [asAt];
    const starts = days.map(day => fiscalYearStart(day, yearStart));
    // Debit minus credit on each day: a balance-sheet account's whole balance (at the rate then), an
    // income or expense account's since the fiscal year started.
    const balance = (account: Account) => days.map((day, column) => account.type == "income" || account.type == "expense"
      ? typeTotal(books, { accounts: [account.id], from: starts[column], to: day })
      : accountTotals(books, account, day).base);
    const rows: TrialRow[] = [];
    const worked = (name: string, type: AccountType, subType: string, amounts: readonly number[]) => {
      if(amounts.some(Boolean))
        rows.push({ accountId: null, code: null, name, type, subType, ...sides(amounts) });
    };

    for(const type of ACCOUNT_TYPE_ORDER) {
      for(const account of accounts.filter(one => one.type == type).sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""))) {
        const amounts = balance(account);

        if(!account.archived || amounts.some(Boolean))
          rows.push({ accountId: account.id, code: account.code, name: account.name, type, subType: account.subType, ...sides(amounts) });
      }

      // Profit before the fiscal year, and the unrealised exchange gain over it, as lines of their own.
      if(type == "equity")
        worked("Earlier years' earnings", "equity", "Retained earnings", days.map((_, column) => -(profitBetween(books, undefined, dayBefore(starts[column] ?? asAt)) + revaluation(books, dayBefore(starts[column] ?? asAt)))));

      if(type == "income") {
        const gains = days.map((day, column) => unrealisedGain(books, starts[column] ?? day, day));

        worked((gains[0] ?? 0) < 0 ? "Unrealised exchange loss" : "Unrealised exchange gain", "income", "Other income", gains.map(gain => -gain));
      }
    }

    const total = (side: "debit" | "credit") => days.map((_, column) => rows.reduce((sum, row) => sum + (row[side][column] ?? 0), 0));

    return {
      currency,
      columns: days.map(day => ({ from: null, to: day })),
      rows,
      totals: { debit: total("debit"), credit: total("credit") },
      recorded: entries.some(entry => entry.date <= asAt),
    };
  });
}

export function generalLedger(options: RangeOptions & { accountId: number | null }) {
  return respond((): GeneralLedger => {
    const { currency, accounts, entries } = sessionBooks();
    const yearStart = currentOrganization().fiscalYearStart;
    const columns = reportRange({ ...options, compare: "none" }, SAMPLE_TODAY, yearStart);
    const range = columns[0] ?? { from: SAMPLE_TODAY, to: SAMPLE_TODAY };
    const ordered = [...entries].sort((a, b) => -newestFirst(a, b));
    const ledger: LedgerAccount[] = [];

    for(const account of [...accounts].sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""))) {
      if(options.accountId != null && account.id != options.accountId)
        continue;

      const sign = account.type == "asset" || account.type == "expense" ? 1 : -1;
      // Income and expenses start from the fiscal year's start; the rest from the books' start.
      const since = account.type == "income" || account.type == "expense" ? fiscalYearStart(range.from, yearStart) : "";
      const before = ordered.filter(entry => entry.date >= since && entry.date < range.from).flatMap(entry => entry.lines.filter(line => line.accountId == account.id));
      const within = ordered.filter(entry => entry.date >= range.from && entry.date <= range.to).flatMap(entry => entry.lines.filter(line => line.accountId == account.id).map(line => ({ entry, line })));
      const opening = before.reduce((sum, line) => sum + sign * (line.debit - line.credit), 0);
      let balance = opening;
      const lines = within.map(({ entry, line }): LedgerLine => {
        balance += sign * (line.debit - line.credit);

        return { entryId: entry.id, date: entry.date, reference: entry.reference, description: entry.description, memo: line.memo, debit: line.debit, credit: line.credit, balance };
      });

      if(lines.length || opening || options.accountId != null)
        ledger.push({
          accountId: account.id,
          code: account.code,
          name: account.name,
          currency: account.currency,
          opening,
          lines,
          debit: lines.reduce((sum, line) => sum + line.debit, 0),
          credit: lines.reduce((sum, line) => sum + line.credit, 0),
          closing: balance,
        });
    }

    return {
      currency,
      columns,
      accounts: ledger,
      recorded: entries.some(entry => entry.date >= range.from && entry.date <= range.to),
    };
  });
}

// An account's class in the cash flow statement (P11): its override, or its sub-type's.
function cashFlowOf(account: Account) {
  return account.cashFlow ?? cashFlowBySubType(account.type, account.subType);
}

export function cashFlow(options: RangeOptions) {
  return respond((): CashFlow => {
    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const columns = reportRange(options, SAMPLE_TODAY, currentOrganization().fiscalYearStart);
    const width = columns.length;
    const cashAccounts = accounts.filter(account => account.subType == "Cash and bank");
    const isCash = new Set(cashAccounts.map(account => account.id));
    const cashOn = (day: string) => cashAccounts.reduce((sum, account) => sum + accountTotals(books, account, day).base, 0);
    // What each other account brought into cash and bank (or took out), per column: in an entry with cash
    // lines, each line that isn't cash or bank accounts for the opposite of its own amount, so together
    // they make up the cash that moved. Moves between cash accounts make up nothing, and the opening
    // entry is where the books start, not money moving: its cash is cash at the start.
    const flows = new Map<number, number[]>();

    columns.forEach((range, column) => {
      for(const entry of entries) {
        if(entry.opening || entry.date < range.from || entry.date > range.to || !entry.lines.some(line => isCash.has(line.accountId)))
          continue;

        for(const line of entry.lines) {
          if(isCash.has(line.accountId))
            continue;

          const amounts = flows.get(line.accountId) ?? Array.from({ length: width }, () => 0);

          amounts[column] = (amounts[column] ?? 0) - baseAmount(books, entry, line);
          flows.set(line.accountId, amounts);
        }
      }
    });

    const section = (kind: CashFlowClass): CashFlowSection => {
      const rows = accounts
        .filter(account => !isCash.has(account.id) && cashFlowOf(account) == kind && flows.get(account.id)?.some(Boolean))
        .sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""))
        .map(account => ({ accountId: account.id, code: account.code, name: account.name, amounts: flows.get(account.id) ?? [] }));

      return { rows, totals: Array.from({ length: width }, (_, column) => rows.reduce((sum, row) => sum + (row.amounts[column] ?? 0), 0)) };
    };
    const operating = section("operating");
    const investing = section("investing");
    const financing = section("financing");
    const netChange = sumOf(sumOf(operating.totals, investing.totals), financing.totals);
    const opening = entries.find(entry => entry.opening);
    const openingCash = opening ? opening.lines.filter(line => isCash.has(line.accountId)).reduce((sum, line) => sum + baseAmount(books, opening, line), 0) : 0;
    const start = columns.map(range => cashOn(dayBefore(range.from)) + (opening && opening.date >= range.from && opening.date <= range.to ? openingCash : 0));
    const end = columns.map(range => cashOn(range.to));
    const first = columns[0];

    return {
      currency,
      columns,
      start,
      operating,
      investing,
      financing,
      netChange,
      // Cash in another currency, worth more or less at the end's rate than it was recorded at.
      exchange: end.map((value, column) => value - (start[column] ?? 0) - (netChange[column] ?? 0)),
      end,
      recorded: first != null && entries.some(entry => entry.date >= first.from && entry.date <= first.to),
    };
  });
}

export function vatSummary(options: RangeOptions) {
  return respond((): VatSummary => {
    const { currency, accounts, entries } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const columns = reportRange(options, SAMPLE_TODAY, currentOrganization().fiscalYearStart);
    // A Tax account's lines in each column: credits are collected and debits paid, but a credit note's are
    // netted off what its document's kind adds to — ours off Collected, a supplier's off Paid — as on a
    // VAT return.
    const side = (account: Account, part: "collected" | "paid") => columns.map(range => entries
      .filter(entry => entry.date >= range.from && entry.date <= range.to)
      .reduce((sum, entry) => sum + entry.lines.filter(line => line.accountId == account.id).reduce((total, line) => {
        // The line as this column counts it: a credit for Collected, a debit for Paid.
        const amount = (part == "collected" ? -1 : 1) * baseAmount(books, entry, line);

        if(entry.source?.kind == "credit")
          return part == (entry.source.on == "invoice" ? "collected" : "paid") ? total + amount : total;

        return total + Math.max(amount, 0);
      }, 0), 0));
    const rows = accounts
      .filter(account => account.subType == "Tax" && (!account.archived || entries.some(entry => entry.lines.some(line => line.accountId == account.id))))
      .sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""))
      .map(account => {
        const collected = side(account, "collected");
        const paid = side(account, "paid");

        return { accountId: account.id, code: account.code, name: account.name, collected, paid, net: sumOf(collected, paid, -1) };
      });
    const total = (part: "collected" | "paid" | "net") => columns.map((_, column) => rows.reduce((sum, row) => sum + (row[part][column] ?? 0), 0));
    const first = columns[0];

    return {
      currency,
      columns,
      rows,
      totals: { collected: total("collected"), paid: total("paid"), net: total("net") },
      recorded: first != null && entries.some(entry => entry.date >= first.from && entry.date <= first.to),
    };
  });
}

export function ageing(options: { side: AgeingSide; asAt: string | null }) {
  return respond((): AgeingReport => {
    const { currency, accounts, entries, contacts } = sessionBooks();
    const books = { accounts, entries, base: currency };
    const asAt = options.asAt ?? SAMPLE_TODAY;
    const sign = options.side == "Receivables" ? 1 : -1;
    const rows = contacts
      .map(contact => ({ contactId: contact.id, name: contact.name, archived: contact.archived, ageing: contactSide(books, contact.id, options.side, asAt, asAt).ageing }))
      .filter(row => row.ageing.total || row.ageing.notDue || row.ageing.upTo30 || row.ageing.upTo60 || row.ageing.upTo90 || row.ageing.over90)
      .sort((a, b) => a.name.localeCompare(b.name));
    const sum = (part: keyof Ageing) => rows.reduce((total, row) => total + row.ageing[part], 0);

    return {
      currency,
      side: options.side,
      asAt,
      rows,
      totals: { notDue: sum("notDue"), upTo30: sum("upTo30"), upTo60: sum("upTo60"), upTo90: sum("upTo90"), over90: sum("over90"), total: sum("total") },
      balance: accounts.filter(account => account.subType == options.side).reduce((total, account) => total + sign * accountTotals(books, account, asAt).base, 0),
      recorded: entries.some(entry => entry.date <= asAt),
    };
  });
}
