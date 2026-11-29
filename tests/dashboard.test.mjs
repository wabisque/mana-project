import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

// The books are the API's: answered by the fake, through the stub's logic.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
w.sessionStorage.setItem("mana:session", JSON.stringify({ _user: { email: "ama@mensah.test", name: "Ama Mensah", verified: true, pendingEmail: null, organizationId: 1, organizations: [{ id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "owner" }] }, _bannerHidden: false }));
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const api = await import("./support/stub.ts");
const { money, change } = await import("@/utilities/format");
createApp(App).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const cards = () => [...root.querySelectorAll(".kpis .card")].map(c => [...c.children].map(e => e.textContent.trim()).join(" | "));
const choose = value => { const input = $(`input[name="period"][value="${value}"]`); input.checked = true; input.dispatchEvent(new w.Event("change")); };

check("money: minor units, a space after the symbol, a real minus", money(4231875, "GHS") == "GH₵ 42,318.75" && money(-128540, "GHS") == "−GH₵ 1,285.40" && money(500, "JPY") == "¥ 500", [money(4231875, "GHS"), money(-128540, "GHS"), money(500, "JPY")].join(" / "));
check("change: arrows and the period before", change(12.4, "last month") == "▲ 12.4% vs last month" && change(-3.14, "last year") == "▼ 3.1% vs last year" && change(null, "last month") == "Nothing to compare with last month" && change(0, "last month") == "No change from last month" && change(0.04, "last month") == "No change from last month");

