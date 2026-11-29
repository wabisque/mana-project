import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { until } from "./support/until.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
useFakeApi();

const P = w.HTMLDialogElement.prototype;
P.showModal = function() { if(!this.isConnected) throw new Error("InvalidStateError: not connected"); this.setAttribute("open", ""); };
P.close = function() { if(!this.open) return; this.removeAttribute("open"); setTimeout(() => this.dispatchEvent(new w.Event("close"))); };
Object.defineProperty(P, "open", { get() { return this.hasAttribute("open"); }, configurable: true });
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
const api = await import("./support/stub.ts");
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
const text = el => (typeof el == "string" ? $(el) : el)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const type = (el, value) => { el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
const pickIn = (field, search) => { type(field, search); key(field, "Enter"); };
const cells = (el, selector) => [...el.querySelectorAll(selector)].map(text).join(" ");
const rows = () => [...root.querySelectorAll("table.invoices tbody tr")].map(tr => [...tr.children].map(text).join(" | "));
const tabs = () => [...root.querySelectorAll(".tabs .tab")].map(t => `${text(t)}${t.getAttribute("aria-pressed") == "true" ? "*" : ""}`).join(" | ");
const totals = () => [...root.querySelectorAll("table.totals tr")].map(tr => cells(tr, "th, td")).join(" | ");
const postings = () => [...root.querySelectorAll("table.postings tr")].map(tr => cells(tr, "td")).join(" | ");
const actions = () => [...root.querySelectorAll(".page-actions .btn")].map(text).join();
const payments = () => [...root.querySelectorAll("ul.payments li")].map(li => text(li));
const foot = label => [...root.querySelectorAll(".form-foot .btn")].find(b => text(b) == label);
const dialog = () => root.querySelector('dialog[aria-labelledby="confirm-title"]');
const payDialog = () => root.querySelector('dialog[aria-labelledby="payment-title"]');
const options = id => [...document.querySelectorAll(`#${id}-list [role=option]`)].map(text);

await sessionStore.signIn("ama@mensah.test", "password");
const nextJournal = (await api.entrySetup()).reference;

// ---------- Purchases › Bills (I1, I11) ----------
await router.push("/purchases"); await until(() => $('[aria-label="Loading the bills"]'));
check("/purchases opens Bills, a sub-item of Purchases, after Sales", w.location.pathname == "/purchases/bills" && text(".page-head h1") == "Bills" && [...root.querySelectorAll("nav.nav > ul > li > a")].map(text).join() == "Dashboard,Accounts,Transactions,Sales,Purchases,Contacts,Reports,Settings" && [...root.querySelectorAll("nav.nav .sub a")].map(text).join() == "Bills,Credit notes" && text(".page-head .btn") == "New bill");
await settle();
check("…what's owed to suppliers, and the tabs", text(".owed-line") == "You owe GH₵ 11,801.00." && tabs() == "All 20* | Drafts 0 | Awaiting payment 2 | Overdue 0 | Paid 18 | Void 0", `${text(".owed-line")} | ${tabs()}`);
check("…newest first: the supplier's number, supplier, date, due, total, owed, status", [...root.querySelectorAll("table.invoices thead th")].map(text).join() == "Supplier's number,Supplier,Dated,Due,Total,Owed,Status" && rows()[0] == "TS-4320 | Tema Supplies | 19 Oct 2026 | 18 Nov 2026 | GH₵ 5,600.00 | GH₵ 5,600.00 | Awaiting payment Due in 16 days" && rows().length == 20, rows()[0]);

// ---------- A bill ----------
click([...root.querySelectorAll("table.invoices tbody a")].find(a => text(a) == "TS-4320")); await until(() => $('[aria-label="Loading the bill"]')); await settle();
check("a bill's page: the supplier's number and status, who entered it, when it's due", w.location.pathname == "/purchases/bills/32" && text(".page-head h1") == "TS-4320 Awaiting payment" && text(".invoice-meta") == "Tema Supplies · entered 19 Oct 2026 by Kofi Boateng · due 18 Nov 2026" && text("a.back") == "← Bills", text(".invoice-meta"));
check("…as it reads: the supplier, prices including VAT, its line and what's owed", cells($(".doc-head"), "dt, dd") == "Supplier Tema Supplies Dated 19 Oct 2026 Due 18 Nov 2026 Amounts including tax" && [...root.querySelectorAll("table.invoice-lines tbody tr")].map(tr => [...tr.children].map(text).join(" | ")).join() == "Stock for resale | 1200 Inventory | 1 | 5,600.00 | VAT 20% | 5,600.00" && totals() == "Of which before tax GH₵ 4,666.67 | Of which VAT 20% GH₵ 933.33 | Total GH₵ 5,600.00 | Owed GH₵ 5,600.00", totals());
check("…in the books: what it put on Accounts payable, Inventory and VAT payable", postings() == "Accounts payable · Tema Supplies 5,600.00 Cr | Inventory 4,666.67 Dr | VAT payable 933.33 Dr" && actions() == "Record payment,Credit this bill,Edit,Void" && text("#payments-title") == "Payments and credits" && (text(".invoice-side section:nth-child(2) .hint") ?? "").includes("A payment to Tema Supplies entered in Transactions settles their oldest bills first."), `${postings()} | ${actions()}`);
click([...root.querySelectorAll(".page-actions .btn")].find(b => text(b) == "Record payment")); await wait(20);
check("Record payment: what you owe the supplier, paid from a cash or bank account", payDialog().open && text(payDialog().querySelector(".dialog-body > p")) == "You owe Tema Supplies GH₵ 5,600.00 on this bill." && text('label[for="payment-account"]') == "Paid from");
type($("#payment-amount"), "1000"); type($("#payment-account"), String((await api.accounts()).accounts.find(a => a.code == "1010").id)); type($("#payment-reference"), "Transfer 88");
click([...payDialog().querySelectorAll("button")].find(b => text(b) == "Record payment")); await settle();
check("…recorded: part paid, the payment listed from the account", text(".page-head h1") == "TS-4320 Part paid" && totals().endsWith("Paid −GH₵ 1,000.00 | Owed GH₵ 4,600.00") && payments().join() == `2 Nov 2026 · from GCB current account · ${nextJournal} · Transfer 88 Remove 1,000.00`, payments().join());
click($("ul.payments a")); await settle();
check("its entry in Transactions: a payment on the bill, linking to it", text(".page-head h1") == "Payment to Tema Supplies" && text(".notice") == "A payment recorded on bill TS-4320. To change it, remove it there and record it again." && $(".notice a")?.getAttribute("href") == "/purchases/bills/32", text(".notice"));
await router.push("/purchases/bills/32"); await settle();
click($(".remove-payment")); await wait(20);
click([...dialog().querySelectorAll("button")].find(b => text(b) == "Remove")); await settle();
check("…removed: all owed again", text(".page-head h1") == "TS-4320 Awaiting payment" && payments().length == 0);

// ---------- New bill (I1, I2, I8) ----------
await router.push("/purchases/bills"); await settle();
click($(".page-head a.btn")); await settle();
check("New bill: the supplier, their number, Enter bill or Save as draft, no notes", w.location.pathname == "/purchases/bills/new" && text(".page-head h1") == "New bill" && text('label[for="invoice-contact"]') == "Supplier" && $("#invoice-number") && !$("#invoice-notes") && [...root.querySelectorAll(".form-foot .btn")].map(text).join() == "Enter bill,Save as draft,Cancel" && $("a.back")?.getAttribute("href") == "/purchases/bills");
click(foot("Enter bill")); await settle();
check("nothing filled in: the supplier, their number and a line are asked for", text("#invoice-contact-error") == "Choose a supplier." && text("#invoice-number-error") == "Enter the supplier's number for the bill." && text("#invoice-lines-error") == "A bill needs a line.");
type($("#invoice-contact"), "a"); await wait(20);
check("…the picker offers suppliers only", [...document.querySelectorAll("#invoice-contact-list .group")].map(text).join() == "Suppliers" && options("invoice-contact").includes("Volta Packaging") && !options("invoice-contact").includes("Kumasi Traders"), options("invoice-contact").join());
pickIn($("#invoice-contact"), "volta");
check("…the due date from their terms", $("#invoice-due").value == "2026-11-16" && text("#invoice-due-hint") == "From Volta Packaging's terms: 14 days.");
type($("#invoice-number"), "VP/2026/118");
const line = () => root.querySelector(".inv-line:not(.head)");
type(line().querySelector(".i-description input"), "Sacks, 50 kg");
const accountField = line().querySelector(".i-account [role=combobox]");
type(accountField, "e"); await wait(20);
const accounts = options(accountField.id);
check("…a line's account: expenses and assets, not income, cash or what customers owe", accounts.some(o => o.startsWith("6")) && accounts.some(o => o.startsWith("1200")) && !accounts.some(o => o.startsWith("4") || o.startsWith("1010") || o.startsWith("1100")), accounts.join());
pickIn(accountField, "inven");
type(line().querySelector(".i-price input"), "1000");
click(foot("Enter bill")); await settle();
const volta = Number(w.location.pathname.split("/")[3]);
check("Enter bill: in the books under their number", /^\/purchases\/bills\/\d+$/.test(w.location.pathname) && text(".page-head h1") == "VP/2026/118 Awaiting payment" && postings() == "Accounts payable · Volta Packaging 1,200.00 Cr | Inventory 1,000.00 Dr | VAT payable 200.00 Dr", `${text(".page-head h1")} | ${postings()}`);
await router.push("/purchases/bills/new"); await settle();
pickIn($("#invoice-contact"), "volta"); type($("#invoice-number"), "vp/2026/118");
type(line().querySelector(".i-description input"), "More sacks"); pickIn(line().querySelector(".i-account [role=combobox]"), "inven"); type(line().querySelector(".i-price input"), "50");
click(foot("Save as draft")); await settle();
check("their number once per supplier: the API's answer, on the field", text("#invoice-number-error") == "Volta Packaging's bill vp/2026/118 is already in." && w.location.pathname == "/purchases/bills/new");
type($("#invoice-number"), "VP/2026/119");
click(foot("Save as draft")); await settle();
const draftId = Number(w.location.pathname.split("/")[3]);
check("Save as draft: its page, the supplier's number already on it", text(".page-head h1") == "VP/2026/119 Draft" && actions() == "Enter bill,Edit,Delete draft" && text(".invoice-side .card .hint") == "Not until it's entered. Entering it makes its entry.", `${text(".page-head h1")} ${actions()}`);
click([...root.querySelectorAll(".page-actions .btn")].find(b => text(b) == "Enter bill")); await settle();
check("…Enter bill there: in the books", text(".page-head h1") == "VP/2026/119 Awaiting payment" && (text(".invoice-meta") ?? "").includes("entered 2 Nov 2026 by ama"));

// ---------- Editing and voiding (I6) ----------
await router.push(`/purchases/bills/${volta}`); await settle();
click([...root.querySelectorAll(".page-actions a")].find(a => text(a) == "Edit")); await settle();
check("Edit an entered bill: its values, saving rewrites its entry", text(".page-head h1") == "Edit VP/2026/118" && $("#invoice-number").value == "VP/2026/118" && text("form .notice") == "It's entered: saving rewrites its entry, VP/2026/118, in the books." && [...root.querySelectorAll(".form-foot .btn")].map(text).join() == "Save changes,Cancel");
type(line().querySelector(".i-price input"), "1500");
click(foot("Save changes")); await settle();
check("…saved", text(".page-head h1") == "VP/2026/118 Awaiting payment" && postings().startsWith("Accounts payable · Volta Packaging 1,800.00 Cr"));
click([...root.querySelectorAll(".page-actions .btn")].find(b => text(b) == "Void")); await wait(20);
check("Void asks first, in a bill's words", text("#confirm-title") == "Void VP/2026/118?" && (text(dialog()) ?? "").includes("Its entry comes out of the books, so you no longer owe Volta Packaging GH₵ 1,800.00 on it. The bill stays, marked void, and its number isn't used again."), text(dialog()));
click([...dialog().querySelectorAll("button")].find(b => text(b) == "Void bill")); await settle();
check("…voided", text(".page-head h1") == "VP/2026/118 Void" && !$(".page-actions"));

// ---------- Suppliers' credit notes (I1) ----------
await router.push("/purchases/bills/32"); await settle();
click([...root.querySelectorAll(".page-actions a")].find(a => text(a) == "Credit this bill")); await settle();
check("Credit this bill: the supplier's number for their credit note", w.location.pathname == "/purchases/bills/32/credit" && text(".page-head h1") == "Credit TS-4320" && $("#credit-number") && (text(".credit-owed") ?? "").includes("stays with Tema Supplies and settles their next bills first"));
type($("#credit-0"), "0.5"); type($("#credit-reason"), "Half a delivery returned");
click(foot("Issue credit note")); await settle();
check("…asked for", text("#credit-number-error") == "Enter the supplier's number for the credit note.");
type($("#credit-number"), "TS-CN-1");
click(foot("Issue credit note")); await settle();
check("…issued: back on the bill, less owed, the credit listed", w.location.pathname == "/purchases/bills/32" && totals().endsWith("Paid and credited −GH₵ 2,800.00 | Owed GH₵ 2,800.00") && payments().join() == "2 Nov 2026 · credit note TS-CN-1 2,800.00" && $("ul.payments a")?.getAttribute("href")?.startsWith("/purchases/credit-notes/"), `${totals()} | ${payments().join()}`);
const noteHref = $("ul.payments a").getAttribute("href");
await router.push("/purchases/credit-notes"); await until(() => $('[aria-label="Loading the credit notes"]')); await settle();
check("Purchases › Credit notes: the supplier's, apart from ours", [...root.querySelectorAll("nav.nav .sub a")].map(text).join() == "Bills,Credit notes" && [...root.querySelectorAll("table.credit-notes thead th")].map(text).join() == "Number,Bill,Supplier,Date,Total,Status" && [...root.querySelectorAll("table.credit-notes tbody tr")].map(tr => [...tr.children].map(text).join(" | ")).join() == "TS-CN-1 | TS-4320 | Tema Supplies | 2 Nov 2026 | GH₵ 2,800.00 | Issued");
click($("table.credit-notes tbody a")); await settle();
check("…its page: crediting the bill, the bill's entry reversed", w.location.pathname == noteHref && text(".page-head h1") == "TS-CN-1 Issued" && text(".invoice-meta") == "Tema Supplies · credits TS-4320 · issued 2 Nov 2026 by ama" && postings() == "Inventory 2,333.33 Cr | VAT payable 466.67 Cr | Accounts payable · Tema Supplies 2,800.00 Dr" && actions() == "Void", `${text(".invoice-meta")} | ${postings()}`);
click($(".invoice-side a")); await settle();
check("…its entry: made by the supplier's credit note, crediting the bill", text(".notice") == "Made by credit note TS-CN-1, crediting bill TS-4320. It changes only by voiding the credit note." && [...root.querySelectorAll(".notice a")].map(a => a.getAttribute("href")).join() == `${noteHref},/purchases/bills/32`, text(".notice"));
await router.push(noteHref.replace("/purchases/", "/sales/")); await settle();
check("…not one of ours under Sales", text(".card.empty") == "There's no credit note here. See your credit notes");
await router.push("/sales/invoices/32"); await settle();
check("a bill isn't an invoice", text(".card.empty") == "There's no invoice here. See your invoices");

// ---------- Who ----------
api.stub.start({ role: "viewer" });
sessionStore.update(await api.me()); await wait(50);
await router.push("/purchases/bills"); await settle();
check("a viewer sees the bills, with no New bill", rows().length == 22 && rows().some(r => r.startsWith("VP/2026/118")) && !$(".page-head .btn"), String(rows().length));
await router.push("/purchases/bills/32"); await settle();
check("…and a bill, with nothing to do", text(".page-head h1") == "TS-4320 Part paid" && !$(".page-actions"), text(".page-head h1"));
for(const path of ["/purchases/bills/new", "/purchases/bills/32/edit", "/purchases/bills/32/credit"]) {
  await router.push(path); await settle();
  check(`…${path} is refused`, w.location.pathname == "/forbidden", w.location.pathname);
}
api.stub.start({ isNew: true });
sessionStore.update(await api.me()); await wait(50);
await router.push("/purchases/bills"); await settle();
check("a new organization: no bills yet, and the way to the first", (text(".card.empty") ?? "").startsWith("No bills yet. A bill records what a supplier charges you") && text(".card.empty a") == "Enter your first bill" && !$(".tabs"), text(".card.empty"));

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
