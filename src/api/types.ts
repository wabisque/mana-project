/*
 * The shapes Ledger's pages and its API modules share: users and their organizations, the books' accounts, entries, contacts,
 * tax rates, invoices, bills, credit notes and reports, in minor units of the base currency, as the pages read them. The API
 * answers in snake case; each module (src/api/*.ts) reads it into these.
 */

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
  id: number;
  email: string;
  name: string;
  verified: boolean;
  pendingEmail: string | null;
  organizationId: number | null;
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
  // Which page of the ledger's lines this is, of how many, when it was asked for in pages; null with every line.
  paging: LedgerPaging | null;
}

export interface LedgerPaging {
  page: number;
  pageSize: number;
  // Lines in all, in every account.
  total: number;
  pages: number;
}

export interface LedgerAccount {
  accountId: number;
  code: string | null;
  name: string;
  currency: string;
  opening: number;
  // The lines here: all of the account's, or the page's share of them.
  lines: readonly LedgerLine[];
  // How many lines the account has in all, and where the ones here begin among them: a page can open in the middle of an account,
  // and end in the middle of another. Its totals and balances are those of all of it.
  lineCount: number;
  offset: number;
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
// and today, which due dates are counted from.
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

// What the app has told the signed-in user (H32): kept for them wherever they work, newest first. `type` says what it was
// (`InviteeJoined`, `RemovedFromOrganisation`), `data` what it said — `message` among it — and `readAt` when they read it, if they have.
export interface AppNotification {
  id: string;
  type: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}

// A page of them, with how many there are in all and how many of those are unread.
export interface NotificationPage {
  notifications: readonly AppNotification[];
  total: number;
  unread: number;
  page: number;
  pageSize: number;
}

