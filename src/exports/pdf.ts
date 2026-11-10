/*
 * A report as a PDF, written by Ledger (P8): A4, portrait — or landscape when
 * its columns need the width — drawn with pdfDraw.ts (the built-in
 * Helvetica, text in WinAnsi). The first page opens with the report's title
 * and subtitle; every page repeats the columns, and ends with who printed it
 * and when, and "Page 2 of 5". Rows: headings bold, totals bold with a rule
 * above, amounts right-aligned and written as the report writes them
 * (brackets for a negative). Columns are as wide as their widest cell, text
 * ones squeezed (and cut with "…") when they don't fit.
 */
import { clip, FONT_SIZE, LANDSCAPE, pdfFile, PORTRAIT, rule, text, width } from "@/exports/pdfDraw";
import type { ReportSheet, SheetCell } from "@/exports/sheet";
import { reportAmount } from "@/utilities/format";

const ROW = 15;
const MARGIN = 40;
const GAP = 10;

export function pdfOf(sheet: ReportSheet, foot: string) {
  const texts = sheet.rows.map(row => row.cells.map(value => shown(value, sheet.currency)));
  // A column of amounts, or of changes in percent ("+6.1%", "—"), is right-aligned.
  const numeric = sheet.columns.map((_, column) => {
    const cells = sheet.rows.map(row => row.cells[column] ?? null).filter(value => value !== null && value !== "");

    return cells.some(value => typeof value == "number") || (cells.length > 0 && cells.every(value => typeof value == "string" && /^([+−-]?\d[\d,.]*%|—)$/.test(value)));
  });
  const natural = sheet.columns.map((heading, column) => Math.max(width(heading, true), ...sheet.rows.map((row, index) => width(texts[index]?.[column] ?? "", row.kind != "row"))) + GAP);
  const sum = natural.reduce((total, value) => total + value, 0);
  const page = sum > PORTRAIT.width - MARGIN * 2 ? LANDSCAPE : PORTRAIT;
  const columns = fit(natural, numeric, page.width - MARGIN * 2);
  // The rules span the table, not the page.
  const right = MARGIN + columns.reduce((total, value) => total + value, 0);
  const pages: string[][] = [];
  let ops: string[] = [];
  let y = 0;

  // A page begins with the columns (and, on the first, the title and subtitle above them).
  const begin = () => {
    ops = [];
    pages.push(ops);
    y = page.height - MARGIN;

    if(pages.length == 1) {
      text(ops, MARGIN, y - 14, sheet.title, 14, true);
      text(ops, MARGIN, y - 30, sheet.subtitle, FONT_SIZE, false, 0.36);
      y -= 48;
    } else {
      text(ops, MARGIN, y - 9, `${sheet.title} (continued)`, FONT_SIZE, true, 0.36);
      y -= 24;
    }

    row(sheet.columns, true);
    rule(ops, MARGIN, y - 5, right, 1);
  };
  // One row, its cells left- or right-aligned in their columns, cut to fit.
  const row = (cells: readonly string[], bold: boolean) => {
    let x = MARGIN;

    y -= ROW;
    columns.forEach((columnWidth, column) => {
      const value = clip(cells[column] ?? "", columnWidth - GAP, bold);

      if(numeric[column])
        text(ops, x + columnWidth - GAP / 2 - width(value, bold), y, value, FONT_SIZE, bold);
      else
        text(ops, x + GAP / 2, y, value, FONT_SIZE, bold);

      x += columnWidth;
    });
  };

  begin();

  sheet.rows.forEach((sheetRow, index) => {
    if(y - ROW < MARGIN + 24)
      begin();

    if(sheetRow.kind == "total")
      rule(ops, MARGIN, y - 5, right, 0.75);

    row(texts[index] ?? [], sheetRow.kind != "row");
  });

  // Every page's foot: who printed it and when, and which page of how many.
  pages.forEach((content, index) => {
    const number = `Page ${index + 1} of ${pages.length}`;

    text(content, MARGIN, MARGIN - 16, foot, 8, false, 0.36);
    text(content, page.width - MARGIN - width(number, false, 8), MARGIN - 16, number, 8, false, 0.36);
  });

  return pdfFile(pages, page);
}

// A cell as the report writes it: an amount with separators, a negative in brackets.
function shown(value: SheetCell, currency: string) {
  return value === null ? "" : typeof value == "number" ? reportAmount(value, currency) : value;
}

// The columns' widths in the space there is: as they are when they fit; otherwise the text columns give up
// what's too much, the widest first, down to a third of their width, and then everything shrinks alike.
function fit(natural: readonly number[], numeric: readonly boolean[], space: number) {
  const widths = [...natural];
  let excess = widths.reduce((total, value) => total + value, 0) - space;

  while(excess > 0.5) {
    const candidates = widths.map((value, index) => ({ value, index })).filter(({ index }) => !numeric[index] && (widths[index] ?? 0) > (natural[index] ?? 0) / 3);
    const widest = candidates.sort((a, b) => b.value - a.value)[0];

    if(!widest)
      break;

    const next = candidates[1]?.value ?? 0;
    const cut = Math.min(excess, widest.value - Math.max(next, (natural[widest.index] ?? 0) / 3), widest.value) || Math.min(excess, 1);

    widths[widest.index] = widest.value - cut;
    excess -= cut;
  }

  if(excess > 0.5) {
    const scale = space / widths.reduce((total, value) => total + value, 0);

    return widths.map(value => value * scale);
  }

  return widths;
}
