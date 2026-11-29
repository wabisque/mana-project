import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
// What the browser would download, and printing.
const downloads = [];
let printed = 0;
w.URL.createObjectURL = blob => { downloads.push({ blob }); return `blob:${downloads.length}`; };
w.URL.revokeObjectURL = () => {};
globalThis.URL.createObjectURL = w.URL.createObjectURL; globalThis.URL.revokeObjectURL = w.URL.revokeObjectURL;
// download() lets a file's link go a minute later; that timer mustn't keep the suite's process alive for it.
const later = globalThis.setTimeout; globalThis.setTimeout = (callback, ms, ...rest) => { const timer = later(callback, ms, ...rest); if(ms >= 10_000) timer.unref(); return timer; };
w.HTMLAnchorElement.prototype.click = function() { const last = downloads.at(-1); if(last) last.name = this.download; };
w.print = () => printed++;
const readBlob = blob => new Promise(resolve => { const reader = new w.FileReader(); reader.onload = () => resolve(reader.result); reader.readAsText(blob); });
const api = await import("./support/stub.ts");
const { csvOf } = await import("@/exports/csv");
const { fileName, plainAmount } = await import("@/exports/sheet");
const { crc32, zip } = await import("@/exports/zip");
const { xlsxOf } = await import("@/exports/xlsx");
const { pdfOf } = await import("@/exports/pdf");

// ---------- CSV (P7) ----------
check("amounts as a spreadsheet reads them", plainAmount(-125050, "GHS") == "-1250.50" && plainAmount(0, "GHS") == "0.00" && plainAmount(5, "GHS") == "0.05");
const csv = csvOf({ title: "Profit and loss", subtitle: "Mensah & Sons Trading · Oct 2026", filename: "x", currency: "GHS", columns: ["Code", "Account", "Oct 2026"], rows: [{ kind: "heading", cells: ["", "Income"] }, { kind: "row", cells: ["4000", "Sales, cash and card", 2456900] }, { kind: "row", cells: ["", 'The "difference"', null] }] });
check("CSV: a byte order mark, the title and subtitle, a blank line, the columns, the rows, CRLF", csv == '﻿Profit and loss\r\nMensah & Sons Trading · Oct 2026\r\n\r\nCode,Account,Oct 2026\r\n,Income\r\n4000,"Sales, cash and card",24569.00\r\n,"The ""difference""",\r\n', JSON.stringify(csv));
check("file names from the report and its dates", fileName("Profit and loss", "2026-10-01", "to", "2026-10-31") == "profit-and-loss-2026-10-01-to-2026-10-31" && fileName("Aged receivables", "2026-11-02") == "aged-receivables-2026-11-02");

