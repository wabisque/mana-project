/*
 * A report as it leaves Ledger (P7): a sheet — its title, what it covers
 * (the organization, the period or day, the currency), a file name, its
 * columns, and its rows, each a heading, a row or a total, with text in some
 * cells and amounts (in minor units) in others. Each report builds its own;
 * the Export menu (components/ExportMenu) turns it into a file: CSV here,
 * Excel (src/xlsx.ts) and PDF (src/pdf.ts), written by Ledger itself (P8).
 * Print needs no sheet: the print stylesheet shows the report as it is.
 */

export type SheetCell = string | number | null;

export interface SheetRow {
  kind: "heading" | "row" | "total";
  cells: readonly SheetCell[];
}

export interface ReportSheet {
  title: string;
  subtitle: string;
  filename: string;
  currency: string;
  columns: readonly string[];
  rows: readonly SheetRow[];
}

// The digits after the point in a currency's amounts (2 for cedis, 0 for yen).
export function minorDigits(currency: string) {
  return new Intl.NumberFormat("en-GH", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

// An amount as a spreadsheet reads it: in the main unit, no grouping, a minus for a negative ("-1250.50").
export function plainAmount(amount: number, currency: string) {
  const places = minorDigits(currency);

  return (amount / 10 ** places).toFixed(places);
}

// The sheet as CSV (RFC 4180): its title and subtitle, a blank line, the columns, then the rows; a cell with
// a comma, a quote or a line break is quoted, its quotes doubled. Lines end with CRLF, and a byte order mark
// leads, so Excel reads "₵" and "–" right.
export function csvOf(sheet: ReportSheet) {
  const cell = (value: SheetCell) => {
    const text = value === null ? "" : typeof value == "number" ? plainAmount(value, sheet.currency) : value;

    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const line = (cells: readonly SheetCell[]) => cells.map(cell).join(",");

  return "﻿" + [line([sheet.title]), line([sheet.subtitle]), "", line(sheet.columns), ...sheet.rows.map(row => line(row.cells))].join("\r\n") + "\r\n";
}

// A file name from a report's name and what it covers: "profit-and-loss-2026-10-01-to-2026-10-31.csv".
export function fileName(...parts: readonly string[]) {
  return parts.map(part => part.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")).filter(Boolean).join("-");
}

// Hands the viewer a file to save: a link to it, clicked, then let go — a minute later, since revoking it at
// once can cancel a download the browser hasn't started reading yet.
export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");

  link.href = url;
  link.download = name;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// The type guard for ExportMenu's sheet prop (C12).
export function isReportSheet(value: unknown): value is ReportSheet {
  return typeof value == "object" && value != null
    && "title" in value && typeof value.title == "string"
    && "subtitle" in value && typeof value.subtitle == "string"
    && "filename" in value && typeof value.filename == "string"
    && "currency" in value && typeof value.currency == "string"
    && "columns" in value && Array.isArray(value.columns) && value.columns.every(column => typeof column == "string")
    && "rows" in value && Array.isArray(value.rows) && value.rows.every(isSheetRow);
}

function isSheetRow(value: unknown): value is SheetRow {
  return typeof value == "object" && value != null
    && "kind" in value && (value.kind == "heading" || value.kind == "row" || value.kind == "total")
    && "cells" in value && Array.isArray(value.cells) && value.cells.every(cell => cell === null || typeof cell == "string" || typeof cell == "number");
}
