import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { fiscalYearFrom } from "./support/profile.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
const api = await import("./support/stub.ts");
const { reportQuery, reportQueryOf } = await import("@/shared/reports");

// ---------- The stub ----------
await api.signIn("ama@mensah.test", "password");
const accounts = (await api.accounts()).accounts;
const id = code => accounts.find(a => a.code == code).id;
let tb = await api.trialBalance({ asAt: null, compare: "previous" });
const tbRow = name => tb.rows.find(r => r.name == name);
check("the trial balance today: debits equal credits, in both columns", tb.totals.debit.join() == tb.totals.credit.join() && tb.totals.debit[0] == 44731300 && tb.columns.map(c => c.to).join() == "2026-11-02,2026-10-02");
check("…each account a debit or a credit", tbRow("GCB current account").debit[0] == 10565850 && tbRow("GCB current account").credit[0] == 0 && tbRow("Sales").credit[0] == 24927350 && tbRow("Sales").debit[0] == 0);
check("…the year's unrealised gain worked out, as a credit; the dollar account at today's rate", tbRow("Unrealised exchange gain")?.accountId === null && tbRow("Unrealised exchange gain").credit[0] == 12000 && tbRow("Ecobank USD account").debit[0] == 960000 && !tbRow("Earlier years' earnings"));
check("…in code order, by type; the archived van with nothing left out", tb.rows.filter(r => r.accountId).map(r => r.code).join() == accounts.filter(a => !a.archived || a.code != "1520").map(a => a.code).filter(c => c != "1520").sort().join() && !tbRow("Delivery van (sold)"));
await fiscalYearFrom(7);
tb = await api.trialBalance({ asAt: null, compare: "none" });
check("a fiscal year from July: income from July, January to June as earlier years' earnings; still equal", tbRow("Earlier years' earnings")?.credit[0] > 0 && tbRow("Sales").credit[0] < 24927350 && tb.totals.debit[0] == tb.totals.credit[0]);
await fiscalYearFrom(1);

let gl = await api.generalLedger({ period: "last-month", from: null, to: null, compare: "none", accountId: null });
const glAccount = code => gl.accounts.find(a => a.code == code);
const cash = glAccount("1000");
check("the general ledger for October: each account with a balance or lines, in code order", gl.columns.map(c => `${c.from}..${c.to}`).join() == "2026-10-01..2026-10-31" && gl.accounts.map(a => a.code).join() == [...gl.accounts.map(a => a.code)].sort().join() && !glAccount("1520") && gl.recorded);
check("…an account's opening balance, its lines oldest first with the balance after each, its closing", cash.lines.length > 0 && cash.lines.every((l, i) => i == 0 || l.date >= cash.lines[i - 1].date) && cash.lines[0].balance == cash.opening + cash.lines[0].debit - cash.lines[0].credit && cash.closing == cash.opening + cash.debit - cash.credit && cash.closing == cash.lines.at(-1).balance);
check("…a liability's balance on its normal side", glAccount("2000").closing == glAccount("2000").opening + glAccount("2000").credit - glAccount("2000").debit);
check("…the dollar account in dollars", glAccount("1030").currency == "USD" && glAccount("1030").closing == 80000);
check("…income from the fiscal year's start", glAccount("4000").opening == -(await api.generalLedger({ period: "custom", from: "2026-01-01", to: "2026-09-30", compare: "none", accountId: id("4000") })).accounts[0].closing * -1);
gl = await api.generalLedger({ period: "last-month", from: null, to: null, compare: "none", accountId: id("1010") });
check("one account, asked for", gl.accounts.length == 1 && gl.accounts[0].code == "1010");
gl = await api.generalLedger({ period: "last-year", from: null, to: null, compare: "none", accountId: null });
check("a period with nothing: no accounts", !gl.recorded && gl.accounts.length == 0);
check("the query keeps an account", reportQuery({ account: "12" }).account == 12 && reportQuery({ account: "x" }).account === null && reportQueryOf({ ...reportQuery({}), account: 7 }).account == "7");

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
const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
const type = (el, value) => { el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); };
const change = (el, value) => { if(el.type == "checkbox") el.checked = value; else el.value = value; el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const go = async path => { await router.push(path); await settle(); };
const rows = () => [...root.querySelectorAll("table.trial tbody tr")];
const row = label => rows().find(tr => text(tr.querySelector("td"))?.replace(/^\d+ /, "") == label);

await sessionStore.signIn("ama@mensah.test", "password");
await go("/reports/trial-balance");
check("the trial balance, under Reports in the sidebar", text($("nav.nav a[aria-current='page']")) == "Trial balance" && $("#report-as-at")?.value == "2026-11-02" && text($(".report-sub")).includes("as at 2 Nov 2026"));
check("…debits and credits, their totals, which agree", [...root.querySelectorAll("table.trial thead th")].map(text).join() == "Account,Debit,Credit" && text(rows().at(-1)) == "Totals 447,313.00 447,313.00" && text($(".balanced")) == "✓ Debits equal credits.", text(rows().at(-1)));
check("…an account's amount opens its entries to that day; a worked-out line doesn't", row("GCB current account")?.querySelector("a")?.getAttribute("href")?.endsWith("?to=2026-11-02") && text(row("Unrealised exchange gain (worked out)")) == "Unrealised exchange gain (worked out) 120.00" && !row("Unrealised exchange gain (worked out)").querySelector("a"));
check("…accounts with nothing left out", !row("Opening balance equity"));
change(root.querySelectorAll(".switches input")[1], true); await settle();
check("Show zero balances brings them back", !!row("Opening balance equity"));
change(root.querySelectorAll(".switches input")[1], false); await settle();
change(root.querySelectorAll(".switches input")[0], true); await settle();
check("Summary: each sub-type's net balance", [...root.querySelectorAll("table.trial thead th")][0].textContent == "Sub-type" && text(row("Cash and bank")) == "Cash and bank 127,078.50" && text(rows().at(-1)) == "Totals 447,313.00 447,313.00", text(row("Cash and bank")));
change(root.querySelectorAll(".switches input")[0], false); await settle();
change($("#report-compare"), "year"); await settle();
check("Compare with last year: two more columns", [...root.querySelectorAll("table.trial thead th")].map(text).join() == "Account,Debit,Credit,Debit, 2 Nov 2025,Credit, 2 Nov 2025" && w.location.search == "?compare=year");

await go("/reports/general-ledger");
check("the general ledger, last month by default; no Compare with or switches", text($(".report-sub")) == "Mensah & Sons Trading · Oct 2026 · each account in its own currency" && !$("#report-compare") && !$(".switches") && !!$("#report-account"));
const first = $(".ledger-account");
check("…each account: its name opening its entries for the period, an opening balance, lines, a closing balance", text(first.querySelector("h3")) == "1000 · Cash on hand" && first.querySelector("h3 a").getAttribute("href").endsWith("?from=2026-10-01&to=2026-10-31") && text(first.querySelector("tbody tr")).startsWith("Opening balance, 1 Oct 2026") && text([...first.querySelectorAll("tbody tr")].at(-1)).startsWith("Closing balance, 31 Oct 2026") && first.querySelector("tbody tr:nth-child(2) a").getAttribute("href").startsWith("/transactions/"));
check("…the dollar account says its currency", [...root.querySelectorAll(".ledger-account h3")].some(h => text(h) == "1030 · Ecobank USD account (in USD)"));
const picker = $("#report-account");
type(picker, "gcb"); key(picker, "Enter"); await settle();
check("Account: just that one, in the URL", root.querySelectorAll(".ledger-account").length == 1 && text($(".ledger-account h3")) == "1010 · GCB current account" && /account=\d+/.test(w.location.search), w.location.search);
const clear = $(".report-tools .picker-clear");
clear.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); await settle();
check("…cleared: all of them again", root.querySelectorAll(".ledger-account").length > 10 && !w.location.search.includes("account"));
change($("#report-period"), "last-year"); await settle();
check("a period with nothing says so", text($(".report .empty")) == "Nothing was recorded in 2025. Try another period.");