// ---------- Excel and PDF, by Ledger (P8) ----------
const bytes = text => new TextEncoder().encode(text);
const ascii = data => String.fromCharCode(...data);
check("CRC-32 as zip reckons it", crc32(bytes("123456789")) == 0xCBF43926 && crc32(new Uint8Array()) == 0);
const archive = zip([{ name: "a.txt", data: bytes("hello") }, { name: "dir/b.xml", data: bytes("<b/>") }]);
const view = new DataView(archive.buffer);
const end = archive.length - 22;
check("a zip: local headers, the files stored as they are, the central directory and its end", view.getUint32(0, true) == 0x04034B50 && view.getUint32(14, true) == crc32(bytes("hello")) && ascii(archive.slice(30, 35)) == "a.txt" && ascii(archive.slice(35, 40)) == "hello" && view.getUint32(end, true) == 0x06054B50 && view.getUint16(end + 10, true) == 2 && view.getUint32(view.getUint32(end + 16, true), true) == 0x02014B50);
const sample = { title: "Profit and loss", subtitle: "Mensah & Sons Trading · Oct 2026 · in Ghanaian cedi (GH₵)", filename: "x", currency: "GHS", columns: ["Code", "Account", "Oct 2026"], rows: [{ kind: "heading", cells: ["", "Income"] }, { kind: "row", cells: ["4000", "Sales & services", 2456900] }, { kind: "row", cells: ["4100", "Refunds", -12550] }, { kind: "total", cells: ["", "Net profit", 2444350] }] };
const book = xlsxOf(sample);
const names = []; for(let at = 0; new DataView(book.buffer).getUint32(at, true) == 0x04034B50;) { const v = new DataView(book.buffer); const nameLength = v.getUint16(at + 26, true); names.push(ascii(book.slice(at + 30, at + 30 + nameLength))); at += 30 + nameLength + v.getUint32(at + 18, true); }
check("an .xlsx: its six parts", names.join() == "[Content_Types].xml,_rels/.rels,xl/workbook.xml,xl/_rels/workbook.xml.rels,xl/styles.xml,xl/worksheets/sheet1.xml", names.join());
const whole = new TextDecoder().decode(book);
check("…amounts as numbers in cedis, text escaped, totals bold, the columns frozen", whole.includes('<c r="C6" s="2"><v>24569</v></c>') && whole.includes('<v>-125.5</v>') && whole.includes("Sales &amp; services") && whole.includes('<c r="C8" s="3"><v>24443.5</v></c>') && whole.includes('state="frozen"') && whole.includes('formatCode="#,##0.00;(#,##0.00)"'));
const pdfText = ascii(pdfOf(sample, "Printed from Ledger on 4 Nov 2026 by Ama"));
const xrefAt = Number(pdfText.match(/startxref\n(\d+)/)[1]);
const offsets = pdfText.slice(xrefAt).match(/^\d{10} 00000 n $/gm).map(line => parseInt(line, 10));
check("a PDF: 1.4, its cross-reference offsets each at their object", pdfText.startsWith("%PDF-1.4") && pdfText.trimEnd().endsWith("%%EOF") && pdfText.slice(xrefAt).startsWith("xref") && offsets.every((offset, index) => pdfText.slice(offset).startsWith(`${index + 1} 0 obj`)) && offsets.length == 6);
check("…in Helvetica, its text in WinAnsi: the cedi as ¢, the middle dot, brackets escaped", pdfText.includes("/BaseFont /Helvetica ") && pdfText.includes("/BaseFont /Helvetica-Bold") && pdfText.includes("(Mensah & Sons Trading \\267 Oct 2026 \\267 in Ghanaian cedi \\(GH\\242\\)) Tj") && pdfText.includes("(\\(125.50\\)) Tj") && pdfText.includes("(Page 1 of 1) Tj"));
const long = { ...sample, rows: Array.from({ length: 120 }, (_, index) => ({ kind: "row", cells: [String(index), `Line ${index}`, index * 100] })) };
const many = ascii(pdfOf(long, "foot"));
check("…a long report: pages, each with its columns again, numbered", (many.match(/\/Type \/Page /g) ?? []).length == 3 && (many.match(/\(Code\) Tj/g) ?? []).length == 3 && many.includes("(Page 3 of 3) Tj") && many.includes("(Profit and loss \\(continued\\)) Tj"));
const wide = { ...sample, columns: ["Code", "Account", "Date", "Reference", "Description", "Memo", "Debit", "Credit", "Balance"], rows: [{ kind: "row", cells: ["1000", "Cash on hand", "2026-10-08", "JE-0242", "Cash sales for the second week of October at the shop", "A long memo about it", 107250, null, 614700] }] };
const aged = { ...sample, title: "Aged receivables", columns: ["Customer", "Not yet due", "1–30 days", "31–60 days", "61–90 days", "Over 90 days", "Total"], rows: [{ kind: "row", cells: ["Kumasi Traders", 0, 642814, 0, 0, 0, 642814] }, { kind: "row", cells: ["Down", -125, -0, 0, 0, 0, -125] }] };
const agedText = ascii(pdfOf(aged, "foot"));
check("…a column as wide as its widest text isn't cut; the minus sign written as a hyphen", agedText.includes("(Over 90 days) Tj") && !agedText.includes("\\205") && ascii(pdfOf({ ...sample, rows: [{ kind: "row", cells: ["", "Change", "−8.8%"] }] }, "f")).includes("(-8.8%) Tj"));
check("…a wide one turns landscape", ascii(pdfOf(wide, "foot")).includes("/MediaBox [0 0 841.89 595.28]"));

// ---------- The pages ----------
api.stub.start();
w.sessionStorage.removeItem("mana:session");
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let sessionStore;
const Probe = { setup() { sessionStore = useSession(); return {}; }, template: `<i></i>` };
createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = el => el?.textContent.replace(/\s+/g, " ").trim() ?? null;
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
const go = async path => { await router.push(path); await settle(); };
const button = () => $(".export > button");
const items = () => [...root.querySelectorAll(".export-menu button")];
// The file made once a menu item's been clicked: waited for, since a report on screen a page at a time fetches the rest first.
const made = async () => { const before = downloads.length; for(let tries = 0; tries < 150 && downloads.length == before; tries++) await wait(20); return downloads.at(-1); };
const exportCsv = async () => { click(button()); await wait(20); click(items().find(b => text(b).startsWith("CSV"))); const last = await made(); return { name: last.name, text: await readBlob(last.blob) }; };
const lines = file => file.text.replace(/^﻿/, "").split("\r\n");

