import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { until } from "./support/until.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/transactions" });

// The books are the API's: answered by the fake, through the stub's logic.
useFakeApi();

// A stand-in for the browser's modal dialog (as in dialog.mjs).
const P = w.HTMLDialogElement.prototype;
P.showModal = function() { if(!this.isConnected) throw new Error("InvalidStateError: not connected"); this.setAttribute("open", ""); };
P.close = function() { if(!this.open) return; this.removeAttribute("open"); setTimeout(() => this.dispatchEvent(new w.Event("close"))); };
Object.defineProperty(P, "open", { get() { return this.hasAttribute("open"); }, configurable: true });
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
w.sessionStorage.setItem("mana:session", JSON.stringify({ _user: { email: "ama@mensah.test", name: "Ama Mensah", verified: true, pendingEmail: null, organizationId: 1, organizations: [{ id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "owner" }] }, _bannerHidden: false }));
const api = await import("./support/stub.ts");
const find = async search => (await api.entries({ from: null, to: null, accountId: null, search, page: 1 })).rows[0];
const sale = await find("Invoice to Accra"), harbor = await find("Harbor Studio"), wages = await find("Staff wages, October");
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
createApp(App).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = el => el?.textContent.replace(/\s+/g, " ").trim();
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const go = async path => { await router.push(path); await settle(); };
const lines = () => [...root.querySelectorAll("table.lines tbody tr")].map(tr => [...tr.children].map(text).join(" | "));
const detail = await api.entry(sale.id);

// An entry's page (T7)
await router.push(`/transactions/${sale.id}`); await until(() => $('[aria-label="Loading the entry"][aria-busy="true"]'));
check("while it loads: a placeholder, marked busy; the sidebar marks Transactions", $('[aria-label="Loading the entry"][aria-busy="true"]') != null && text($("nav.nav a.router-link-active")) == "Transactions");
await settle();
check("its description, reference and date", text($(".content h1")) == sale.description && text($(".content .meta")) == `${sale.reference} · ${new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(sale.date + "T00:00:00Z"))}`, text($(".content .meta")));
check("its lines: account, memo, debit, credit", lines().length == 3 && lines()[0] == "1100 · Accounts receivable Accra Wholesale · due 10 Oct 2026 | INV-0009 | GH₵ 8,250.60 | " && lines()[1] == "4000 · Sales | Wholesale order, September |  | GH₵ 6,875.50" && lines()[2] == "2100 · VAT payable | VAT 20% |  | GH₵ 1,375.10", lines().join(" ; "));
check("…each account linking to its page", [...root.querySelectorAll("table.lines tbody td:first-child > a")].map(a => a.getAttribute("href")).join() == detail.lines.map(l => `/accounts/${l.account.id}`).join() && root.querySelector("table.lines .line-party a")?.getAttribute("href") == `/contacts/${detail.lines[0].contact.id}`);
check("…and the totals, which balance", text($("tr.totals")) == `Totals ${text(root.querySelectorAll("tr.totals td")[0])} ${text(root.querySelectorAll("tr.totals td")[1])}` && text(root.querySelectorAll("tr.totals td")[0]) == text(root.querySelectorAll("tr.totals td")[1]));
check("who recorded it, and when", /^Recorded by Ama Mensah on \d{1,2} \w+ 2026 at \d\d:\d\d$/.test(text($(".history"))), text($(".history")));
check("an invoice's entry (I5) has no Edit or Delete: it says it changes through the invoice; the way back to the list", !$(".page-head .btn") && (text($(".notice")) ?? "").startsWith("Made by invoice INV-0009.") && $(".content a.back")?.getAttribute("href") == "/transactions");
await go(`/transactions/${wages.id}`);
check("another entry: Edit goes to its Edit page", [...root.querySelectorAll(".page-head a")].find(a => text(a) == "Edit")?.getAttribute("href") == `/transactions/${wages.id}/edit` && !$(".notice"));
const stock = await find("Bill from Tema");
await go(`/transactions/${stock.id}`);
check("a bill's entry (I5): its reference the supplier's number, no Edit or Delete, and it says the bill made it", stock.reference == "TS-4320" && text($(".content h1")) == "Bill from Tema Supplies" && !$(".page-head .btn") && text($(".notice")) == "Made by bill TS-4320, entered from the supplier's. It changes only through the bill." && $(".notice a")?.getAttribute("href") == "/purchases/bills/32" && lines()[0].startsWith("2000 · Accounts payable Tema Supplies · due 18 Nov 2026 | TS-4320 |  | GH₵ 5,600.00"), `${stock.reference} ${text($(".notice"))} ${lines()[0]}`);
await go(`/transactions/${stock.id}/edit`);
check("…and its edit page says so, with the way to the bill", text($(".content .card.empty")) == "Bill TS-4320 made this entry, so it changes only through the bill. Go to TS-4320" && $(".content .card.empty a")?.getAttribute("href")?.startsWith("/purchases/bills/"));
await go(`/transactions/${harbor.id}`);
check("a line in dollars: its amount, the cedis under it, and the rate", text($(".card-head .muted")) == "1 USD = GH₵ 12.00" && /^\$ 500\.00|^US\$ 500\.00/.test(lines()[0].split(" | ")[2]) && lines()[0].split(" | ")[2].endsWith("GH₵ 6,000.00") && root.querySelector("table.lines tbody .base")?.textContent == "GH₵ 6,000.00", lines()[0]);
await go("/transactions/1");
check("the opening entry is tagged", text($(".content h1")) == "Opening balances Opening entry");
await go("/transactions/9999");
check("an id that isn't an entry says so, with the way back", text($(".content .card.empty")) == "There's no entry here. See your entries" && !$(".content .page-head"));

