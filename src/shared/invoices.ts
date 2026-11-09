/*
 * What Ledger knows about invoices (I), for its pages: each status's label,
 * the list's Show tabs (I11), in order, the same for credit notes (I1), and
 * what a form's lines add up to as they're typed — worked out as the API
 * works it out (I3).
 */
import type { CreditNoteShow, CreditNoteStatus, InvoiceShow, InvoiceStatus, TaxRate } from "@/api/stub";

export const INVOICE_STATUSES: Readonly<Record<InvoiceStatus, string>> = {
  draft: "Draft",
  issued: "Awaiting payment",
  partPaid: "Part paid",
  paid: "Paid",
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
