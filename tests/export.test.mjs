import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
const fake = useFakeApi();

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
const arrived = async () => { const before = downloads.length; for(let tries = 0; tries < 150 && downloads.length == before; tries++) await wait(20); return downloads.at(-1); };

await sessionStore.signIn("ama@mensah.test", "password");
await go("/reports/profit-and-loss");
check("each report has an Export menu button", text(button()) == "Export ▾" && button().getAttribute("aria-haspopup") == "menu" && button().getAttribute("aria-expanded") == "false" && !button().disabled);
click(button()); await wait(20);
check("…opening it: Print, CSV, Excel and PDF, the first focused", button().getAttribute("aria-expanded") == "true" && items().map(b => text(b)).join() == "Print or Save as PDF,CSV .csv,Excel .xlsx,PDF .pdf" && document.activeElement == items()[0]);
key(document.activeElement, "ArrowDown");
check("…the arrow keys move", document.activeElement == items()[1]);
key(document.activeElement, "Escape"); await wait(20);
check("…Escape closes it, back to the button", !$(".export-menu") && document.activeElement == button());
click(button()); await wait(20); click(items()[0]); await wait(20);
check("Print prints the page", printed == 1 && !$(".export-menu"));
check("…the printed foot says who and when (the page margin box's text)", /^"Printed from Ledger on \d+ \w+ \d{4} by ama"$/.test(document.documentElement.style.getPropertyValue("--print-foot")), document.documentElement.style.getPropertyValue("--print-foot"));

// ---------- The files are the API's (H43) ----------
// What a click on a menu item asks the API for, and what comes of it: the file, named as the API names it.
const asked = () => fake.calls.filter(call => call.path.includes("/export")).map(call => call.path.replace("/api/organisations/1/", ""));
const exportAs = async label => {
  const before = downloads.length, requests = asked().length;
  click(button()); await wait(20); click(items().find(b => text(b).startsWith(label)));
  for(let tries = 0; tries < 150 && downloads.length == before; tries++) await wait(20);
  const last = downloads.at(-1);
  return { name: downloads.length > before ? last.name : null, type: last?.blob.type, text: downloads.length > before ? await readBlob(last.blob) : null, request: asked().slice(requests).join() };
};
await go("/reports/profit-and-loss");
let file = await exportAs("CSV");
check("CSV: asked of the API, with the page's period; the file is the API's, named as it names it", file.request == "reports/profit-and-loss/export?period=last-month&format=csv" && file.name == "profit-and-loss.csv" && file.text == "profit-and-loss as csv" && file.type.startsWith("text/csv"), JSON.stringify(file));
file = await exportAs("Excel");
check("Excel and PDF the same, the format asked for", file.request.endsWith("format=xlsx") && file.name == "profit-and-loss.xlsx" && file.type.includes("spreadsheetml"), JSON.stringify(file));
file = await exportAs("PDF");
check("…PDF", file.request.endsWith("format=pdf") && file.name == "profit-and-loss.pdf" && file.type == "application/pdf", JSON.stringify(file));
await go("/reports/profit-and-loss?compare=previous");
file = await exportAs("CSV");
check("compared: the comparison asked for, so the file has its columns", file.request.includes("compare=previous"), file.request);
await go("/reports/profit-and-loss?period=custom&from=2026-10-05&to=2026-10-20");
file = await exportAs("CSV");
check("a custom period: its dates", file.request.includes("period=custom") && file.request.includes("from=2026-10-05") && file.request.includes("to=2026-10-20"), file.request);
await go("/reports/trial-balance");
file = await exportAs("CSV");
check("the trial balance: no period, it isn't of one", file.request == "reports/trial-balance/export?format=csv", file.request);
await go("/reports/trial-balance?as-at=2026-10-31");
file = await exportAs("CSV");
check("…as at the day it's showing", file.request == "reports/trial-balance/export?as_at=2026-10-31&format=csv", file.request);
await go("/reports/general-ledger");
file = await exportAs("Excel");
check("the general ledger: asked once, whole — not the page of it on screen", file.request.startsWith("reports/general-ledger/export?") && !file.request.includes("page=") && file.name == "general-ledger.xlsx", file.request);
await go("/reports/vat?period=last-quarter");
file = await exportAs("CSV");
check("the VAT summary", file.request.startsWith("reports/vat-summary/export?") && file.request.includes("period=last-quarter"), file.request);
await go("/reports/aged-receivables");
file = await exportAs("CSV");
check("aged receivables: the side it's showing", file.request.startsWith("reports/ageing/export?") && file.request.includes("side=Receivables"), file.request);
await go("/reports/aged-payables");
file = await exportAs("CSV");
check("…and payables", file.request.includes("side=Payables"), file.request);
for(const path of ["/reports/balance-sheet", "/reports/cash-flow"]) {
  await go(path);
  file = await exportAs("PDF");
  check(`${path}: a file`, file.name?.endsWith(".pdf"), file.request);
}
await go("/reports/balance-sheet?as-at=2025-12-31");
check("nothing recorded: nothing to export", button().disabled);

// While the file's being made, the menu says so; and when the API refuses, the user is told, and nothing is downloaded.
await go("/reports/profit-and-loss");
fake.get("/api/organisations/{organisation}/reports/{report}/export", () => ({ status: 422, json: { message: "That report has too many rows to make as a PDF; narrow the period." } }));
const before = downloads.length;
click(button()); await wait(20); click(items().find(b => text(b).startsWith("PDF"))); await wait(5);
check("making a file: the button says so, and waits", text(button()) == "Exporting…" && button().disabled, text(button()));
await settle(); await wait(60);
check("…refused: told so with the API's own words, nothing downloaded, the button back", downloads.length == before && text(button()) == "Export ▾" && !button().disabled && /too many rows/.test(document.body.textContent), text(button()));

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
