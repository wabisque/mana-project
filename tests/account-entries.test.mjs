import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { until } from "./support/until.mjs";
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
const { parseAmount } = await import("@/utilities/format");
const accounts = (await api.accounts()).accounts;
const byCode = code => accounts.find(a => a.code == code);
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
const rows = () => [...root.querySelectorAll(".account-entries tbody tr")].map(tr => [...tr.children].map(text));
const amount = cell => cell ? parseAmount(cell.replace(/^[^\d]*/, ""), "GHS") ?? 0 : 0;
const go = async path => { await router.push(path); await settle(); };
const gcb = byCode("1010");

// An account's entries (T8)
await router.push(`/accounts/${gcb.id}`); await until(() => $('.account-entries [aria-label="Loading the entries"]'));
check("while they load (once the account is in): a placeholder", $('.account-entries [aria-label="Loading the entries"]') != null);
await settle();
const all = await api.accountEntries(gcb.id, { from: null, to: null, page: 1 });
check("newest first, 25 to a page: date, reference, description, debit, credit, balance", rows().length == 25 && rows()[0].join(" | ") == `2 Nov 2026 | JE-0235 | Rent, November |  | GH₵ 1,800.00 | GH₵ ${(gcb.balance / 100).toLocaleString("en-GH", { minimumFractionDigits: 2 })}`, rows()[0].join(" | "));
check("…the newest balance is the account's balance", amount(rows()[0][5]) == gcb.balance);
check("…each balance follows from the one after it", rows().slice(0, -1).every((row, i) => amount(row[5]) == amount(rows()[i + 1][5]) + amount(row[3]) - amount(row[4])));
check("…where they sit in all of them", text($(".account-entries .pager .muted")) == `1–25 of ${all.total}`);
check("a description opens its entry", $(".account-entries tbody a")?.getAttribute("href") == "/transactions/265");
click($(".account-entries .pager .btn:last-child")); await settle();
check("Next: the second page, in the URL", w.location.search == "?page=2" && text($(".account-entries .pager .muted")).startsWith("26–") && amount(rows()[0][5]) == amount(all.rows[24].balance ? String(all.rows[24].balance / 100) : "0") - amount(all.rows[24].debit ? String(all.rows[24].debit / 100) : "0") + amount(all.rows[24].credit ? String(all.rows[24].credit / 100) : "0"));
w.history.back(); await settle();
check("back: the first page", w.location.search == "" && rows()[0][1] == "JE-0235");
type($("#account-entries-from"), "2026-10-01"); type($("#account-entries-to"), "2026-10-31"); await settle();
check("a date range: in the URL, back on the first page, only those dates", w.location.pathname == `/accounts/${gcb.id}` && w.location.search == "?from=2026-10-01&to=2026-10-31" && rows().every(r => r[0].endsWith("Oct 2026")) && rows().length > 0);
check("…the balances still run from the start", amount(rows()[0][5]) == (await api.accountEntries(gcb.id, { from: null, to: "2026-10-31", page: 1 })).rows[0].balance);
type($("#account-entries-from"), "2026-12-01"); type($("#account-entries-to"), ""); await settle();
check("no entries in the dates: it says so, with Clear dates", text($(".account-entries p.empty")) == "No entries in these dates. Clear dates");
click($(".account-entries p.empty .link-button")); await settle();
check("Clear dates: all of them again", w.location.search == "" && rows().length == 25 && $("#account-entries-from").value == "");

// Other kinds of account
await go(`/accounts/${byCode("2000").id}`);
const payable = rows();
check("a liability's balance is positive on its credit side", amount(payable[0][5]) == byCode("2000").balance && payable.slice(0, -1).every((row, i) => amount(row[5]) == amount(payable[i + 1][5]) - amount(row[3]) + amount(row[4])));
await go(`/accounts/${byCode("1030").id}`);
check("a dollar account's entries are in dollars", rows().length == 2 && rows().every(r => /^\$|^US\$/.test(r[3]) && /^\$|^US\$/.test(r[5])) && rows()[0][5].endsWith("800.00"), rows().map(r => r.join("|")).join(" ; "));
await go(`/accounts/${byCode("3900").id}`);
check("nothing recorded on an account: it says so, and no dates", text($(".account-entries p.empty")) == "Nothing has been recorded on this account yet." && !$("#account-entries-from"));

// A new entry shows on its accounts
await api.createEntry({ date: "2026-11-02", reference: "JE-0266", description: "Office chairs", lines: [{ accountId: byCode("1510").id, memo: "", debit: 120000, credit: 0 }, { accountId: gcb.id, memo: "", debit: 0, credit: 120000 }], rate: null });
await go(`/accounts/${gcb.id}`);
check("a new entry is on its accounts, with the balance after it", rows()[0][2] == "Office chairs" && amount(rows()[0][4]) == 120000 && amount(rows()[0][5]) == gcb.balance - 120000);

// Failure
api.stub.failEntries = true;
await go(`/accounts/${byCode("1000").id}`);
check("if they can't be loaded: a message with Try again (the rest of the page still shows)", text($('.account-entries .alert[role="alert"]')) == "We couldn't load this account's entries. Try again." && text($(".content h1")).startsWith("Cash on hand"));
api.stub.failEntries = false;
click($(".account-entries .alert .link-button")); await settle();
check("…which loads them", rows().length > 0);

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
