import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

// The books are the API's: answered by the fake, through the stub's logic.
useFakeApi();

const P = w.HTMLDialogElement.prototype;
P.showModal = function() { this.setAttribute("open", ""); }; P.close = function() { this.removeAttribute("open"); };
Object.defineProperty(P, "open", { get() { return this.hasAttribute("open"); }, configurable: true });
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
await router.isReady();
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = el => el?.textContent.replace(/\s+/g, " ").trim();
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const type = (el, value) => { el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); };
const go = async path => { await router.push(path); await settle(); };
const field = name => [...root.querySelectorAll("table.opening tbody tr")].find(tr => text(tr.children[1]) == name)?.querySelector("input");
const equity = () => text(root.querySelector("table.opening tfoot td.num"));
const save = () => $('.opening-form button[type="submit"]');

// An established organization: its opening entry, as balances (T9)
await go("/transactions/opening");
const accounts = (await api.accounts()).accounts;
check("the day the books start and each balance-sheet account's balance then", $("#opening-date")?.value == "2026-01-01" && field("GCB current account")?.value == "18,500.00" && field("Bank loan")?.value == "28,000.00" && field("Retained earnings")?.value == "74,000.00" && field("Inventory")?.value == "30,000.00");
check("…grouped as assets, liabilities and equity, without Opening balance equity itself or income and expenses", [...root.querySelectorAll(".group-row")].map(text).join() == "Assets,Liabilities,Equity" && !field("Opening balance equity") && !field("Sales"));
check("…the difference on Opening balance equity: none, as the sample balances", equity() == "GH₵ 0.00");
check("…and why the books can't start later", text($("#opening-date-hint")) == "Your first entry is dated 1 Jan 2026; the books can't start after it.");
type(field("Cash on hand"), "1,500");
check("a balance changing: the difference follows", equity() == "GH₵ 300.00");
type(field("Cash on hand"), "abc"); click(save()); await wait(5);
check("a balance that can't be read: said, nothing sent", text($(".opening-form p.error")) == "Enter each balance like 1,250.50." && field("Cash on hand").getAttribute("aria-invalid") == "true");
type(field("Cash on hand"), "1,500"); type($("#opening-date"), "2026-02-01"); click(save()); await settle();
check("the books can't start after the first entry: the API's answer, on the date", text($("#opening-date-error")) == "Your first entry is dated 2026-01-01, so the books can't start after that.", text($("#opening-date-error")));
type($("#opening-date"), "2026-01-01"); click(save()); await wait(5);
check("while it saves, the button says so", text(save()) == "Saving…" && save().disabled);
await settle();
check("saved: the opening entry opens, with the difference on Opening balance equity", w.location.pathname == "/transactions/1" && text($(".content h1")) == "Opening balances Opening entry" && [...root.querySelectorAll("table.lines tbody tr")].some(tr => text(tr).startsWith("3900 · Opening balance equity The difference") && text(tr).endsWith("GH₵ 300.00")));
const after = (await api.accounts()).accounts;
check("…and the balances move", after.find(a => a.code == "1000").balance - accounts.find(a => a.code == "1000").balance == 30000 && after.find(a => a.code == "3900").balance == 30000);
check("its Edit comes back here", [...root.querySelectorAll(".page-head a")].find(a => text(a) == "Edit")?.getAttribute("href") == "/transactions/opening");

// A new organization: none yet, and the checklist
api.stub.start({ isNew: true, currency: "GHS" });
await go("/");
const step = () => [...root.querySelectorAll(".setup li")].find(li => text(li).includes("Enter your opening balances"));
check("the dashboard checklist has a step for them, linking here", step() && !step().classList.contains("done") && step().querySelector("a")?.getAttribute("href") == "/transactions/opening");
click(step().querySelector("a")); await settle();
check("a new organization's: every balance empty, the books starting on 1 January", w.location.pathname == "/transactions/opening" && $("#opening-date").value == "2026-01-01" && [...root.querySelectorAll("table.opening input")].every(i => i.value == "") && !$("#opening-date-hint") && equity() == "GH₵ 0.00");
type(field("GCB current account"), "10,000"); type(field("Bank loan"), "4,000"); type(field("Owner's equity"), "5,000");
field("GCB current account").dispatchEvent(new w.FocusEvent("blur"));
check("a balance is tidied when the field is left", field("GCB current account").value == "10,000.00");
check("assets less liabilities and equity go to Opening balance equity", equity() == "GH₵ 1,000.00");
click(save()); await settle();
const entry = (await api.entries({ from: null, to: null, accountId: null, search: "", page: 1 }));
check("saved as the only entry", entry.total == 1 && /^\/transactions\/\d+$/.test(w.location.pathname));
await go("/");
check("the checklist ticks the step off, and stays (no transactions yet)", step()?.classList.contains("done") && $(".setup") && !$(".kpis"));
await go("/transactions/opening");
check("coming back: the balances as saved", field("GCB current account").value == "10,000.00" && field("Bank loan").value == "4,000.00" && equity() == "GH₵ 1,000.00");
type(field("GCB current account"), ""); type(field("Bank loan"), ""); type(field("Owner's equity"), ""); click(save()); await settle();
check("emptying them all removes the opening entry", w.location.pathname == "/transactions" && (await api.entries({ from: null, to: null, accountId: null, search: "", page: 1 })).total == 0);
api.stub.start();

// Failure
api.stub.failEntries = true;
await go("/transactions/opening");
check("if they can't be loaded: a message with Try again", text($('.content .alert[role="alert"]')) == "We couldn't load your opening balances. Try again.");
api.stub.failEntries = false;
click($(".content .alert .link-button")); await settle();
check("…which loads them", $("#opening-date") != null);

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
