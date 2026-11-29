/*
 * Files the API makes (H43), for the Export menu and the invoice and credit note pages to save: a report as CSV, Excel or PDF — what's in it is what the report on the page shows, made from the
 * same data on the server — and an invoice or credit note as a PDF. Each is the file's bytes and the name the API gave it (`profit-and-loss-2026-10-01-to-2026-10-31.xlsx`, `INV-0009.pdf`).
 *   reportFile    a report in a format, with what it covers: the page's query, as the API takes it
 *   invoiceFile, creditNoteFile
 *                 an invoice or credit note as a PDF
 * A report with nothing recorded in it, or too long for a PDF (more than 25,000 rows; 250,000 for CSV and Excel), is an ApiError saying so.
 */
import { callFile } from "@/api/scope";

export type ReportFormat = "csv" | "xlsx" | "pdf";

// The reports there are, as the API names them.
export type ReportName = "profit-and-loss" | "balance-sheet" | "cash-flow" | "trial-balance" | "general-ledger" | "vat-summary" | "ageing";

export function reportFile(report: ReportName, format: ReportFormat, query: Readonly<Record<string, string | number | boolean | null | undefined>> = {}) {
  return callFile(`/reports/${report}/export`, { ...query, format });
}

export function invoiceFile(id: number) {
  return callFile(`/invoices/${id}/pdf`);
}

export function creditNoteFile(id: number) {
  return callFile(`/credit-notes/${id}/pdf`);
}
