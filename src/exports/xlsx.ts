/*
 * A report as an Excel workbook (.xlsx), written by Ledger (P8): one
 * worksheet, its title and subtitle on the first rows, then the columns
 * (bold, frozen in place as it scrolls) and the rows — headings and totals
 * bold, amounts as numbers in the currency's main unit with two places and
 * thousands separators (brackets for a negative), so they add up in Excel.
 * Text is written inline (no shared strings). The parts — content types,
 * relationships, the workbook, its styles and the sheet — are zipped as
 * they are (./zip.ts).
 */
import type { ReportSheet, SheetCell } from "@/exports/sheet";
import { minorDigits } from "@/exports/sheet";
import { zip } from "@/exports/zip";

// The styles the sheet uses, by their index in styles.xml's cellXfs.
const PLAIN = 0;
const BOLD = 1;
const AMOUNT = 2;
const BOLD_AMOUNT = 3;
const MUTED = 4;
const TITLE = 5;

export function xlsxOf(sheet: ReportSheet) {
  const encoder = new TextEncoder();
  const part = (name: string, xml: string) => ({ name, data: encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}`) });

  return zip([
    part("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    part("_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    part("xl/workbook.xml", `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escape(sheetName(sheet.title))}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    part("xl/_rels/workbook.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    part("xl/styles.xml", styles(sheet.currency)),
    part("xl/worksheets/sheet1.xml", worksheet(sheet)),
  ]);
}

// The number format for amounts: two places (or the currency's), thousands separators, a negative in brackets.
function styles(currency: string) {
  const places = minorDigits(currency);
  const format = `#,##0${places ? "." + "0".repeat(places) : ""}`;

  return `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<numFmts count="1"><numFmt numFmtId="164" formatCode="${format};(${format})"/></numFmts>`
    + `<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF5B6573"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>`
    + `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>`
    + `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>`
    + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>`
    + `</styleSheet>`;
}

function worksheet(sheet: ReportSheet) {
  const places = minorDigits(sheet.currency);
  const rows: string[] = [];
  const cell = (column: number, row: number, value: SheetCell, bold: boolean) => {
    const ref = `${columnName(column)}${row}`;

    if(value === null || value === "")
      return "";

    if(typeof value == "number")
      return `<c r="${ref}" s="${bold ? BOLD_AMOUNT : AMOUNT}"><v>${value / 10 ** places}</v></c>`;

    return `<c r="${ref}" t="inlineStr" s="${bold ? BOLD : PLAIN}"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
  };
  const line = (row: number, cells: readonly SheetCell[], bold: boolean) => `<row r="${row}">${cells.map((value, index) => cell(index, row, value, bold)).join("")}</row>`;

  rows.push(`<row r="1"><c r="A1" t="inlineStr" s="${TITLE}"><is><t>${escape(sheet.title)}</t></is></c></row>`);
  rows.push(`<row r="2"><c r="A2" t="inlineStr" s="${MUTED}"><is><t>${escape(sheet.subtitle)}</t></is></c></row>`);
  rows.push(line(4, sheet.columns, true));
  sheet.rows.forEach((row, index) => rows.push(line(5 + index, row.cells, row.kind != "row")));

  return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${widths(sheet).map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>`
    + `<sheetData>${rows.join("")}</sheetData></worksheet>`;
}

// Each column's width, in characters: as wide as its widest heading or cell (an amount as it shows, with
// separators), between 8 and 60. The title and subtitle overflow into the empty cells beside them.
function widths(sheet: ReportSheet) {
  const places = minorDigits(sheet.currency);
  const shown = (value: SheetCell) => typeof value == "number" ? (Math.abs(value) / 10 ** places).toLocaleString("en-GH", { minimumFractionDigits: places }).length + 2 : (value ?? "").length;

  return sheet.columns.map((heading, index) => Math.min(60, Math.max(8, heading.length, ...sheet.rows.map(row => shown(row.cells[index] ?? null))) + 2));
}

// A column's letters: 0 is A, 25 Z, 26 AA.
function columnName(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : columnName(Math.floor(index / 26) - 1) + String.fromCharCode(65 + index % 26);
}

// A worksheet's name: at most 31 characters, none of : \ / ? * [ ].
function sheetName(title: string) {
  return title.replace(/[:\\/?*[\]]/g, " ").slice(0, 31) || "Report";
}

function escape(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
