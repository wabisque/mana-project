import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { until } from "./support/until.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/transactions" });

// The books are the API's: answered by the fake, through the stub's logic.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
w.sessionStorage.setItem("mana:session", JSON.stringify({ _user: { email: "ama@mensah.test", name: "Ama Mensah", verified: true, pendingEmail: null, organizationId: 1, organizations: [{ id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "owner" }] }, _bannerHidden: false }));
const api = await import("./support/stub.ts");
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
createApp(App).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady(); await until(() => document.querySelector('[aria-busy="true"] .table-skeleton'));
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = el => el?.textContent.replace(/\s+/g, " ").trim();
const rows = () => [...root.querySelectorAll("table.entries tbody tr")].map(tr => [...tr.children].map(text).join(" | "));
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
const type = (el, value) => { el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); };
const query = () => w.location.search;

// The list (T6)
check("while the entries load: a placeholder, marked busy; the sidebar marks Transactions", $('[aria-busy="true"] .table-skeleton') != null && text($("nav.nav a.router-link-active")) == "Transactions", `${!!$('[aria-busy="true"] .table-skeleton')} ${text($("nav.nav a.router-link-active"))}`);
await settle();
const all = await api.entries({ from: null, to: null, accountId: null, search: "", page: 1 });
check("then the newest 25, newest first", rows().length == 25 && rows()[0] == "2 Nov 2026 | JE-0235 | Rent, November Rent · GCB current account | GH₵ 1,800.00" && rows()[1].startsWith("1 Nov 2026 | JE-0234 | Weekend card sales"), rows()[0]);
check("…each with the accounts it touches and its total", rows().some(r => r.includes("INV-0010 | Invoice to Kumasi Traders") && r.includes("Accounts receivable · Sales · VAT payable")));
check("…where they sit in all of them, and no page before the first", text($(".pager .muted")) == `1–25 of ${all.total}` && $(".pager .btn").disabled && !$(".pager .btn:last-child").disabled);
check("a description opens its entry", $("table.entries tbody a")?.getAttribute("href") == "/transactions/265");
check("New journal entry goes to its page", [...root.querySelectorAll(".page-head a")].find(a => text(a) == "New journal entry")?.getAttribute("href") == "/transactions/new");
const second = await api.entries({ from: null, to: null, accountId: null, search: "", page: 2 });
click($(".pager .btn:last-child")); await settle();
check("Next: the second page, in the URL (a new history step)", query() == "?page=2" && text($(".pager .muted")) == `26–50 of ${all.total}` && rows()[0].includes(second.rows[0].reference), `${query()} ${rows()[0]}`);
w.history.back(); await settle();
check("back: the first page again", query() == "" && rows()[0].includes("JE-0235"));

// Filters, in the URL
const from = $("#filter-from"), to = $("#filter-to"), search = $("#filter-search");
type(from, "2026-10-01"); type(to, "2026-10-31"); await settle();
const october = (await api.entries({ from: "2026-10-01", to: "2026-10-31", accountId: null, search: "", page: 1 })).total;
check("a date range: the URL says so, and only those entries show", query() == "?from=2026-10-01&to=2026-10-31" && text($(".pager .muted")) == `1–25 of ${october}` && rows().every(r => r.includes("Oct 2026")), query());
check("…with a way to clear the filters", text($(".clear-filters")) == "Clear filters");
type(search, "ren"); type(search, "rent"); await wait(100);
check("the search waits until typing pauses", !query().includes("search"));
await until(() => query().includes("search=rent")); await settle();
check("…then filters by description or reference", query() == "?from=2026-10-01&to=2026-10-31&search=rent" && rows().length == 1 && rows()[0].includes("Rent, October"), query());
type(search, "generator"); await until(() => query().includes("generator")); await settle();
check("nothing matching says so, with Clear filters", text($(".content .card.empty")) == "No entries match these filters. Clear filters" && !$("table.entries"));
click($(".content .card.empty .link-button")); await settle();
check("Clear filters: the whole list, and empty fields (the same fields: the form stays)", from.isConnected && query() == "" && from.value == "" && to.value == "" && $("#filter-search").value == "" && rows().length == 25, `${query()}|${from.value}|${to.value}|${$("#filter-search").value}|${rows().length}`);
await router.push({ name: "transactions.index", query: { from: "2026-03-01", search: "van" } }); await settle();
check("the URL changing another way: the fields follow it", $("#filter-from").value == "2026-03-01" && $("#filter-search").value == "van" && rows().length == 1 && rows()[0].includes("Sale of the delivery van"));
await router.replace({ name: "transactions.index" }); await settle();

