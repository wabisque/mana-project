import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { apiUser, useFakeApi } from "./support/api.mjs";
import { useProfileApi } from "./support/profile.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
const fake = useFakeApi();
useProfileApi(fake);

const P = w.HTMLDialogElement.prototype;
P.showModal = function() { if(!this.isConnected) throw new Error("InvalidStateError: not connected"); this.setAttribute("open", ""); };
P.close = function() { if(!this.open) return; this.removeAttribute("open"); setTimeout(() => this.dispatchEvent(new w.Event("close"))); };
Object.defineProperty(P, "open", { get() { return this.hasAttribute("open"); }, configurable: true });
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
const api = await import("./support/stub.ts");
const refusal = promise => promise.then(() => null, error => error.field ? `${error.field}: ${error.message}` : error.message);

// ---------- The stub: roles (S5, S11) ----------
await api.signIn("viewer@mensah.test", "password");
let accounts = (await api.accounts()).accounts;
const byCode = code => accounts.find(a => a.code == code);
const line = (code, debit, credit) => ({ accountId: byCode(code).id, memo: "", debit, credit });
const input = (date, reference, lines = [line("6000", 1000, 0), line("1010", 0, 1000)]) => ({ date, reference, description: "Test", lines, rate: null });
const VIEWER = "Viewers can't change the books. The owner or an admin can give you another role.";
const sample = (await api.entries({ from: "2026-10-01", to: "2026-10-31", accountId: null, search: "", page: 1 })).rows[0];
check("a viewer reads the books", accounts.length > 0 && sample != null);
check("…but can't record an entry, change or delete one", await refusal(api.createEntry(input("2026-11-02", "X-1"))) == VIEWER && await refusal(api.updateEntry(sample.id, input("2026-11-02", "X-1"))) == VIEWER && await refusal(api.deleteEntry(sample.id)) == VIEWER);
check("…nor add, change, archive, restore or delete an account", (await Promise.all([
  api.createAccount({ type: "expense", subType: "Operating expenses", name: "X", code: null, currency: "GHS", description: "" }),
  api.updateAccount(byCode("6000").id, { ...byCode("6000") }),
  api.archiveAccount(byCode("6000").id),
  api.restoreAccount(byCode("6000").id),
  api.deleteAccount(byCode("6000").id),
].map(refusal))).every(m => m == VIEWER));
check("…nor mark the chart reviewed, nor save opening balances", await refusal(api.markChartReviewed()) == VIEWER && await refusal(api.saveOpeningBalances({ date: "2026-01-01", amounts: [], rates: {} })) == VIEWER);
check("…nor the books' settings", await refusal(api.bookSettings()) == "Only the organization's owner or an admin can do this.");
await api.signIn("accountant@mensah.test", "password");
const recorded = await api.createEntry(input("2026-11-02", "ACC-1"));
check("an accountant records entries", recorded.reference == "ACC-1");
check("…but can't change the books' settings", await refusal(api.updateBooks({ invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1, referencePrefix: "JE-", nextReference: 900, lockDate: null })) == "Only the organization's owner or an admin can do this.");

// ---------- The stub: references (S8) ----------
await api.signIn("ama@mensah.test", "password");
accounts = (await api.accounts()).accounts;
let setup = await api.entrySetup();
check("the next reference follows the highest used, with no lock date", setup.reference == "JE-0236" && setup.lockDate == null, `${setup.reference} ${setup.lockDate}`);
await api.updateBooks({ invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1, referencePrefix: "JE-", nextReference: 300, lockDate: null });
setup = await api.entrySetup();
check("…or the next number set in Books", setup.reference == "JE-0300");
await api.createEntry(input("2026-11-02", "JE-0300"));
check("recording it moves the next number on", (await api.entrySetup()).reference == "JE-0301" && (await api.bookSettings()).nextReference == 301);
await api.createEntry(input("2026-11-02", "JE-0310"));
check("…and past a later one typed in", (await api.entrySetup()).reference == "JE-0311");
await api.createEntry(input("2026-11-02", "MISC-7"));
check("…but not for another kind of reference", (await api.entrySetup()).reference == "JE-0311");
await api.updateBooks({ invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1, referencePrefix: "GJ-", nextReference: 1, lockDate: null });
check("a new prefix: its references", (await api.entrySetup()).reference == "GJ-0001");