check("the page head: title, periods (this month chosen), New journal entry", $(".page-head h1")?.textContent == "Dashboard" && [...root.querySelectorAll(".seg .opt span")].map(s => s.textContent).join() == "This month,This quarter,This year" && $('input[value="month"]').checked && $(".page-head a.btn.primary")?.getAttribute("href") == "/transactions/new");
check("while the figures load: four placeholder cards and two placeholder panels, marked busy", root.querySelectorAll('[aria-busy="true"] .kpis .card .skeleton').length == 8 && root.querySelectorAll('[aria-busy="true"] .grid-2 .chart-skeleton').length == 2 && root.querySelectorAll('[aria-busy="true"] .table-skeleton').length == 1 && $('[aria-label="Loading the dashboard"]') != null && $(".skeleton")?.getAttribute("style")?.includes("width: 60%"), $(".kpis")?.outerHTML.slice(0, 300));
await settle();
check("then the month's figures, against last month", cards().join(" ; ") == "Cash and bank | GH₵ 127,078.50 | ▲ 10.2% vs last month ; Income | GH₵ 1,255.50 | ▲ 23.5% vs last month ; Expenses | GH₵ 1,800.00 | No change from last month ; Net profit | −GH₵ 544.50 | ▲ 30.5% vs last month", cards().join(" ; "));
const svg = $(".chart svg");
check("the chart is SVG, in its namespace, with a label", svg?.namespaceURI == "http://www.w3.org/2000/svg" && svg.getAttribute("viewBox") == "0 0 600 200" && svg.getAttribute("role") == "img" && svg.querySelector("rect")?.namespaceURI == "http://www.w3.org/2000/svg", svg?.outerHTML.slice(0, 200));
check("…gridlines on a tidy scale, in thousands", [...svg.querySelectorAll("text[text-anchor=end]")].map(t => t.textContent).join() == "0,20K,40K", [...svg.querySelectorAll("text[text-anchor=end]")].map(t => t.textContent).join());
check("…six months along the bottom, oldest first", [...svg.querySelectorAll("text[text-anchor=middle]")].map(t => t.textContent).join() == "Jun,Jul,Aug,Sept,Oct,Nov", [...svg.querySelectorAll("text[text-anchor=middle]")].map(t => t.textContent).join());
const bars = [...svg.querySelectorAll("rect")];
check("…two bars a month, income then expenses, each titled", bars.length == 12 && bars[0].getAttribute("class") == "income" && bars[1].getAttribute("class") == "expense" && bars[8].querySelector("title")?.textContent == "Oct: income GH₵ 33,820.00", bars.map(b => b.getAttribute("class")).slice(0, 2).join() + " " + bars[8]?.querySelector("title")?.textContent);
const height = b => Number(b.getAttribute("height"));
check("…sized to scale: October's income is taller than its expenses, and 33,820 of 40K", height(bars[8]) > height(bars[9]) && Math.abs(height(bars[8]) - 165 * 33820 / 40000) < 0.01, `${height(bars[8])} ${height(bars[9])}`);
check("Owed: the receivable and payable balances", $(".owed")?.textContent.replace(/\s+/g, " ").trim() == "Owed Accounts receivable GH₵ 6,649.80 Accounts payable GH₵ 11,801.00", $(".owed")?.textContent.replace(/\s+/g, " ").trim());
const rows = () => [...root.querySelectorAll(".recent tbody tr")].map(tr => [...tr.children].map(td => td.textContent.trim()).join(" | "));
check("Recent transactions: the five latest, newest first, money out with a minus", rows().length == 5 && rows()[0] == "2 Nov | JE-0235 | Rent, November | Rent | −GH₵ 1,800.00" && rows()[1] == "1 Nov | JE-0234 | Weekend card sales | Sales | GH₵ 1,255.50", rows().slice(0, 2).join(" ; "));
check("…headers are column headers; the date is a <time>", [...root.querySelectorAll(".recent th")].every(th => th.getAttribute("scope") == "col") && $(".recent tbody time")?.getAttribute("datetime") == "2026-11-02");
check("…View all goes to Transactions; each description opens its entry", $(".recent .card-head a")?.getAttribute("href") == "/transactions" && [...root.querySelectorAll(".recent tbody td a")].map(a => a.getAttribute("href")).join() == "/transactions/265,/transactions/264,/transactions/263,/transactions/262,/transactions/261");
check("…no longer busy or placeholders", !$(".skeleton") && $(".stale") == null && $('[aria-busy="false"] .kpis') != null);
choose("quarter");
check("choosing a period keeps the last figures, dimmed and busy, while the new ones load", $(".stale")?.getAttribute("aria-busy") == "true" && cards()[1]?.includes("1,255.50"));
await settle();
check("then the quarter's, against last quarter", cards()[1] == "Income | GH₵ 35,075.50 | ▲ 23.5% vs last quarter" && !$(".stale"), cards()[1]);
check("the chart is still SVG, with the same months, after the period changed", $(".chart svg rect")?.namespaceURI == "http://www.w3.org/2000/svg" && $(".chart svg").querySelectorAll("rect").length == 12);
api.stub.failDashboard = true;
choose("year"); await settle();
check("if they can't be loaded: a message in place, with Try again", $('.alert[role="alert"]')?.textContent.replace(/\s+/g, " ").trim() == "We couldn't load your figures. Try again." && !$(".kpis"), JSON.stringify($(".alert")?.textContent) + " kpis:" + !!$(".kpis"));
api.stub.failDashboard = false;
$(".alert .link-button").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
await settle();
check("Try again loads them (the year's)", cards()[3] == "Net profit | GH₵ 61,473.50 | Nothing to compare with last year" && !$(".alert"), cards()[3]);
[...root.querySelectorAll(".recent tbody td a")][1].dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); await wait(60);
await settle();
check("a row's description opens the entry's page, under Transactions", w.location.pathname == "/transactions/264" && $(".content h1")?.textContent.trim() == "Weekend card sales" && $("nav.nav a.router-link-active")?.textContent.trim() == "Transactions", $(".content h1")?.textContent);
await router.push({ name: "dashboard" }); await settle();
const kpis = $(".kpis");
$(".page-head a.btn").dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); await wait(60);
check("New journal entry goes to the journal form, under Transactions", w.location.pathname == "/transactions/new" && $(".content h1")?.textContent == "New journal entry" && $("nav.nav a.router-link-active")?.textContent.trim() == "Transactions");
await router.push({ name: "dashboard" }); await wait(60);
check("back on the dashboard (kept alive): the same page, the period still chosen, its figures at once", $(".kpis") === kpis && $('input[value="year"]').checked && cards()[3] == "Net profit | GH₵ 61,473.50 | Nothing to compare with last year", cards()[3]);
check("…refreshing them in the background, dimmed", $(".stale")?.getAttribute("aria-busy") == "true");
await settle();
check("…until they arrive", !$(".stale") && $(".kpis") === kpis);
// ---------- The chart's geometry (D6), negative values too ----------
const { barChart } = await import("@/shared/chart");
const near = (a, b) => Math.abs(a - b) < 1e-9;
const barsOf = chart => chart.groups.flatMap(group => group.bars);
const zeroY = chart => chart.ticks.find(tick => tick.zero)?.y;
let geometry = barChart(["Sep", "Oct"], [{ name: "Income", tone: "income", values: [100000, 30000] }, { name: "Expenses", tone: "expense", values: [0, 50000] }]);
check("the chart: a scale from 0 up to a tidy number, the zero line at the bottom, bars standing on it", geometry.ticks.map(tick => tick.label).join() == "0,50000,100000" && zeroY(geometry) == geometry.plot.bottom && barsOf(geometry).every(bar => bar.height >= 0 && near(bar.y + bar.height, geometry.plot.bottom)) && near(barsOf(geometry)[0].y, geometry.plot.top), geometry.ticks.map(tick => tick.label).join());
geometry = barChart(["Oct", "Nov"], [{ name: "Income", tone: "income", values: [500000, -110830] }, { name: "Expenses", tone: "expense", values: [200000, 0] }]);
const [october, , november] = barsOf(geometry);
check("a negative value: the scale goes below 0 to a tidy number, its bar hanging from the zero line", geometry.ticks.map(tick => tick.label).join() == "-250000,0,250000,500000" && zeroY(geometry) > geometry.plot.top && zeroY(geometry) < geometry.plot.bottom && near(november.y, zeroY(geometry)) && november.height > 0 && near(november.y + november.height, geometry.plot.bottom - (geometry.plot.bottom - geometry.plot.top) * (250000 - 110830) / 750000) && near(october.y + october.height, zeroY(geometry)) && barsOf(geometry).every(bar => bar.height >= 0), geometry.ticks.map(tick => tick.label).join());
geometry = barChart(["Nov"], [{ name: "Income", tone: "income", values: [-40000] }]);
check("…only negative values: 0 is the top", geometry.ticks.at(-1).label == "0" && near(zeroY(geometry), geometry.plot.top) && near(barsOf(geometry)[0].y + barsOf(geometry)[0].height, geometry.plot.bottom), geometry.ticks.map(tick => tick.label).join());
geometry = barChart(["Nov"], [{ name: "Income", tone: "income", values: [0] }]);
check("…nothing at all: still a scale, and no bar", geometry.ticks.map(tick => tick.label).join() == "0,1" && barsOf(geometry)[0].height == 0);

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