// A year of lines, a page at a time.
await go("/reports/general-ledger?period=this-year");
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const pager = () => $(".report .pager");
const lineRows = () => root.querySelectorAll(".ledger-account tbody tr:not(.ends)").length;
const total = Number(text(pager().querySelector(".muted")).match(/of ([\d,]+)$/)?.[1].replace(/,/g, ""));
check("a year of lines comes a page at a time: which of how many, at most 100 on the page, Previous off", /^Lines 1–100 of [\d,]+$/.test(text(pager().querySelector(".muted"))) && total > 200 && lineRows() == 100 && pager().querySelector("button").disabled && w.location.search == "?period=this-year", `${text(pager().querySelector(".muted"))} ${lineRows()}`);
const sections = () => [...root.querySelectorAll(".ledger-account")];
const title = section => text(section.querySelector("h3 a"));
const lastOnFirst = sections().at(-1);
const closesFirst = !!lastOnFirst.querySelector("tr.total");
check("…an account the page begins has its opening balance and doesn't say it's continued", sections().every(section => !!section.querySelector("tr.ends") && !text(section.querySelector("h3")).includes("continued")));
click([...pager().querySelectorAll("button")].find(b => text(b).startsWith("Next"))); await settle();
check("Next: the next lines, the URL saying so", /^Lines 101–200 of /.test(text(pager().querySelector(".muted"))) && w.location.search == "?period=this-year&page=2", w.location.search);
const firstOnSecond = sections()[0];
check("…an account a page ends in the middle of goes on, on the next: named, said to be continued, with no opening balance, and no closing balance on the page before", (title(firstOnSecond) == title(lastOnFirst)) == !closesFirst && text(firstOnSecond.querySelector("h3")).includes("continued") == !closesFirst && (!closesFirst ? !firstOnSecond.querySelector("tbody tr.ends:first-child") : true), `${title(firstOnSecond)} | ${title(lastOnFirst)} ${closesFirst}`);
click([...pager().querySelectorAll("button")].find(b => text(b).startsWith("Show every line"))); await settle();
check("Show every line: all of them, each account whole, no pager", !pager() && w.location.search == "?period=this-year&page=all" && lineRows() == total && sections().every(section => section.querySelectorAll("tr.ends").length == 2), `${lineRows()} of ${total}`);
await go("/reports/general-ledger?period=this-year&page=9999");
check("a page past the last is the last", /^Lines \d+–[\d,]+ of [\d,]+$/.test(text(pager().querySelector(".muted"))) && [...pager().querySelectorAll("button")].find(b => text(b).startsWith("Next")).disabled, text(pager().querySelector(".muted")));
change($("#report-period"), "last-year"); await settle();
check("another period starts on its first page again", !w.location.search.includes("page"), w.location.search);

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