// Delete (T5)
await go(`/transactions/${wages.id}`);
const before = (await api.accounts()).accounts.find(a => a.code == "6010").balance;
const dialog = () => $('dialog[role="alertdialog"]');
check("the confirmation stays closed until it's asked for", dialog() && !dialog().open);
click([...root.querySelectorAll(".page-head button")].find(b => text(b) == "Delete")); await wait(5);
check("Delete asks first, saying what it does", dialog().open && text($("#delete-entry-title")) == `Delete ${wages.reference}?` && text($("#delete-entry-text")).startsWith("Staff wages, October, 27 Oct 2026. Its amounts come off every account it touches. This can't be undone."), text($("#delete-entry-text")));
click([...dialog().querySelectorAll(".btn")].find(b => text(b) == "Cancel")); await wait(5);
check("…Cancel leaves it", !dialog().open && w.location.pathname == `/transactions/${wages.id}`);
click([...root.querySelectorAll(".page-head button")].find(b => text(b) == "Delete")); await wait(5);
click(dialog().querySelector(".btn.danger")); await wait(5);
check("…confirming says so while it deletes", text(dialog().querySelector(".btn.danger")) == "Deleting…" && dialog().querySelector(".btn.danger").disabled);
await settle();
check("…then it's gone: back to the list, without it", w.location.pathname == "/transactions" && (await api.entry(wages.id)) === null);
const after = (await api.accounts()).accounts.find(a => a.code == "6010").balance;
check("…and its amounts are off the accounts it touched", before - after == 456000, `${before} ${after}`);
await settle();
check("…and off the list", ![...root.querySelectorAll("table.entries tbody tr")].some(tr => text(tr).includes(wages.reference)));

// Failure
api.stub.failEntries = true;
await go(`/transactions/${sale.id}`);
check("if it can't be loaded: a message with Try again", text($('.content .alert[role="alert"]')) == "We couldn't load this entry. Try again.");
api.stub.failEntries = false;
click($(".content .alert .link-button")); await settle();
check("…which loads it", text($(".content h1")) == sale.description);

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
