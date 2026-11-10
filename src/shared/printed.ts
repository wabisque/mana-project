/*
 * An invoice or credit note as it's printed or downloaded (I9): the same for
 * the PDF Ledger writes (exports/printedPdf.ts) and the page's Print layout,
 * so the two never disagree. Its title and number; who it's from (the
 * organization: address, phone and email, TIN and VAT registration number)
 * and who it's to (the customer, with their address and TIN); the facts
 * beside them — the dates and the amount due, or what it credits; its lines;
 * what they add up to, with what's been paid and credited and what's left
 * due; its notes (or why it's credited); and its foot. Amounts carry the
 * currency's code, GHS, since the PDF's font has no ₵.
 */
import type { CreditNote, DocumentParties, DocumentParty, Invoice, TaxRate } from "@/api/stub";
import { amountText, fullDate, quantityText } from "@/utilities/format";

// One fact beside the parties ("Due", "19 Nov 2026"); a strong one is bold.
export interface PrintedFact {
  label: string;
  value: string;
  strong: boolean;
}

export interface PrintedLine {
  description: string;
  quantity: string;
  price: string;
  tax: string;
  amount: string;
}

// A row of what it adds up to: a plain one, the total (a rule above), or what's due (bold, a rule above).
export interface PrintedTotal {
  label: string;
  value: string;
  kind: "row" | "total" | "due";
}

export interface PrintedDocument {
  title: string;
  number: string;
  from: readonly string[];
  toHeading: string;
  to: readonly string[];
  facts: readonly PrintedFact[];
  lines: readonly PrintedLine[];
  totals: readonly PrintedTotal[];
  notes: string;
  foot: string;
  fileName: string;
}

// A party's lines: the name, the address (a line for each of its own), how to reach them, and their tax
// numbers — each only if there is one.
function partyLines(party: DocumentParty) {
  const address = party.address.split("\n").map(line => line.trim());
  const reach = [party.phone, party.email].filter(Boolean).join(" · ");
  const numbers = [party.tin ? `TIN ${party.tin}` : "", party.vatNumber ? `VAT reg. ${party.vatNumber}` : ""].filter(Boolean).join(" · ");

  return [party.name, ...address, reach, numbers].filter(Boolean);
}

// What a document's lines add up to, before the payments: before tax, the tax by rate, the total.
function figureRows(document: Pick<Invoice, "net" | "taxes" | "total" | "pricesIncludeTax">, currency: string, totalLabel: string): PrintedTotal[] {
  const inclusive = document.pricesIncludeTax;

  return [
    { label: inclusive ? "Of which before tax" : "Before tax", value: amountText(document.net, currency), kind: "row" },
    ...document.taxes.map((tax): PrintedTotal => ({ label: inclusive ? `Of which ${tax.name}` : tax.name, value: amountText(tax.amount, currency), kind: "row" })),
    { label: totalLabel, value: `${currency} ${amountText(document.total, currency)}`, kind: "total" },
  ];
}

// A document's lines, as printed: the quantity as typed, the price and amount without the currency.
function printedLines(lines: Invoice["lines"], rates: readonly TaxRate[], currency: string): PrintedLine[] {
  return lines.map(line => ({
    description: line.description,
    quantity: quantityText(line.quantity),
    price: amountText(line.price, currency),
    tax: rates.find(rate => rate.id == line.taxRateId)?.name ?? "",
    amount: amountText(Math.round(line.quantity * line.price), currency),
  }));
}

