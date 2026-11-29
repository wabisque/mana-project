/*
 * Invoices, bills, payments and credit notes (I), from Ledger's API (hex-project's documents), for the organization worked in
 * (src/api/scope.ts):
 *   invoices, bills      a page of each by status, day range and search, with what's owed (I11)
 *   invoice, bill        one, null if it's gone
 *   createInvoice, createBill, updateInvoice, updateBill, deleteInvoice, deleteBill
 *                        a draft changes freely; one in the books is changed with its entry rewritten (I6)
 *   issueInvoice, enterBill, voidInvoice, voidBill
 *                        into the books, numbered (I5, I8), and out of them
 *   markSent, markNotSent
 *                        when an invoice went out (I10)
 *   emailInvoice         an issued invoice, its PDF attached, to its customer (H44); it's marked as sent
 *   emailCreditNote      a credit note of ours, its PDF attached, to the customer it credits (H46)
 *   documentParties      who a printed invoice is from and to (I9)
 *   recordPayment, removePayment, paymentAccount
 *                        payments on a document, settling it first (I7)
 *   creditNotes, supplierCreditNotes, creditNote, createCreditNote, createSupplierCreditNote, voidCreditNote
 *                        credit notes (I1)
 * Those who record change them; a viewer is refused, 403.
 */
import { call, callOrNone } from "@/api/scope";
import type { BillInput, CreditNote, CreditNoteFilters, CreditNoteInput, CreditNotePage, DocumentParties, Invoice, InvoiceFilters, InvoiceInput, InvoiceKind, InvoicePage, PaymentInput, SupplierCreditNoteInput } from "@/api/types";

function filters(filters: InvoiceFilters | CreditNoteFilters) {
  return { show: filters.show, from: filters.from, to: filters.to, search: filters.search, page: filters.page };
}

export function invoices(asked: InvoiceFilters) {
  return call<InvoicePage>("GET", "/invoices", undefined, filters(asked));
}

export function bills(asked: InvoiceFilters) {
  return call<InvoicePage>("GET", "/bills", undefined, filters(asked));
}

export function invoice(id: number) {
  return callOrNone<Invoice>("GET", `/invoices/${id}`);
}

export function bill(id: number) {
  return callOrNone<Invoice>("GET", `/bills/${id}`);
}

export function createInvoice(input: InvoiceInput) {
  return call<Invoice>("POST", "/invoices", input);
}

export function createBill(input: BillInput) {
  return call<Invoice>("POST", "/bills", input);
}

export function updateInvoice(id: number, input: InvoiceInput) {
  return call<Invoice>("PATCH", `/invoices/${id}`, input);
}

export function updateBill(id: number, input: BillInput) {
  return call<Invoice>("PATCH", `/bills/${id}`, input);
}

export function deleteInvoice(id: number) {
  return call<void>("DELETE", `/invoices/${id}`);
}

export function deleteBill(id: number) {
  return call<void>("DELETE", `/bills/${id}`);
}

export function issueInvoice(id: number) {
  return call<Invoice>("POST", `/invoices/${id}/issue`);
}

export function enterBill(id: number) {
  return call<Invoice>("POST", `/bills/${id}/enter`);
}

export function voidInvoice(id: number) {
  return call<Invoice>("POST", `/invoices/${id}/void`);
}

export function voidBill(id: number) {
  return call<Invoice>("POST", `/bills/${id}/void`);
}

export function markSent(id: number) {
  return call<Invoice>("POST", `/invoices/${id}/sent`);
}

// Emails an invoice to its customer with its PDF attached (H44), with a message of the sender's own and, if they ask, a copy to them.
export function emailInvoice(id: number, input: { message: string; copy: boolean }) {
  return call<Invoice>("POST", `/invoices/${id}/email`, input);
}

// Emails a credit note of ours to the customer it credits, its PDF attached (H46).
export function emailCreditNote(id: number, input: { message: string; copy: boolean }) {
  return call<CreditNote>("POST", `/credit-notes/${id}/email`, input);
}

export function markNotSent(id: number) {
  return call<Invoice>("DELETE", `/invoices/${id}/sent`);
}

export function documentParties(contactId: number) {
  return call<DocumentParties>("GET", `/contacts/${contactId}/parties`);
}

export function recordPayment(kind: InvoiceKind, id: number, input: PaymentInput) {
  return call<Invoice>("POST", `/${kind}s/${id}/payments`, input);
}

export function removePayment(entryId: number) {
  return call<Invoice>("DELETE", `/payments/${entryId}`);
}

export async function paymentAccount(kind: InvoiceKind) {
  return (await call<{ accountId: number | null }>("GET", `/${kind}s/payment-account`)).accountId;
}

export function creditNotes(asked: CreditNoteFilters) {
  return call<CreditNotePage>("GET", "/credit-notes", undefined, filters(asked));
}

export function supplierCreditNotes(asked: CreditNoteFilters) {
  return call<CreditNotePage>("GET", "/supplier-credit-notes", undefined, filters(asked));
}

export function creditNote(id: number) {
  return callOrNone<CreditNote>("GET", `/credit-notes/${id}`);
}

export function createCreditNote(invoiceId: number, input: CreditNoteInput) {
  return call<CreditNote>("POST", `/invoices/${invoiceId}/credit-notes`, input);
}

export function createSupplierCreditNote(billId: number, input: SupplierCreditNoteInput) {
  return call<CreditNote>("POST", `/bills/${billId}/credit-notes`, input);
}

export function voidCreditNote(id: number) {
  return call<CreditNote>("POST", `/credit-notes/${id}/void`);
}
