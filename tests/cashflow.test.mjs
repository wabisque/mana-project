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
const api = await import("./support/stub.ts");
const { cashFlowBySubType, choosesCashFlow } = await import("@/shared/accounts");
const refusal = promise => promise.then(() => null, error => error.field ? `${error.field}: ${error.message}` : error.message);
const flow = (period, compare = "none") => api.cashFlow({ period, from: null, to: null, compare });

// ---------- Classes (P11) ----------
check("classes by sub-type: fixed assets investing, loans and equity financing, the rest operating", cashFlowBySubType("asset", "Fixed assets") == "investing" && cashFlowBySubType("liability", "Loans") == "financing" && cashFlowBySubType("equity", "Owner's equity") == "financing" && cashFlowBySubType("liability", "Payables") == "operating" && cashFlowBySubType("expense", "Operating expenses") == "operating");
check("…chosen only on a balance-sheet account that isn't cash or bank", choosesCashFlow("asset", "Fixed assets") && !choosesCashFlow("asset", "Cash and bank") && !choosesCashFlow("income", "Operating income"));

// ---------- The cash flow statement (P11) ----------
await api.signIn("ama@mensah.test", "password");
let accounts = (await api.accounts()).accounts;
const byCode = code => accounts.find(a => a.code == code);
let cf = await flow("last-month", "previous");
const rowOf = (part, name) => cf[part].rows.find(r => r.name == name);
const adds = column => cf.start[column] + cf.netChange[column] + cf.exchange[column] == cf.end[column];
check("October: start, the net change and exchange add up to the end, in both columns", adds(0) && adds(1) && cf.end[0] == (await flow("last-month")).end[0]);
check("…each class's net is its accounts' sum; the net change, the classes'", ["operating", "investing", "financing"].every(part => cf[part].totals[0] == cf[part].rows.reduce((s, r) => s + r.amounts[0], 0)) && cf.netChange[0] == cf.operating.totals[0] + cf.investing.totals[0] + cf.financing.totals[0]);
check("…sales brought cash in, rent paid it out, the loan repayment is financing", rowOf("operating", "Sales").amounts[0] > 0 && rowOf("operating", "Rent").amounts[0] == -180000 && rowOf("financing", "Bank loan").amounts[0] == -50000);
check("…moving cash between cash accounts isn't a flow", !cf.operating.rows.some(r => byCode(r.code)?.subType == "Cash and bank"));
check("…the dollar account's revaluation is the effect of exchange rates", cf.exchange[0] == 12000 && cf.exchange[1] == 0);
cf = await flow("year-to-date");
check("year to date: the opening balances are cash at the start, not a flow; the van's sale is investing", cf.start[0] == 2270000 && !rowOf("investing", "Equipment") && rowOf("investing", "Delivery van (sold)").amounts[0] == 3000000 && adds(0));
check("last year: nothing recorded", !(await flow("last-year")).recorded);
const loan = byCode("2500");
check("an account's class is checked", await refusal(api.updateAccount(byCode("1010").id, { ...byCode("1010"), cashFlow: "investing" })) == "cashFlow: Only a balance-sheet account that isn't cash or bank has a cash-flow class.");
let saved = await api.updateAccount(loan.id, { ...loan, cashFlow: "operating" });
cf = await flow("last-month");
check("overriding the loan's class to operating moves its repayment", saved.cashFlow == "operating" && !!rowOf("operating", "Bank loan") && !rowOf("financing", "Bank loan"));
saved = await api.updateAccount(loan.id, { ...loan, cashFlow: "financing" });
check("…choosing its sub-type's class is no override", saved.cashFlow === null);

// ---------- The VAT summary (P12) ----------
let vat = await api.vatSummary({ period: "last-quarter", from: null, to: null, compare: "previous" });
const vatRow = name => vat.rows.find(r => r.name == name);
check("the VAT summary: each Tax account's collected, paid (the VAT in the quarter's bills too) and net", vat.rows.map(r => r.code).join() == "2100,2110" && vatRow("VAT payable").collected[0] == 365040 && vatRow("VAT payable").paid[0] == 927289 && vatRow("VAT payable").net[0] == -562249, JSON.stringify(vatRow("VAT payable")));
check("…and their totals, with the quarter before", vat.totals.net[0] == vat.rows.reduce((s, r) => s + r.net[0], 0) && vat.totals.collected.length == 2 && vat.columns[1].from == "2026-04-01");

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

await sessionStore.signIn("ama@mensah.test", "password");
await go("/reports/cash-flow");
const october = await flow("last-month");
const { reportAmount } = await import("@/utilities/format");
check("cash flow: under Reports, last month, Summary but no zero balances", text($("nav.nav a[aria-current='page']")) == "Cash flow" && text($(".report-sub")).includes("Oct 2026") && root.querySelectorAll(".switches input").length == 1 && text($(".switches")) == "Summary");
check("…from the start to the end, by class", text(lines()[0]) == `Cash and bank at the start ${reportAmount(october.start[0], "GHS")}` && !!line("Operating activities") && !!line("Net cash from investing activities") && text(lines().at(-1)) == `Cash and bank at the end ${reportAmount(october.end[0], "GHS")}` && text(line("Effect of exchange rates on cash (worked out)")) == "Effect of exchange rates on cash (worked out) 120.00", `${text(lines()[0])} | ${text(lines().at(-1))}`);
check("…its first column headed for what it is; an account's amount opens its entries", text($("table.statement thead th")) == "Cash paid to or received from" && line("Rent")?.querySelector("a")?.getAttribute("href")?.endsWith("?from=2026-10-01&to=2026-10-31"));
change($(".switches input"), true); await settle();
check("Summary: each class's net alone", !line("Rent") && !!line("Net cash from operating activities") && w.location.search == "?summary=1");

await go("/reports/vat?period=last-quarter");
check("the VAT summary, last quarter", text($(".report-sub")).includes("1 Jul – 30 Sept 2026"), text($(".report-sub")));
check("…each Tax account, then what's to pay", [...root.querySelectorAll("table.vat tbody tr")].map(text).join(" | ") == "2100 VAT payable 3,650.40 9,272.89 (5,622.49) | 2110 PAYE and SSNIT payable 1,800.00 1,800.00 0.00 | To reclaim 5,450.40 11,072.89 5,622.49", [...root.querySelectorAll("table.vat tbody tr")].map(text).join(" | "));
check("…no Summary or zero balances; an amount opens the account's entries", !$(".switches") && $("table.vat tbody a")?.getAttribute("href")?.endsWith("?from=2026-07-01&to=2026-09-30"));

// The account form's cash-flow class
await go(`/accounts/${byCode("1510").id}/edit`);
check("the account form: a fixed asset's cash-flow class, investing as its sub-type", $("#account-cash-flow")?.value == "" && [...$("#account-cash-flow").options].map(o => o.textContent.trim()).join() == "Investing (as its sub-type),Operating,Financing");
change($("#account-cash-flow"), "financing");
click($('.account-form button[type="submit"]')); await settle();
check("…saved", (await api.accounts()).accounts.find(a => a.code == "1510").cashFlow == "financing");
await go(`/accounts/${byCode("1010").id}/edit`);
check("…a bank account has none", !$("#account-cash-flow"));
await go(`/accounts/${byCode("6000").id}/edit`);
check("…nor an expense", !$("#account-cash-flow"));

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