// The account picker (C16)
const field = $("#filter-account");
const listbox = () => document.getElementById("filter-account-list");
const options = () => [...(listbox()?.querySelectorAll('[role="option"]') ?? [])];
check("the picker is a combobox, closed, with a placeholder", field.getAttribute("role") == "combobox" && field.getAttribute("aria-expanded") == "false" && field.getAttribute("aria-controls") == "filter-account-list" && field.placeholder == "Any account" && !listbox());
key(field, "ArrowDown"); await wait(5);
check("ArrowDown opens it: a listbox in <body>, not in the page, grouped by type", field.getAttribute("aria-expanded") == "true" && listbox()?.parentElement == document.body && listbox().getAttribute("role") == "listbox" && [...listbox().querySelectorAll(".group")].map(text).join() == "Assets,Liabilities,Equity,Income,Expenses");
check("…archived accounts left out", !options().some(o => text(o).includes("Delivery van")) && options().length == 28);
check("…placed over the field (fixed, under it)", listbox().style.top == "4px" && listbox().style.left == "4px", listbox().getAttribute("style"));
check("…the first option active", field.getAttribute("aria-activedescendant") == options()[0].id && options()[0].getAttribute("aria-selected") == "true");
type(field, "sal");
check("typing filters names and codes, and marks what matched", options().map(text).join(" ; ") == "4000Sales ; 6010Salaries and wages" && options()[0].querySelector("mark")?.textContent == "Sal");
type(field, "60");
check("…a code matches from its start", options().length == 8 && options().every(o => text(o).startsWith("60")));
type(field, "sal"); key(field, "ArrowDown");
check("ArrowDown moves the active option", field.getAttribute("aria-activedescendant") == options()[1].id);
key(field, "ArrowDown");
check("…wrapping round", field.getAttribute("aria-activedescendant") == options()[0].id);
key(field, "ArrowUp"); key(field, "Enter"); await settle();
const salaries = (await api.accounts()).accounts.find(a => a.code == "6010");
check("Enter picks it: the field shows it, the list closes, the URL filters by it", field.value == "6010 · Salaries and wages" && !listbox() && field.getAttribute("aria-expanded") == "false" && query() == `?account=${salaries.id}` && rows().every(r => r.includes("Salaries and wages")) && rows().length == 10, query());
type(field, "zzz");
check("nothing matching: the list says so", text(listbox()?.querySelector(".none")) == "No accounts match “zzz”." && !options().length);
field.dispatchEvent(new w.FocusEvent("blur")); await wait(5);
check("leaving without picking puts the chosen account back", field.value == "6010 · Salaries and wages" && !listbox() && query() == `?account=${salaries.id}`);
type(field, "rent"); key(field, "Escape");
check("Escape closes it and puts it back too", field.value == "6010 · Salaries and wages" && !listbox());
type(field, "mob");
click(options()[1]); await settle();
const fees = (await api.accounts()).accounts.find(a => a.code == "6050");
check("clicking an option picks it", field.value == "6050 · Bank and mobile money fees" && query() == `?account=${fees.id}`);
click($(".picker-clear")); await settle();
check("× clears it: any account again", field.value == "" && query() == "" && rows().length == 25);

// Failure, and a new organization
api.stub.failEntries = true;
type($("#filter-search"), "card"); await until(() => w.location.search.includes("card")); await settle();
check("if they can't be loaded: a message with Try again", text($('.content .alert[role="alert"]')) == "We couldn't load your entries. Try again.");
api.stub.failEntries = false;
click($(".content .alert .link-button")); await settle();
check("…which loads them", rows().length == 25 && rows().every(r => r.toLowerCase().includes("card")));
click($("table.entries tbody a")); await settle();
await settle();
check("a description opens the entry's page, under Transactions", /^\/transactions\/\d+$/.test(w.location.pathname) && text($(".content h1")).toLowerCase().includes("card") && text($("nav.nav a.router-link-active")) == "Transactions", text($(".content h1")));
api.stub.start({ isNew: true, currency: "GHS" });
await router.push({ name: "transactions.index" }); await settle();
check("nothing recorded yet: the first entry and opening balances offered, no filters", text($(".none-yet p")) == "Nothing recorded yet." && [...root.querySelectorAll(".none-yet a")].map(a => a.getAttribute("href")).join() == "/transactions/new,/transactions/opening" && !$(".filters"));
api.stub.start();

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
