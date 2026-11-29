import { check } from "./support/check.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

// The books are the API's: answered by the fake, through the stub's logic.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const { sampleYear, SAMPLE_TODAY } = await import("./support/sample.ts");
const api = await import("./support/stub.ts");

// The sample year (T12)
const year = sampleYear(), first = year.entries, second = sampleYear().entries;
check("the same entries every time", JSON.stringify(first) == JSON.stringify(second) && first.length == 235, first.length);
const sales = year.invoices.filter(i => i.kind == "invoice"), stock = year.invoices.filter(i => i.kind == "bill");
check("the sales on credit are invoices (I13): ten issued, a month each from January to October, one voided, and a draft", sales.filter(i => i.issued && !i.voided).map(i => i.date.slice(5, 7)).join() == "01,02,03,04,05,06,07,08,09,10" && sales.filter(i => i.voided).map(i => `${i.contact} ${i.date} ${i.voided}`).join() == "Tamale Stores 2026-10-20 2026-10-22" && sales.filter(i => !i.issued).map(i => `${i.contact} ${i.date}`).join() == "Adom Traders 2026-11-02" && sales.every(i => i.number === null && !i.pricesIncludeTax));
check("…each a line on Sales at VAT 20%, due after the customer's terms", sales.every(i => i.lines.length == 1 && i.lines[0].account == "4000" && i.lines[0].rate == "VAT 20%" && i.dueDate > i.date));
check("the stock bought is Tema Supplies' bills, two a month, under their numbers, VAT 20% included, after the invoices (I1)", stock.length == 20 && year.invoices.indexOf(stock[0]) == sales.length && stock.map(b => b.number).join() == Array.from({ length: 20 }, (_, i) => `TS-${4301 + i}`).join() && stock.every(b => b.contact == "Tema Supplies" && b.issued && !b.voided && b.pricesIncludeTax && b.lines.length == 1 && b.lines[0].account == "1200" && b.lines[0].rate == "VAT 20%" && b.dueDate > b.date) && stock.map(b => b.date.slice(5, 7)).join() == "01,01,02,02,03,03,04,04,05,05,06,06,07,07,08,08,09,09,10,10", stock.map(b => b.number).join());
check("in date order, from an opening entry on 1 January to the stub's today", first[0].opening && first[0].date == "2026-01-01" && first.slice(1).every(e => !e.opening) && first.every((e, i) => i == 0 || first[i - 1].date <= e.date) && first.at(-1).date == SAMPLE_TODAY);
const base = (entry, [code, debit, credit]) => code == "1030" ? [Math.round(debit * entry.rate), Math.round(credit * entry.rate)] : [debit, credit];
check("every entry balances in cedis, with two or more lines", first.every(e => e.lines.length >= 2 && e.lines.reduce((s, l) => s + base(e, l)[0], 0) == e.lines.reduce((s, l) => s + base(e, l)[1], 0)));
check("each line is a debit or a credit, never both, never negative or zero", first.every(e => e.lines.every(([, d, c]) => (d > 0) != (c > 0) && d >= 0 && c >= 0)));
check("an entry on the dollar account records its rate; no other does", first.every(e => e.lines.some(([code]) => code == "1030") == (e.rate !== null)));

// Balances and the dashboard, worked out from them
const chart = await api.accounts();
const byCode = code => chart.accounts.find(a => a.code == code);
const dashboard = { month: await api.dashboard("month"), quarter: await api.dashboard("quarter"), year: await api.dashboard("year") };
const total = type => chart.accounts.filter(a => a.type == type).reduce((s, a) => s + a.baseBalance, 0);
check("the year's income and expenses are the income and expense accounts' balances", dashboard.year.figures.income.amount == total("income") && dashboard.year.figures.expenses.amount == total("expense"));
check("profit is income less expenses, in every period", Object.values(dashboard).every(d => d.figures.profit.amount == d.figures.income.amount - d.figures.expenses.amount));
check("cash and bank is the same whatever the period", new Set(Object.values(dashboard).map(d => d.figures.cash.amount)).size == 1);
check("this month is 1–2 November, against 1–2 October: rent both times, so no change in expenses", dashboard.month.figures.expenses.amount == 180000 && dashboard.month.figures.expenses.change == 0);
check("this quarter's income is October's and November's so far", dashboard.quarter.figures.income.amount == dashboard.month.months.slice(-2).reduce((s, m) => s + m.income, 0));
check("this year has nothing before it to compare with", Object.values(dashboard.year.figures).every(f => f.change === null));
check("the chart: the six months to November, oldest first", dashboard.month.months.map(m => m.month).join() == "2026-06,2026-07,2026-08,2026-09,2026-10,2026-11");
check("owed: the receivable and payable balances", dashboard.month.owed.receivable == byCode("1100").baseBalance && dashboard.month.owed.payable == byCode("2000").baseBalance);
check("recent: the five latest entries, newest first; money out negative; the count leaves out the opening entry", dashboard.month.recent.map(e => e.reference).join() == "JE-0235,JE-0234,JE-0233,JE-0232,JE-0231" && dashboard.month.recent[0].amount == -180000 && dashboard.month.recent[1].amount > 0 && dashboard.month.entryCount == 264 && dashboard.month.openingEntered);
check("a dollar account's cedi balance is at the latest rate (G7)", byCode("1030").balance == 80000 && byCode("1030").baseBalance == 80000 * 12);

// A new organization: nothing yet
api.stub.start({ isNew: true, currency: "NGN" });
const empty = await api.dashboard("month");
check("a new organization's books are empty: zeros, nothing to compare, no recent entries", empty.currency == "NGN" && empty.entryCount == 0 && empty.recent.length == 0 && Object.values(empty.figures).every(f => f.amount == 0 && f.change === null) && empty.months.every(m => m.income == 0 && m.expenses == 0));
api.stub.start();

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