// An invoice as printed: what's been paid on it — each payment recorded, each credit note, and anything a
// payment in Transactions settled — and what's still due.
export function printedInvoice(invoice: Invoice, parties: DocumentParties, rates: readonly TaxRate[]): PrintedDocument {
  const currency = parties.currency;
  const number = invoice.number ?? "";
  const listed = invoice.payments.reduce((sum, payment) => sum + payment.amount, 0) + invoice.credits.reduce((sum, credit) => sum + credit.total, 0);
  const otherwise = invoice.total - invoice.owed - listed;
  const due = `${currency} ${amountText(invoice.owed, currency)}`;
  const paidOtherwise: PrintedTotal[] = otherwise > 0 ? [{ label: "Paid", value: `−${amountText(otherwise, currency)}`, kind: "row" }] : [];

  return {
    title: "INVOICE",
    number,
    from: partyLines(parties.from),
    toHeading: "Bill to",
    to: partyLines(parties.to),
    facts: [
      { label: "Issued", value: fullDate(invoice.date), strong: false },
      { label: "Due", value: fullDate(invoice.dueDate), strong: false },
      { label: "Amount due", value: due, strong: true },
    ],
    lines: printedLines(invoice.lines, rates, currency),
    totals: [
      ...figureRows(invoice, currency, "Total"),
      ...invoice.payments.map((payment): PrintedTotal => ({ label: `Paid ${fullDate(payment.date)}`, value: `−${amountText(payment.amount, currency)}`, kind: "row" })),
      ...invoice.credits.map((credit): PrintedTotal => ({ label: `Credit note ${credit.number}`, value: `−${amountText(credit.total, currency)}`, kind: "row" })),
      ...paidOtherwise,
      { label: "Amount due", value: due, kind: "due" },
    ],
    notes: invoice.notes,
    foot: `${parties.from.name} · ${number}`,
    fileName: `${number}.pdf`,
  };
}

// A credit note of ours as printed: what it credits, why, and what it comes to.
export function printedCreditNote(note: CreditNote, parties: DocumentParties, rates: readonly TaxRate[]): PrintedDocument {
  const currency = parties.currency;

  return {
    title: "CREDIT NOTE",
    number: note.number,
    from: partyLines(parties.from),
    toHeading: "Credit to",
    to: partyLines(parties.to),
    facts: [
      { label: "Date", value: fullDate(note.date), strong: false },
      { label: "Credits", value: note.invoiceNumber, strong: false },
      { label: "Credit", value: `${currency} ${amountText(note.total, currency)}`, strong: true },
    ],
    lines: printedLines(note.lines, rates, currency),
    totals: figureRows(note, currency, "Credit"),
    notes: `Reason: ${note.reason}`,
    foot: `${parties.from.name} · ${note.number}`,
    fileName: `${note.number}.pdf`,
  };
}

// The type guard for PrintedSheet's document prop.
export function isPrintedDocument(value: unknown): value is PrintedDocument {
  return typeof value == "object" && value != null
    && "title" in value && typeof value.title == "string"
    && "number" in value && typeof value.number == "string"
    && "from" in value && isStrings(value.from)
    && "toHeading" in value && typeof value.toHeading == "string"
    && "to" in value && isStrings(value.to)
    && "facts" in value && Array.isArray(value.facts) && value.facts.every(isFact)
    && "lines" in value && Array.isArray(value.lines) && value.lines.every(isLine)
    && "totals" in value && Array.isArray(value.totals) && value.totals.every(isTotal)
    && "notes" in value && typeof value.notes == "string"
    && "foot" in value && typeof value.foot == "string"
    && "fileName" in value && typeof value.fileName == "string";
}

function isStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item == "string");
}

function isFact(value: unknown): value is PrintedFact {
  return typeof value == "object" && value != null
    && "label" in value && typeof value.label == "string"
    && "value" in value && typeof value.value == "string"
    && "strong" in value && typeof value.strong == "boolean";
}

function isLine(value: unknown): value is PrintedLine {
  return typeof value == "object" && value != null
    && "description" in value && typeof value.description == "string"
    && "quantity" in value && typeof value.quantity == "string"
    && "price" in value && typeof value.price == "string"
    && "tax" in value && typeof value.tax == "string"
    && "amount" in value && typeof value.amount == "string";
}

function isTotal(value: unknown): value is PrintedTotal {
  return typeof value == "object" && value != null
    && "label" in value && typeof value.label == "string"
    && "value" in value && typeof value.value == "string"
    && "kind" in value && (value.kind == "row" || value.kind == "total" || value.kind == "due");
}
