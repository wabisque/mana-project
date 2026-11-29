/*
 * What Ledger knows about invoices and bills (I), for their pages: what each
 * kind's pages call things and which routes are theirs, each status's label,
 * the list's Show tabs (I11), in order, the same for credit notes (I1), and
 * what a form's lines add up to as they're typed — worked out as the API
 * works it out (I3).
 */
import type { RouteMeta } from "@mana-js/mana";

import type { AccountType, CreditNoteShow, CreditNoteStatus, InvoiceKind, InvoiceShow, InvoiceStatus, TaxRate } from "@/api/types";

// What a kind's pages call things, and which routes are theirs (I1, I11): an invoice, under Sales, is to a
// customer, numbered from Books and issued; a bill, under Purchases, is from a supplier, under their own
// number, and entered.
export interface DocumentTerms {
  noun: string;
  nouns: string;
  Noun: string;
  Nouns: string;
  // The contact it's with, and the contact picker's kind.
  party: "customer" | "supplier";
  Party: string;
  // What putting it in the books is called: the button, and the past tense.
  issue: string;
  issued: string;
  // The list's columns, and its line on what's owed.
  numberLabel: string;
  dateLabel: string;
  owedLabel: string;
  // Which accounts its lines go on: their types, the sub-types left out, and what the picker says.
  lineTypes: readonly AccountType[];
  notSubTypes: readonly string[];
  accountLabel: string;
  // A payment's account: what the dialog calls it, and its hint.
  paidLabel: string;
  // The section, and the routes' names.
  section: string;
  routes: {
    index: string;
    create: string;
    show: string;
    edit: string;
    credit: string;
    creditNotes: string;
    creditNote: string;
  };
}

export const DOCUMENT_TERMS: Readonly<Record<InvoiceKind, DocumentTerms>> = {
  invoice: {
    noun: "invoice",
    nouns: "invoices",
    Noun: "Invoice",
    Nouns: "Invoices",
    party: "customer",
    Party: "Customer",
    issue: "Issue invoice",
    issued: "issued",
    numberLabel: "Number",
    dateLabel: "Issued",
    owedLabel: "Owed to you",
    lineTypes: ["income"],
    notSubTypes: [],
    accountLabel: "Income account",
    paidLabel: "Paid into",
    section: "Sales",
    routes: {
      index: "sales.invoices.index",
      create: "sales.invoices.create",
      show: "sales.invoices.show",
      edit: "sales.invoices.edit",
      credit: "sales.invoices.credit",
      creditNotes: "sales.credit-notes.index",
      creditNote: "sales.credit-notes.show",
    },
  },
  bill: {
    noun: "bill",
    nouns: "bills",
    Noun: "Bill",
    Nouns: "Bills",
    party: "supplier",
    Party: "Supplier",
    issue: "Enter bill",
    issued: "entered",
    numberLabel: "Supplier's number",
    dateLabel: "Dated",
    owedLabel: "You owe",
    lineTypes: ["expense", "asset"],
    notSubTypes: ["Cash and bank", "Receivables"],
    accountLabel: "Expense or asset",
    paidLabel: "Paid from",
    section: "Purchases",
    routes: {
      index: "purchases.bills.index",
      create: "purchases.bills.create",
      show: "purchases.bills.show",
      edit: "purchases.bills.edit",
      credit: "purchases.bills.credit",
      creditNotes: "purchases.credit-notes.index",
      creditNote: "purchases.credit-notes.show",
    },
  },
};

// The kind a route's pages are for: a bill when its meta says so, an invoice otherwise.
export function kindOf(meta: RouteMeta): InvoiceKind {
  return meta.kind == "bill" ? "bill" : "invoice";
}

export const INVOICE_STATUSES: Readonly<Record<InvoiceStatus, string>> = {
  draft: "Draft",
  issued: "Awaiting payment",
  partPaid: "Part paid",
  paid: "Paid",
  credited: "Credited",
  overdue: "Overdue",
  void: "Void",
};

export const INVOICE_SHOWS: readonly { show: InvoiceShow; label: string }[] = [
  { show: "all", label: "All" },
  { show: "draft", label: "Drafts" },
  { show: "awaiting", label: "Awaiting payment" },
  { show: "overdue", label: "Overdue" },
  { show: "paid", label: "Paid" },
  { show: "void", label: "Void" },
];

export const CREDIT_NOTE_STATUSES: Readonly<Record<CreditNoteStatus, string>> = {
  issued: "Issued",
  void: "Void",
};

// The credit notes list's Show tabs (I11), in order.
export const CREDIT_NOTE_SHOWS: readonly { show: CreditNoteShow; label: string }[] = [
  { show: "all", label: "All" },
  { show: "issued", label: "Issued" },
  { show: "void", label: "Void" },
];

// A line as the form has read it: its quantity and price (minor units), and its tax rate.
export interface LineFigures {
  quantity: number;
  price: number;
  taxRateId: number;
}

// What lines add up to (I3), each to the nearest minor unit: a line's amount is its quantity times its price;
// before tax, its tax is the rate on that; including tax, the tax is worked out of it. The tax by rate, in
// the order the rates first appear (only those with some), and the totals.
export function invoiceTotals(lines: readonly LineFigures[], rates: readonly TaxRate[], inclusive: boolean) {
  const taxes: { taxRateId: number; name: string; amount: number }[] = [];
  let net = 0;

  for(const line of lines) {
    const rate = rates.find(one => one.id == line.taxRateId);
    const amount = Math.round(line.quantity * line.price);
    const before = inclusive ? Math.round(amount * 10000 / (10000 + (rate?.rate ?? 0))) : amount;
    const tax = inclusive ? amount - before : Math.round(amount * (rate?.rate ?? 0) / 10000);
    const found = taxes.find(one => one.taxRateId == line.taxRateId);

    net += before;

    if(found)
      found.amount += tax;
    else if(tax)
      taxes.push({ taxRateId: line.taxRateId, name: rate?.name ?? "Tax", amount: tax });
  }

  const tax = taxes.reduce((sum, one) => sum + one.amount, 0);

  return { net, taxes, total: net + tax };
}
