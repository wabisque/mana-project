/*
 * An invoice or credit note as a PDF (I9), written by Ledger from its printed
 * form (shared/printed.ts), drawn with pdfDraw.ts: A4, portrait. At the top,
 * its title and number, and who it's from on the right; under a rule, who it's
 * to and the facts beside them (the dates, the amount due); then its lines —
 * description, quantity, price, tax and amount — under their headings, and
 * what they add up to, right-aligned, the total and what's due bold above a
 * rule; then its notes, wrapped. Lines that don't fit go on to another page,
 * the headings again at its top; each page ends with the document's foot and
 * "Page 1 of 2".
 */
import { clip, pdfFile, PORTRAIT, rule, text, width, wrap } from "@/exports/pdfDraw";
import type { PrintedDocument } from "@/shared/printed";

const MARGIN = 48;
const SIZE = 9;
const ROW = 16;
const GREY = 0.36;

// The lines' columns: where each starts from the left margin, its width, and whether it's right-aligned.
// The table's columns. `inset` keeps a left-aligned column clear of the right-aligned one before it.
const COLUMNS: readonly { key: "description" | "quantity" | "price" | "tax" | "amount"; heading: string; width: number; right: boolean; inset: number }[] = [
  { key: "description", heading: "Description", width: 215, right: false, inset: 0 },
  { key: "quantity", heading: "Qty", width: 50, right: true, inset: 0 },
  { key: "price", heading: "Price", width: 80, right: true, inset: 0 },
  { key: "tax", heading: "Tax", width: 70, right: false, inset: 16 },
  { key: "amount", heading: "Amount", width: 84.28, right: true, inset: 0 },
];

export function printedPdfOf(document: PrintedDocument) {
  const page = PORTRAIT;
  const left = MARGIN;
  const right = page.width - MARGIN;
  const pages: string[][] = [];
  let ops: string[] = [];
  let y = 0;

  // Text at the right edge of a space.
  const rightText = (x: number, at: number, value: string, size: number, bold: boolean, grey = 0) =>
    text(ops, x - width(value, bold, size), at, value, size, bold, grey);

  // The lines' headings, and a rule under them.
  const headings = () => {
    let x = left;

    y -= ROW;

    for(const column of COLUMNS) {
      if(column.right)
        rightText(x + column.width, y, column.heading.toUpperCase(), 7.5, true, GREY);
      else
        text(ops, x + column.inset, y, column.heading.toUpperCase(), 7.5, true, GREY);

      x += column.width;
    }

    rule(ops, left, y - 6, right, 0.75);
    y -= 4;
  };

  // A new page: on the first, the header and parties; on any later one, its title and the headings again.
  const begin = () => {
    ops = [];
    pages.push(ops);
    y = page.height - MARGIN;

    if(pages.length > 1) {
      text(ops, left, y - 10, `${document.title} ${document.number} (continued)`, SIZE, true, GREY);
      y -= 24;
      headings();
    }
  };

  begin();

  // The header: its title and number on the left, who it's from on the right.
  text(ops, left, y - 20, document.title, 20, true);
  text(ops, left, y - 38, document.number, 11, true);

  document.from.forEach((line, index) => rightText(right, y - 12 - index * 13, line, SIZE, index == 0));

  y -= Math.max(52, 12 + document.from.length * 13 + 8);
  rule(ops, left, y, right, 1.25);
  y -= 22;

  // Who it's to on the left, the facts on the right.
  const partiesTop = y;

  text(ops, left, y, document.toHeading.toUpperCase(), 7.5, true, GREY);
  document.to.forEach((line, index) => text(ops, left, y - 14 - index * 13, clip(line, 260, index == 0), SIZE, index == 0));
  document.facts.forEach((fact, index) => {
    const at = partiesTop - index * 15;

    text(ops, right - 200, at, fact.label, SIZE, false, GREY);
    rightText(right, at, fact.value, fact.strong ? 10 : SIZE, fact.strong);
  });

  y = partiesTop - Math.max(14 + document.to.length * 13, document.facts.length * 15) - 18;
  headings();

  // The lines, each cut to its column.
  for(const line of document.lines) {
    if(y - ROW < MARGIN + 40)
      begin();

    let x = left;

    y -= ROW;

    for(const column of COLUMNS) {
      const value = clip(line[column.key], column.width - column.inset - 8, false);

      if(column.right)
        rightText(x + column.width, y, value, SIZE, false);
      else
        text(ops, x + column.inset, y, value, SIZE, false);

      x += column.width;
    }
  }

  rule(ops, left, y - 7, right, 0.5);
  y -= 12;

  // What they add up to, right-aligned; the total and what's due bold, a rule above each.
  if(y - document.totals.length * ROW < MARGIN + 40)
    begin();

  for(const total of document.totals) {
    const bold = total.kind != "row";
    const size = total.kind == "due" ? 10 : SIZE;

    y -= ROW;

    if(total.kind != "row")
      rule(ops, right - 220, y + ROW - 4, right, total.kind == "due" ? 1 : 0.75);

    text(ops, right - 220, y, total.label, size, bold);
    rightText(right, y, total.value, size, bold);
  }

  // Its notes, wrapped to the page.
  if(document.notes) {
    const lines = wrap(document.notes, right - left, false);

    y -= 26;

    for(const line of lines) {
      if(y < MARGIN + 30)
        begin();

      text(ops, left, y, line, SIZE, false);
      y -= 13;
    }
  }

  // Every page's foot: the document, and which page of how many.
  pages.forEach((content, index) => {
    const number = `Page ${index + 1} of ${pages.length}`;

    rule(content, left, MARGIN - 6, right, 0.5);
    text(content, left, MARGIN - 18, document.foot, 7.5, false, GREY);
    text(content, right - width(number, false, 7.5), MARGIN - 18, number, 7.5, false, GREY);
  });

  return pdfFile(pages, page);
}
