/*
 * A report as a PDF, written by Ledger (P8): A4, portrait — or landscape when
 * its columns need the width — in the built-in Helvetica and Helvetica-Bold
 * (nothing embedded; text in WinAnsi, "₵" written "¢" and the minus sign "-"). The first page opens
 * with the report's title and subtitle; every page repeats the columns, and
 * ends with who printed it and when, and "Page 2 of 5". Rows: headings bold,
 * totals bold with a rule above, amounts right-aligned and written as the
 * report writes them (brackets for a negative). Columns are as wide as their
 * widest cell, text ones squeezed (and cut with "…") when they don't fit.
 * The PDF is 1.4, its page contents uncompressed, with a cross-reference
 * table counting every object's offset.
 */
import type { ReportSheet, SheetCell } from "@/exports/sheet";
import { reportAmount } from "@/utilities/format";

// Helvetica's and Helvetica-Bold's widths, in thousandths of the font size, for " " to "~"; anything else
// counts as 556 (a digit), but for the few listed after.
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const OTHER: Readonly<Record<string, number>> = { "–": 556, "—": 1000, "·": 278, "…": 1000, "’": 222, "‘": 222, "“": 333, "”": 333, "−": 333 };

// WinAnsi's characters above 0x7F that aren't Latin-1's, by their byte.
const WIN_ANSI: Readonly<Record<string, number>> = { "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8A, "‹": 0x8B, "Œ": 0x8C, "Ž": 0x8E, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9A, "›": 0x9B, "œ": 0x9C, "ž": 0x9E, "Ÿ": 0x9F };

const FONT_SIZE = 9;
const ROW = 15;
const MARGIN = 40;
const GAP = 10;

interface Page {
  width: number;
  height: number;
}

const PORTRAIT: Page = { width: 595.28, height: 841.89 };
const LANDSCAPE: Page = { width: 841.89, height: 595.28 };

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

  return document(pages, page);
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

// A text's width at a size, in points.
function width(text: string, bold: boolean, size = FONT_SIZE) {
  const table = bold ? BOLD : REGULAR;
  let total = 0;

  for(const character of text) {
    const code = character.charCodeAt(0);

    total += code >= 32 && code <= 126 ? table[code - 32] ?? 556 : OTHER[character] ?? 556;
  }

  return total * size / 1000;
}

// A text cut to a width, ending "…" when it's cut.
function clip(text: string, space: number, bold: boolean) {
  // A hair's leeway, so a column made to fit its widest text doesn't cut it for a rounding error.
  if(width(text, bold) <= space + 0.01)
    return text;

  let cut = text;

  while(cut && width(`${cut}…`, bold) > space)
    cut = cut.slice(0, -1);

  return cut ? `${cut.trimEnd()}…` : "";
}

function text(ops: string[], x: number, y: number, value: string, size: number, bold: boolean, grey = 0) {
  ops.push(`BT ${grey} g /${bold ? "F2" : "F1"} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${literal(value)}) Tj ET`);
}

function rule(ops: string[], x1: number, y: number, x2: number, thickness: number) {
  ops.push(`${thickness} w 0.11 G ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`);
}

// A PDF string literal in WinAnsi: "₵" as "¢", "−" as "-", anything WinAnsi lacks as "?", and \, ( and ) escaped; bytes
// above 0x7F written as octal escapes, so the file stays ASCII.
function literal(value: string) {
  let out = "";

  for(const character of value.replace(/₵/g, "¢").replace(/−/g, "-")) {
    const code = character.charCodeAt(0);
    const byte = code < 0x80 || (code >= 0xA0 && code <= 0xFF) ? code : WIN_ANSI[character] ?? 0x3F;

    out += character == "\\" || character == "(" || character == ")" ? `\\${character}` : byte < 0x80 ? String.fromCharCode(byte) : `\\${byte.toString(8)}`;
  }

  return out;
}

// The file: catalog, pages, the two fonts, then each page and its contents; the cross-reference table gives
// each object's offset, and the trailer the catalog.
function document(pages: readonly (readonly string[])[], page: Page) {
  const objects: string[] = [];
  const first = 5;
  const kids = pages.map((_, index) => `${first + index * 2} 0 R`).join(" ");

  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  pages.forEach((content, index) => {
    const stream = content.join("\n");

    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${first + index * 2 + 1} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });

  let file = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [];

  objects.forEach((object, index) => {
    offsets.push(file.length);
    file += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xref = file.length;

  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  // Every character is a byte (the content is ASCII, and the comment's four are below 0x100).
  return Uint8Array.from(file, character => character.charCodeAt(0));
}
