import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("@/api/stub");
stub.delay = 200;
const api = await import("@/api/stub");
const { rangeLabel, percentChange, reportAmount } = await import("@/utilities/format");
const { reportQuery, reportQueryOf, sectionRows } = await import("@/shared/reports");
const range = (period, compare = "none", from = null, to = null) => api.profitAndLoss({ period, from, to, compare });
const cols = report => report.columns.map(c => `${c.from}..${c.to}`).join(" ");

// ---------- What a report covers (P3, P4) ----------
check("labels: a month, a year, a span, a day", rangeLabel("2026-10-01", "2026-10-31") == "Oct 2026" && rangeLabel("2026-01-01", "2026-12-31") == "2026" && rangeLabel("2026-01-01", "2026-11-02") == "1 Jan – 2 Nov 2026" && rangeLabel("2025-12-15", "2026-01-14") == "15 Dec 2025 – 14 Jan 2026" && /^2 Nov 2026$/.test(rangeLabel(null, "2026-11-02")));
check("amounts: no symbol, brackets for a negative; change in percent", reportAmount(-125050, "GHS") == "(1,250.50)" && reportAmount(0, "GHS") == "0.00" && percentChange(110, 100) == "+10.0%" && percentChange(90, 100) == "−10.0%" && percentChange(5, 0) == "—");
check("the query: defaults left out, dates only for a custom period", JSON.stringify(reportQueryOf({ ...reportQuery({}), compare: "previous", summary: true, from: "2026-01-01" })) == JSON.stringify({ compare: "previous", summary: "1" }) && reportQuery({ period: "nope", compare: "x", "as-at": "bad" }).period == "last-month" && reportQuery({ "as-at": "2026-10-31" }).asAt == "2026-10-31");
await api.signIn("ama@mensah.test", "password");
check("last month, against the month before", cols(await range("last-month", "previous")) == "2026-10-01..2026-10-31 2026-09-01..2026-09-30");
check("this month and quarter are whole; year to date runs to today", cols(await range("this-month")) == "2026-11-01..2026-11-30" && cols(await range("this-quarter")) == "2026-10-01..2026-12-31" && cols(await range("year-to-date", "previous")) == "2026-01-01..2026-11-02 2025-01-01..2025-11-02");
check("last quarter and year, against the same period last year", cols(await range("last-quarter", "year")) == "2026-07-01..2026-09-30 2025-07-01..2025-09-30" && cols(await range("last-year")) == "2025-01-01..2025-12-31");
check("custom: against as many days just before", cols(await range("custom", "previous", "2026-10-10", "2026-10-19")) == "2026-10-10..2026-10-19 2026-09-30..2026-10-09");

// ---------- Profit and loss (P1, P10) ----------
let pl = await range("year-to-date");
const row = (section, name) => section.groups.flatMap(g => g.rows).find(r => r.name == name);
check("profit and loss, year to date: net profit, gross profit after cost of sales", pl.netProfit[0] == 6159350 && pl.grossProfit[0] == pl.income.totals[0] - pl.costOfSales.totals[0] && pl.netProfit[0] == pl.grossProfit[0] - pl.expenses.totals[0] && pl.recorded);
check("…the dollar account's unrealised gain, worked out under other income", row(pl.income, "Unrealised exchange gain")?.amounts[0] == 12000 && row(pl.income, "Unrealised exchange gain").accountId === null && pl.income.groups.find(g => g.label == "Other income").rows.length == 2);
check("…by sub-type, with totals", pl.income.groups.map(g => g.label).join() == "Operating income,Other income" && pl.expenses.groups.map(g => g.label).join() == "Operating expenses,Other expenses" && pl.costOfSales.groups.map(g => g.label).join() == "Cost of sales");
pl = await range("last-month", "previous");
check("last month against September: two columns, and Office supplies at nothing in October", pl.netProfit.length == 2 && row(pl.expenses, "Office supplies").amounts.join() == "0,0" && pl.netProfit[0] == 1194650);
check("last year: nothing recorded", !(await range("last-year")).recorded);

