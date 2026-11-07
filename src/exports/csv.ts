/*
 * A report's sheet (./sheet.ts) as a CSV file, for the Export menu (P7).
 */
import { plainAmount } from "@/exports/sheet";
import type { ReportSheet, SheetCell } from "@/exports/sheet";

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