await sessionStore.signIn("ama@mensah.test", "password");
await go("/reports/profit-and-loss");
check("each report has an Export menu button", text(button()) == "Export ▾" && button().getAttribute("aria-haspopup") == "menu" && button().getAttribute("aria-expanded") == "false" && !button().disabled);
click(button()); await wait(20);
check("…opening it: Print and CSV, the first focused", button().getAttribute("aria-expanded") == "true" && items().map(b => text(b)).join() == "Print or Save as PDF,CSV .csv,Excel .xlsx,PDF .pdf" && document.activeElement == items()[0]);
key(document.activeElement, "ArrowDown");
check("…the arrow keys move", document.activeElement == items()[1]);
key(document.activeElement, "Escape"); await wait(20);
check("…Escape closes it, back to the button", !$(".export-menu") && document.activeElement == button());
click(button()); await wait(20); click(items()[0]); await wait(20);
check("Print prints the page", printed == 1 && !$(".export-menu"));
check("…the printed foot says who and when (the page margin box's text)", /^"Printed from Ledger on \d+ \w+ \d{4} by ama"$/.test(document.documentElement.style.getPropertyValue("--print-foot")), document.documentElement.style.getPropertyValue("--print-foot"));
let file = await exportCsv();
check("CSV: profit and loss, named by its dates", file.name == "profit-and-loss-2026-10-01-to-2026-10-31.csv" && lines(file)[0] == "Profit and loss" && lines(file)[1] == "Mensah & Sons Trading · Oct 2026 · in Ghanaian cedi (GH₵)" && lines(file)[3] == "Code,Account,Oct 2026", lines(file).slice(0, 4).join(" | "));
check("…its rows: headings, accounts, totals and net profit", lines(file).includes(",Income") && lines(file).some(l => /^4000,Sales,\d+\.\d\d$/.test(l)) && lines(file).includes(",Net profit,11946.50"), lines(file).slice(4, 9).join(" | "));
await go("/reports/profit-and-loss?compare=previous");
file = await exportCsv();
check("…compared: a column per period and the change", lines(file)[3] == "Code,Account,Oct 2026,Sept 2026,Change" && lines(file).includes(",Net profit,11946.50,6168.00,+93.7%"));
await go("/reports/trial-balance");
file = await exportCsv();
check("the trial balance: Debit and Credit, totals", file.name == "trial-balance-2026-11-02.csv" && lines(file)[3] == "Code,Account,Debit,Credit" && lines(file).includes("1010,GCB current account,105658.50,") && lines(file).includes(",Totals,447313.00,447313.00"), lines(file).slice(3, 6).join(" | "));
await go("/reports/general-ledger");
file = await exportCsv();
check("the general ledger: a heading per account, its opening, lines and closing", lines(file)[3] == "Code,Account,Date,Reference,Description,Memo,Debit,Credit Balance".replace("Credit Balance", "Credit,Balance") && lines(file)[4] == "1000,Cash on hand" && lines(file)[5].startsWith(",,,,\"Opening balance, 1 Oct 2026\",,,,") && lines(file).some(l => l.startsWith(",,,,\"Closing balance, 31 Oct 2026\"")), lines(file).slice(3, 7).join(" | "));
await go("/reports/general-ledger?period=this-year");
const everything = Number(text($(".report .pager .muted")).match(/of ([\d,]+)$/)?.[1].replace(/,/g, ""));
file = await exportCsv();
check("the general ledger on screen a page at a time: the file has every line of it, not the page's", everything > 200 && lines(file).filter(line => /^,,\d{4}-\d\d-\d\d,/.test(line)).length == everything, `${lines(file).filter(line => /^,,\d{4}-\d\d-\d\d,/.test(line)).length} of ${everything}`);
await go("/reports/vat?period=last-quarter");
file = await exportCsv();
check("the VAT summary", file.name == "vat-summary-2026-07-01-to-2026-09-30.csv" && lines(file).slice(3, 7).join(" | ") == "Code,Tax account,Collected,Paid,Net | 2100,VAT payable,3650.40,9272.89,-5622.49 | 2110,PAYE and SSNIT payable,1800.00,1800.00,0.00 | ,To reclaim,5450.40,11072.89,-5622.49", lines(file).slice(3, 7).join(" | "));
await go("/reports/aged-receivables");
file = await exportCsv();
check("aged receivables", file.name == "aged-receivables-2026-11-02.csv" && lines(file).slice(3, 6).join(" | ") == "Customer,Not yet due,1–30 days,31–60 days,61–90 days,Over 90 days,Total | Kumasi Traders,0.00,6649.80,0.00,0.00,0.00,6649.80 | Totals,0.00,6649.80,0.00,0.00,0.00,6649.80", lines(file).slice(3, 6).join(" | "));
await go("/reports/balance-sheet?as-at=2025-12-31");
check("nothing recorded: nothing to export", button().disabled);
const exportAs = async label => { click(button()); await wait(20); click(items().find(b => text(b).startsWith(label))); const last = await made(); return { name: last.name, size: last.blob.size, type: last.blob.type }; };
await go("/reports/general-ledger");
let file2 = await exportAs("Excel");
check("Excel downloads an .xlsx", file2.name == "general-ledger-2026-10-01-to-2026-10-31.xlsx" && file2.type == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" && file2.size > 5000, JSON.stringify(file2));
file2 = await exportAs("PDF");
check("PDF downloads a .pdf", file2.name == "general-ledger-2026-10-01-to-2026-10-31.pdf" && file2.type == "application/pdf" && file2.size > 5000, JSON.stringify(file2));
for(const path of ["/reports/balance-sheet", "/reports/cash-flow"]) {
  await go(path);
  file = await exportCsv();
  check(`${path}: a file`, file.name.endsWith(".csv") && lines(file).length > 10, file.name);
}

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