// ---------- The balance sheet (P1, P9, P10) ----------
let bs = await api.balanceSheet({ asAt: null, compare: "previous" });
check("the balance sheet today, against a month before", bs.columns.map(c => c.to).join() == "2026-11-02,2026-10-02" && bs.columns.every(c => c.from === null) && bs.recorded);
check("…assets equal liabilities and equity, in both columns", bs.assets.totals.join() == bs.liabilitiesAndEquity.join() && bs.assets.totals[0] == 20038871);
check("…current year earnings worked out: this year's profit, with the unrealised gain", row(bs.equity, "Current year earnings")?.amounts[0] == 6159350 && row(bs.equity, "Current year earnings").accountId === null && !row(bs.equity, "Earlier years' earnings"));
check("…the dollar account at today's rate", row(bs.assets, "Ecobank USD account").amounts[0] == 960000);
check("before the books start: nothing recorded", !(await api.balanceSheet({ asAt: "2025-12-31", compare: "none" })).recorded);
await api.updateOrganization({ ...(await api.organizationSettings()), fiscalYearStart: 7 });
bs = await api.balanceSheet({ asAt: null, compare: "none" });
check("a fiscal year from July: January to June is earlier years', in retained earnings", row(bs.equity, "Earlier years' earnings")?.amounts[0] + row(bs.equity, "Current year earnings").amounts[0] == 6159350 && row(bs.equity, "Earlier years' earnings").amounts[0] > 0 && bs.assets.totals[0] == bs.liabilitiesAndEquity[0]);
check("…and this year runs July to June", cols(await range("this-year")) == "2026-07-01..2027-06-30");
await api.updateOrganization({ ...(await api.organizationSettings()), fiscalYearStart: 1 });
// ---------- Rows (P5) ----------
pl = await range("last-month");
const kinds = rows => rows.map(r => `${r.kind}:${r.label}`);
let rows = sectionRows(pl.costOfSales, { summary: false, zeros: false });
check("a section of one sub-type named as it is: its accounts, no sub-heading", kinds(rows).join("|") == "type:Cost of sales|account:Cost of goods sold|total:Total cost of sales", kinds(rows).join("|"));
rows = sectionRows(pl.expenses, { summary: true, zeros: false });
check("Summary: each sub-type's subtotal", kinds(rows).join("|") == "type:Expenses|subtotal:Operating expenses|total:Total expenses", kinds(rows).join("|"));
check("zero balances left out, unless asked for", !sectionRows(pl.expenses, { summary: false, zeros: false }).some(r => r.label == "Office supplies") && sectionRows(pl.expenses, { summary: false, zeros: true }).some(r => r.label == "Office supplies"));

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
const change = (el, value) => { if(el.type == "checkbox") el.checked = value; else el.value = value; el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const go = async path => { await router.push(path); await settle(); };
const lines = () => [...root.querySelectorAll("table.statement tbody tr")];
const line = label => lines().find(tr => text(tr.querySelector("td"))?.replace(/^\d+ /, "") == label);
const head = () => [...root.querySelectorAll("table.statement thead th")].map(text).join();

await sessionStore.signIn("ama@mensah.test", "password");
await go("/reports");
check("Reports opens profit and loss; its reports are sub-items in the sidebar", w.location.pathname == "/reports/profit-and-loss" && [...root.querySelectorAll('nav.nav ul.sub[aria-label="Reports"] a')].map(text).join() == "Profit and loss,Balance sheet,Trial balance,General ledger,Cash flow,VAT summary,Aged receivables,Aged payables" && text($("nav.nav a[aria-current='page']")) == "Profit and loss");
check("profit and loss, last month by default", $("#report-period")?.value == "last-month" && $("#report-compare")?.value == "none" && text($(".report-sub")) == "Mensah & Sons Trading · Oct 2026 · in Ghanaian cedi (GH₵)" && head() == "Account,Oct 2026", `${text($(".report-sub"))} | ${head()}`);
check("…its sections, gross and net profit", text(line("Gross profit")) == `Gross profit ${reportAmount((await range("last-month")).grossProfit[0], "GHS")}` && text(line("Net profit")) == "Net profit 11,946.50" && line("Total income") && !line("Office supplies"), text(line("Net profit")));
const sales = line("Sales")?.querySelector("a");
check("an account's amount opens its entries for these dates", sales?.getAttribute("href")?.match(/^\/accounts\/\d+\?from=2026-10-01&to=2026-10-31$/) != null, sales?.getAttribute("href"));
change($("#report-compare"), "previous"); await settle();
check("Compare with the period before: in the URL, a column and the change", w.location.search == "?compare=previous" && head() == "Account,Oct 2026,Sept 2026,Change" && text(line("Net profit")).startsWith("Net profit 11,946.50 6,168.00 +93.7%"), `${w.location.search} | ${head()} | ${text(line("Net profit"))}`);
change(root.querySelectorAll(".switches input")[0], true); await settle();
check("Summary: sub-type totals only", w.location.search == "?compare=previous&summary=1" && !line("Sales") && !!line("Operating income"), w.location.search);
change(root.querySelectorAll(".switches input")[0], false); await settle();
change(root.querySelectorAll(".switches input")[1], true); await settle();
check("Show zero balances brings back the empty accounts", !!line("Office supplies") && w.location.search.includes("zeros=1"));
change($("#report-period"), "year-to-date"); await settle();
check("year to date: its span, and the unrealised gain, worked out", text($(".report-sub")).includes("1 Jan – 2 Nov 2026") && text(line("Net profit")).startsWith("Net profit 61,593.50") && text(lines().find(tr => text(tr).startsWith("Unrealised exchange gain"))) == "Unrealised exchange gain (worked out) 120.00 0.00 —", text(lines().find(tr => text(tr).startsWith("Unrealised"))));
change($("#report-period"), "custom"); await settle();
check("Custom…: From and To start from the dates shown", $("#report-from")?.value == "2026-01-01" && $("#report-to")?.value == "2026-11-02" && w.location.search.includes("period=custom&from=2026-01-01&to=2026-11-02"), w.location.search);
change($("#report-from"), "2026-10-01"); await settle();
check("…changing one", text($(".report-sub")).includes("1 Oct – 2 Nov 2026"));
change($("#report-period"), "last-year"); await settle();
check("a period with nothing recorded says so", text($(".report .empty")) == "Nothing was recorded in 2025. Try another period." && !$("table.statement"));

await go("/reports/balance-sheet");
check("the balance sheet, as at today", $("#report-as-at")?.value == "2026-11-02" && text($(".report-sub")).includes("as at 2 Nov 2026") && !$("#report-period") && text($(".balanced")) == "✓ Assets equal liabilities and equity: GH₵ 200,388.71.", text($(".report-sub")));
check("…current year earnings worked out, no link; Inventory with no sub-heading of its own", text(line("Current year earnings (worked out)")) == "Current year earnings (worked out) 61,593.50" && !line("Current year earnings (worked out)").querySelector("a") && !!line("Inventory") && !lines().some(tr => tr.classList.contains("subtype") && text(tr) == "Inventory"), text(line("Current year earnings (worked out)")));
check("…an account's balance opens its entries to that day", line("Cash on hand")?.querySelector("a")?.getAttribute("href")?.endsWith("?to=2026-11-02"));
change($("#report-as-at"), "2025-12-31"); await settle();
check("before the books start: nothing recorded", w.location.search == "?as-at=2025-12-31" && text($(".report .empty")) == "Nothing was recorded by 31 Dec 2025. Try a later day.");
await sessionStore.signIn("viewer@mensah.test", "password");
await go("/reports/balance-sheet");
check("a viewer opens reports", text($(".content h1")) == "Balance sheet" && !!$("table.statement"));

// An unrealised loss (P10), last, as it changes the books for the session
await api.signIn("ama@mensah.test", "password");
const usd = (await api.accounts()).accounts.find(a => a.code == "1030");
const fees = (await api.accounts()).accounts.find(a => a.code == "6050");
await api.createEntry({ date: "2026-11-02", reference: "FX-1", description: "Dollar fee", lines: [{ accountId: fees.id, memo: "", debit: 1100, credit: 0, contactId: null, dueDate: null }, { accountId: usd.id, memo: "", debit: 0, credit: 100, contactId: null, dueDate: null }], rate: 11 });
pl = await range("year-to-date");
bs = await api.balanceSheet({ asAt: null, compare: "none" });
check("a lower rate: an unrealised loss, under other expenses; the balance sheet still balances", row(pl.expenses, "Unrealised exchange loss")?.amounts[0] == 68000 && !row(pl.income, "Unrealised exchange gain") && bs.assets.totals[0] == bs.liabilitiesAndEquity[0], JSON.stringify(row(pl.expenses, "Unrealised exchange loss")));

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