// ---------- The stub: the lock date (S7) ----------
api.stub.start();
await api.updateBooks({ invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1, referencePrefix: "JE-", nextReference: 400, lockDate: "2026-09-30" });
const september = (await api.entries({ from: "2026-09-01", to: "2026-09-30", accountId: null, search: "", page: 1 })).rows[0];
const october = (await api.entries({ from: "2026-10-01", to: "2026-10-31", accountId: null, search: "", page: 1 })).rows[0];
const LOCKED = "The books are locked up to 2026-09-30";
check("the journal form's setup has the lock date", (await api.entrySetup()).lockDate == "2026-09-30");
check("an entry on or before it is locked; one after isn't", (await api.entry(september.id)).locked && (await api.entry(september.id)).lockDate == "2026-09-30" && !(await api.entry(october.id)).locked);
check("recording one on the lock date is refused, on the date", await refusal(api.createEntry(input("2026-09-30", "JE-0400"))) == "date: The books are locked up to 2026-09-30: choose a later day.");
check("…changing or deleting a locked one is refused", await refusal(api.updateEntry(september.id, input("2026-10-15", "X-2"))) == `${LOCKED}, so this entry can't be changed.` && await refusal(api.deleteEntry(september.id)) == `${LOCKED}, so this entry can't be deleted.`);
check("…and moving one into the locked period", await refusal(api.updateEntry(october.id, input("2026-09-15", october.reference))) == "date: The books are locked up to 2026-09-30: choose a later day.");
check("the day after is open", (await api.createEntry(input("2026-10-01", "JE-0400"))).date == "2026-10-01");
let opening = await api.openingBalances();
check("opening balances: the lock date, and changing them is refused", opening.lockDate == "2026-09-30" && opening.entryId != null && await refusal(api.saveOpeningBalances({ date: opening.booksStart, amounts: [], rates: {} })) == `${LOCKED}, so the opening balances can't be changed.`);
await api.updateBooks({ invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1, referencePrefix: "JE-", nextReference: 401, lockDate: null });
check("clearing it reopens the period", (await api.deleteEntry(september.id)) === undefined);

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
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const text = el => el?.textContent.replace(/\s+/g, " ").trim() ?? null;
const type = (el, value) => { el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const go = async path => { await router.push(path); await settle(); };
const dialog = () => root.querySelector('dialog[aria-labelledby="confirm-title"]');
const answer = label => click([...dialog().querySelectorAll("button")].find(b => b.textContent.trim() == label));
const labels = selector => [...root.querySelectorAll(selector)].map(el => text(el));
const head = () => labels(".content .page-head a, .content .page-head button").join();

// A viewer (S11)
await sessionStore.signIn("viewer@mensah.test", "password");
await go("/");
check("viewer: canRecord is off", sessionStore.canRecord === false);
check("…the dashboard has no New journal entry", !head().includes("New journal entry") && !!$(".content .card"), head());
await go("/accounts");
check("…Accounts has no New account", !head().includes("New account") && root.querySelectorAll(".content section.card").length > 0, head());
type($(".list-tools input[type=checkbox]"), "on"); $(".list-tools input[type=checkbox]").checked = true; $(".list-tools input[type=checkbox]").dispatchEvent(new w.Event("change", { bubbles: true })); await wait(50);
check("…nor Restore on archived accounts", root.querySelectorAll("button.restore").length == 0 && (text($(".content")) ?? "").includes("Delivery van"));
await go(`/accounts/${byCode("6000").id}`);
check("…an account's page has no Edit, Archive or Restore", head() == "", head());
await go("/transactions");
check("…Transactions has no New journal entry", !head().includes("New journal entry"), head());
await go(`/transactions/${october.id}`);
check("…an entry's page has no Edit or Delete", !head().includes("Edit") && !head().includes("Delete") && !!$(".content table.lines"), head());
for(const path of ["/transactions/new", "/transactions/opening", `/transactions/${october.id}/edit`, "/accounts/new", `/accounts/${byCode("6000").id}/edit`]) {
  await go(path);
  check(`…${path} is refused`, w.location.pathname == "/forbidden" && text($(".content h1")) == "You don't have access to this page", w.location.pathname);
}
await go("/settings/profile");
check("…Settings shows Profile only", labels("nav.nav .sub a").join() == "Profile", labels("nav.nav .sub a").join());

// A viewer in a new organization: the checklist only has what they can do
const invited = apiUser(await api.me());
const link = "b".repeat(64);
fake.post(`/api/invitations/${link}/accept`, () => ({ json: { ...invited, current_organisation_id: 3, organisations: [...invited.organisations, { id: 3, name: "Osei Pharmacy", currency: "GHS", role: "viewer" }] } }));
sessionStore.receive(await (await import("@/api/members")).acceptInvitation(link));
await go("/");
check("a viewer's checklist in a new organization: only confirming the email, and why", labels(".setup ol li .step").length == 1 && labels(".setup ol li .step")[0].startsWith("Confirm your email") && (text($(".setup")) ?? "").includes("You're a viewer here") && !root.querySelector(".setup ol a"), labels(".setup ol li .step").join(" | "));

// An accountant in a new organization: every step
await sessionStore.signIn("ama@mensah.test", "password");
await sessionStore.switchOrganization(2);
await go("/");
check("an accountant's checklist: all four steps", labels(".setup ol li .step").length == 4 && sessionStore.canRecord && head().includes("New journal entry"), labels(".setup ol li .step").join(" | "));
await sessionStore.switchOrganization(1);

// The lock date on the pages (S7), as the owner
await api.updateBooks({ invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1, referencePrefix: "BK-", nextReference: 12, lockDate: "2026-09-30" });
const septemberNow = (await api.entries({ from: "2026-09-01", to: "2026-09-30", accountId: null, search: "", page: 1 })).rows[0];
await go(`/transactions/${septemberNow.id}`);
check("a locked entry's page says so, without Edit or Delete", (text($(".notice.locked")) ?? "").match(/^The books are locked up to 30 Sept? 2026, so this entry can't be edited or deleted\./) && !head().includes("Edit") && !head().includes("Delete"), text($(".notice.locked")));
check("…and points the owner to Settings › Books", $(".notice.locked a")?.getAttribute("href") == "/settings/books");
await go(`/transactions/${octoberNow()}`);
function octoberNow() { return october.id; }
check("an open entry's page has Edit and Delete", head().includes("Edit") && head().includes("Delete") && !$(".notice.locked"), head());
await go(`/transactions/${septemberNow.id}/edit`);
check("editing a locked entry: the form says so, and Save is off", (text($(".entry-form .notice.locked")) ?? "").match(/^The books are locked up to 30 Sept? 2026, so this entry can't be changed\./) && $('.form-foot button[type="submit"]').disabled);
await go("/transactions/new");
check("a new entry's reference comes from Books' prefix and next number", $("#entry-reference")?.value == "BK-0012", $("#entry-reference")?.value);
type($("#entry-date"), "2026-09-15"); await wait(20);
check("a date in the locked period says so at once", /^Locked: entries on or before 30 Sept? 2026 can't be recorded or changed\. Choose a later day\.$/.test(text($("#entry-date-note"))) && $("#entry-date").getAttribute("aria-invalid") == "true", text($("#entry-date-note")));
type($("#entry-date"), "2026-11-02"); await wait(20);
check("…and a later one doesn't", !$(".lock-note"));
await go("/transactions/opening");
check("opening balances in the locked period: said, and Save is off", (text($(".opening-form .notice.locked")) ?? "").includes("so the opening balances can't be changed") && $('.form-foot button[type="submit"]').disabled);
await api.updateBooks({ invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1, referencePrefix: "BK-", nextReference: 12, lockDate: null });

// Unsaved changes (S4)
await go("/accounts/new");
await go("/accounts");
check("an untouched account form leaves without asking", w.location.pathname == "/accounts" && !dialog()?.open);
await go("/accounts/new");
type($("#account-name"), "Petty cash 2");
void router.push("/accounts"); await settle();
check("the account form with a name typed asks first", dialog()?.open && text(dialog().querySelector("#confirm-title")) == "Leave without saving?");
answer("Stay"); await settle();
check("…Stay keeps it", w.location.pathname == "/accounts/new" && $("#account-name").value == "Petty cash 2");
void router.push("/accounts"); await settle(); answer("Leave"); await settle();
check("…Leave goes", w.location.pathname == "/accounts");
await go(`/accounts/${byCode("6000").id}/edit`);
type($("#account-name"), "Rent and rates");
click([...root.querySelectorAll(".form-foot button")].find(b => text(b) == "Save changes")); await settle();
check("…saving leaves without asking", w.location.pathname == `/accounts/${byCode("6000").id}` && !dialog()?.open, w.location.pathname);
await go("/transactions/opening");
const firstBalance = root.querySelector(".opening input.amount");
type(firstBalance, "123"); await wait(20);
void router.push("/transactions"); await settle();
check("opening balances with a balance typed asks first", dialog()?.open);
answer("Leave"); await settle();
check("…Leave goes", w.location.pathname == "/transactions");
await go("/transactions/new");
await go("/transactions");
check("an untouched journal form leaves without asking", w.location.pathname == "/transactions" && !dialog()?.open);

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
