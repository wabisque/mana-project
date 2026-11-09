import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { until } from "./support/until.mjs";
import { useDom } from "./support/dom.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

const P = w.HTMLDialogElement.prototype;
P.showModal = function() { if(!this.isConnected) throw new Error("InvalidStateError: not connected"); this.setAttribute("open", ""); };
P.close = function() { if(!this.open) return; this.removeAttribute("open"); setTimeout(() => this.dispatchEvent(new w.Event("close"))); };
Object.defineProperty(P, "open", { get() { return this.hasAttribute("open"); }, configurable: true });
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("@/api/stub");
stub.delay = 200;
const api = await import("@/api/stub");
const { createApp, createEvents, createStores } = await import("@ighx/mana");
const { default: App } = await import("@/App");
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
const query = () => w.location.search;
const rows = () => [...root.querySelectorAll("table.invoices tbody tr")].map(tr => [...tr.children].map(text).join(" | "));
const tabs = () => [...root.querySelectorAll(".tabs .tab")].map(t => `${text(t)}${t.getAttribute("aria-pressed") == "true" ? "*" : ""}`).join(" | ");
const tab = label => [...root.querySelectorAll(".tabs .tab")].find(t => text(t).startsWith(label));

await sessionStore.signIn("ama@mensah.test", "password");

// ---------- Sales › Invoices (I11) ----------
await router.push("/sales"); await until(() => $('[aria-label="Loading the invoices"]'));
check("/sales opens Invoices, a sub-item of Sales, between Transactions and Contacts", w.location.pathname == "/sales/invoices" && text(".page-head h1") == "Invoices" && [...root.querySelectorAll("nav.nav > ul > li > a")].map(text).join() == "Dashboard,Accounts,Transactions,Sales,Contacts,Reports,Settings" && $('nav.nav .sub a[href="/sales/invoices"]')?.classList.contains("router-link-exact-active"));
check("…a placeholder while they load", $('[aria-busy="true"][aria-label="Loading the invoices"] .table-skeleton') != null);
await settle();
check("what's owed, and of it what's overdue", text(".owed-line") == "Owed to you GH₵ 6,649.80, of which GH₵ 6,649.80 overdue.", text(".owed-line"));
check("the tabs, with how many each shows; All chosen", tabs() == "All 11* | Drafts 1 | Awaiting payment 0 | Overdue 1 | Paid 9", tabs());
check("newest first: number, customer, issued, due, total, owed, status with a word on it", rows()[0] == "Draft | Adom Traders | — | — | GH₵ 1,200.00 | — | Draft Not issued" && rows()[1] == "INV-0010 | Kumasi Traders | 10 Oct 2026 | 24 Oct 2026 | GH₵ 6,649.80 | GH₵ 6,649.80 | Overdue 9 days overdue" && rows()[2] == "INV-0009 | Accra Wholesale | 10 Sept 2026 | 10 Oct 2026 | GH₵ 8,250.60 | GH₵ 0.00 | Paid Nothing owed" && rows().length == 11, rows().slice(0, 3).join(" || "));
check("…on one page", text(".pager .muted") == "1–11 of 11" && [...root.querySelectorAll(".pager .btn")].every(b => b.disabled));

click(tab("Overdue")); await settle();
check("a tab: the URL says so (replacing, not a new step), and only those show", query() == "?show=overdue" && tabs().includes("Overdue 1*") && rows().map(r => r.split(" | ")[0]).join() == "INV-0010", `${query()} ${tabs()}`);
type($("#invoice-search"), "tam"); type($("#invoice-search"), "tamale"); await wait(100);
check("the search waits until typing pauses", !query().includes("search"));
await until(() => query().includes("search=tamale")); await settle();
check("…then filters, the tabs counting what it matches; none of them overdue", query() == "?show=overdue&search=tamale" && tabs() == "All 3 | Drafts 0 | Awaiting payment 0 | Overdue 0* | Paid 3" && text(".card.empty") == "No invoices match these filters. Clear filters", tabs());
click(root.querySelector(".card.empty .link-button")); await settle();
check("Clear filters: every invoice, the fields empty", query() == "" && rows().length == 11 && $("#invoice-search").value == "" && tabs().startsWith("All 11*"));
click(tab("Paid")); await settle();
check("the paid ones: nothing owed on any", rows().length == 9 && rows().every(r => r.endsWith("Paid Nothing owed")));
click(tab("All")); await settle();
type($("#invoice-from"), "2026-10-10"); await settle();
check("issued from a day: those on or after it", query() == "?from=2026-10-10" && rows().map(r => r.split(" | ")[0]).join() == "Draft,INV-0010", rows().map(r => r.split(" | ")[0]).join());
await router.push({ name: "sales.invoices.index", query: { show: "paid", search: "kumasi" } }); await settle();
check("the URL changing another way: the fields and tabs follow it", $("#invoice-search").value == "kumasi" && $("#invoice-from").value == "" && tabs().includes("Paid 3*") && rows().length == 3, `${$("#invoice-search").value} ${tabs()}`);

// ---------- An invoice (I5–I7) ----------
const dialog = () => root.querySelector('dialog[aria-labelledby="confirm-title"]');
const cells = (el, selector) => [...el.querySelectorAll(selector)].map(text).join(" ");
const totals = () => [...root.querySelectorAll("table.totals tr")].map(tr => cells(tr, "th, td")).join(" | ");
const postings = () => [...root.querySelectorAll("table.postings tr")].map(tr => cells(tr, "td")).join(" | ");
await router.push("/sales/invoices"); await settle();
click([...root.querySelectorAll("table.invoices tbody a")].find(a => text(a) == "INV-0010")); await until(() => $('[aria-label="Loading the invoice"]')); await settle();
const october = await api.invoice(10);
check("a number opens its invoice: its number and status", w.location.pathname == "/sales/invoices/10" && text(".page-head h1") == "INV-0010 Overdue" && $('nav.nav .sub a[href="/sales/invoices"]')?.classList.contains("router-link-active"), text(".page-head h1"));
check("…the customer (linking to them), issued when and by whom, and due", text(".invoice-meta") == "Kumasi Traders · issued 10 Oct 2026 by Ama Mensah · due 24 Oct 2026" && $(".invoice-meta a")?.getAttribute("href") == "/contacts/4", text(".invoice-meta"));
check("…as it reads: customer, dates, its lines", cells($(".doc-head"), "dt, dd") == "Customer Kumasi Traders Issued 10 Oct 2026 Due 24 Oct 2026 Amounts before tax" && [...root.querySelectorAll("table.invoice-lines tbody tr")].map(tr => [...tr.children].map(text).join(" | ")).join() == "Wholesale order, October | 4000 Sales | 1 | 5,541.50 | VAT 20% | 5,541.50", cells($(".doc-head"), "dt, dd"));
check("…what it adds up to, and what's owed", totals() == "Before tax GH₵ 5,541.50 | VAT 20% GH₵ 1,108.30 | Total GH₵ 6,649.80 | Owed GH₵ 6,649.80" && text(".invoice-notes") == `Notes: ${october.notes}`, totals());
check("…in the books: its entry in Transactions, and what it put on each account", $(".invoice-side a")?.getAttribute("href") == `/transactions/${october.entryId}` && postings() == "Accounts receivable · Kumasi Traders 6,649.80 Dr | Sales 5,541.50 Cr | VAT payable 1,108.30 Cr", postings());
check("…its history; an issued invoice has nothing to do here yet", cells($(".history"), "li").startsWith("Saved by Ama Mensah Issued by Ama Mensah, 10 Oct 2026") && !$(".page-actions"), cells($(".history"), "li"));

// ---------- An invoice's entry in Transactions (I5) ----------
click($(".invoice-side a")); await until(() => $('[aria-label="Loading the entry"]')); await settle();
check("an invoice's entry: its page in Transactions, the invoice's number as its reference", w.location.pathname == `/transactions/${october.entryId}` && text(".page-head h1") == "Invoice to Kumasi Traders" && text(".page-head .meta") == "INV-0010 · 10 Oct 2026", `${text(".page-head h1")} | ${text(".page-head .meta")}`);
check("…made by the invoice, which it links to; no Edit or Delete, even for the owner", text(".notice") == "Made by invoice INV-0010. It changes only through the invoice." && $(".notice a")?.getAttribute("href") == "/sales/invoices/10" && !$(".page-head .btn") && !$(".notice.locked"), text(".notice"));
await router.push(`/transactions/${october.entryId}/edit`); await settle();
check("…and its edit page says it changes through the invoice", text(".card.empty") == "Invoice INV-0010 made this entry, so it changes only through the invoice. Go to INV-0010" && $(".card.empty a")?.getAttribute("href") == "/sales/invoices/10" && !$("form.entry-form"), text(".card.empty"));
const locked = await api.bookSettings();
await api.updateBooks({ ...locked, lockDate: "2026-10-31" });
await router.push(`/transactions/${october.entryId}`); await settle();
check("…in the locked period too, the invoice is what it says", text(".notice") == "Made by invoice INV-0010. It changes only through the invoice." && !$(".notice.locked"));
await api.updateBooks({ ...locked, lockDate: null });
await router.push("/sales/invoices/9"); await settle();
check("a paid one: what was paid, nothing owed", text(".page-head h1") == "INV-0009 Paid" && totals().endsWith("Total GH₵ 8,250.60 | Paid −GH₵ 8,250.60 | Owed GH₵ 0.00"), totals());

await router.push("/sales/invoices/11"); await settle();
check("a draft: no number yet, not in the books", text(".page-head h1") == "Draft invoice Draft" && text(".invoice-meta") == "Adom Traders · saved by Ama Mensah · not in the books" && text(".invoice-side .card .hint") == "Not until it's issued. Issuing gives it the next number and makes its entry." && !$("table.totals tr.owed"), text(".invoice-meta"));
check("…Issue, Edit and Delete for anyone who records", [...root.querySelectorAll(".page-actions .btn")].map(text).join() == "Issue invoice,Edit,Delete draft" && [...root.querySelectorAll(".page-actions a")].find(a => text(a) == "Edit")?.getAttribute("href") == "/sales/invoices/11/edit");
const books = await api.bookSettings();
await api.updateBooks({ ...books, lockDate: "2026-11-02" });
click([...root.querySelectorAll(".page-actions .btn")].find(b => text(b) == "Issue invoice")); await settle();
check("issuing in a locked period is refused, as a toast", (text(document.querySelector(".toasts")) ?? "").includes("Couldn't issue the invoice") && (text(document.querySelector(".toasts")) ?? "").includes("locked up to 2026-11-02") && text(".page-head h1") == "Draft invoice Draft", text(document.querySelector(".toasts")));
await api.updateBooks({ ...books, lockDate: null });
click([...root.querySelectorAll(".page-actions .btn")].find(b => text(b) == "Issue invoice")); await settle();
check("Issue: numbered, awaiting payment, in the books", text(".page-head h1") == "INV-0011 Awaiting payment" && (text(".invoice-meta") ?? "").startsWith("Adom Traders · issued 2 Nov 2026 by ama · due 2 Dec 2026") && postings() == "Accounts receivable · Adom Traders 1,200.00 Dr | Sales 1,000.00 Cr | VAT payable 200.00 Cr" && !$(".page-actions"), `${text(".page-head h1")} | ${text(".invoice-meta")} | ${postings()}`);
const spare = await api.createInvoice({ contactId: 1, date: "2026-11-02", dueDate: "2026-12-02", pricesIncludeTax: true, lines: [{ description: "Rice, 2.5 kg", accountId: (await api.accounts()).accounts.find(a => a.code == "4000").id, quantity: 2.5, price: 6000, taxRateId: 1 }], notes: "" });
await router.push(`/sales/invoices/${spare.id}`); await settle();
check("prices including tax: the line as entered, the tax worked out of it", [...root.querySelectorAll("table.invoice-lines tbody td")].map(text).slice(2).join() == "2.5,60.00,VAT 20%,150.00" && totals() == "Of which before tax GH₵ 125.00 | Of which VAT 20% GH₵ 25.00 | Total GH₵ 150.00" && cells($(".doc-head"), "dt, dd").endsWith("Amounts including tax"), totals());
click([...root.querySelectorAll(".page-actions .btn")].find(b => text(b) == "Delete draft")); await wait(20);
check("Delete asks first", dialog()?.open && text("#confirm-title") == "Delete this draft?");
click([...dialog().querySelectorAll("button")].find(b => text(b) == "Delete")); await settle();
check("…then it's gone, back to the list", w.location.pathname == "/sales/invoices" && await api.invoice(spare.id) === null);
await router.push("/sales/invoices/999"); await settle();
check("an id that isn't an invoice says so, with the way back", text(".card.empty") == "There's no invoice here. See your invoices" && $(".card.empty a")?.getAttribute("href") == "/sales/invoices");

stub.failInvoices = true;
await router.push("/sales/invoices"); await settle();
check("when they can't be loaded: a message with Try again", (text(".alert") ?? "").startsWith("We couldn't load your invoices.") && [...root.querySelectorAll(".alert button")].some(b => text(b) == "Try again"));
stub.failInvoices = false;
click([...root.querySelectorAll(".alert button")].find(b => text(b) == "Try again")); await settle();
check("…which loads them", rows().length == 11);

// ---------- The invoice form (I2, I3) ----------
const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
const blur = el => el.dispatchEvent(new w.FocusEvent("blur"));
const pickIn = (field, search) => { type(field, search); key(field, "Enter"); };
const lines = () => [...root.querySelectorAll(".inv-line:not(.head)")];
const part = (row, name) => lines()[row].querySelector(name == "account" ? ".i-account [role=combobox]" : `.i-${name} input, .i-${name} select`);
const amount = row => text(lines()[row].querySelector(".i-amount"));
const lineError = row => text(lines()[row].querySelector(".line-error"));
const foot = label => [...root.querySelectorAll(".form-foot .btn")].find(b => text(b) == label);
const amounts = value => { const radio = $(`input[name="invoice-amounts"][value="${value}"]`); radio.checked = true; radio.dispatchEvent(new w.Event("change", { bubbles: true })); };
const toasts = () => text(document.querySelector(".toasts")) ?? "";
const confirmDialog = () => root.querySelector('dialog[aria-labelledby="confirm-title"]');
const answer = label => click([...confirmDialog().querySelectorAll("button")].find(b => text(b) == label));

await router.push("/sales/invoices"); await settle();
check("New invoice, on the list's head for anyone who records", $('.page-head a.btn[href="/sales/invoices/new"]') && text(".page-head a.btn") == "New invoice");
click($(".page-head a.btn")); await settle();
check("…opens the form: today's date, one line on the default rate, nothing added up yet", w.location.pathname == "/sales/invoices/new" && text(".page-head h1") == "New invoice" && $("#invoice-date").value == "2026-11-02" && $("#invoice-due").value == "" && lines().length == 1 && part(0, "quantity").value == "1" && part(0, "tax").value == "1" && $('input[name="invoice-amounts"][value="before"]').checked && totals() == "Before tax GH₵ 0.00 | Total GH₵ 0.00", totals());
check("…the tax rates a line can have; the way back and Cancel go to the list", [...part(0, "tax").options].map(text).join() == "VAT 20%,Zero-rated,Exempt" && $("a.back")?.getAttribute("href") == "/sales/invoices" && foot("Cancel")?.getAttribute("href") == "/sales/invoices");
click(foot("Issue invoice")); await settle();
check("nothing filled in: the customer and a line are asked for", text("#invoice-contact-error") == "Choose a customer." && text("#invoice-lines-error") == "An invoice needs a line." && w.location.pathname == "/sales/invoices/new", `${text("#invoice-contact-error")} | ${text("#invoice-lines-error")}`);
type($("#invoice-contact"), "a"); await wait(20);
const customers = [...document.querySelectorAll("#invoice-contact-list [role=option]")].map(text);
check("…the customer picker offers customers only", [...document.querySelectorAll("#invoice-contact-list .group")].map(text).join() == "Customers" && customers.includes("Adom Traders") && customers.includes("Kumasi Traders") && !customers.includes("Volta Packaging"), customers.join());
pickIn($("#invoice-contact"), "kumasi");
check("a customer: the due date follows their terms, which it says", $("#invoice-contact").value == "Kumasi Traders" && $("#invoice-due").value == "2026-11-16" && text("#invoice-due-hint") == "From Kumasi Traders' terms: 14 days.", `${$("#invoice-contact").value} ${$("#invoice-due").value} ${text("#invoice-due-hint")}`);
type($("#invoice-date"), "2026-11-05");
check("…and the date", $("#invoice-due").value == "2026-11-19");
type(part(0, "description"), "Rice, 2.5 kg bags");
type(part(0, "account"), "e"); await wait(20);
const options = () => [...document.querySelectorAll(`#${part(0, "account").id}-list [role=option]`)].map(text);
check("a line's account: income accounts only", options().length > 1 && options().every(o => o.startsWith("4")), options().join());
type(part(0, "account"), "inven"); await wait(20);
check("…so Inventory isn't there", !options().length && text(document.querySelector(`#${part(0, "account").id}-list .none`)) == "No accounts match “inven”.", text(document.querySelector(`#${part(0, "account").id}-list`)));
pickIn(part(0, "account"), "sales");
type(part(0, "quantity"), "2.5"); type(part(0, "price"), "1000"); blur(part(0, "price"));
check("…its amount as typed; the price tidied on leaving", part(0, "account").value == "4000 · Sales" && part(0, "price").value == "1,000.00" && amount(0) == "2,500.00", `${part(0, "account").value} ${part(0, "price").value} ${amount(0)}`);
check("…the totals follow: before tax, the tax by rate, the total", totals() == "Before tax GH₵ 2,500.00 | VAT 20% GH₵ 500.00 | Total GH₵ 3,000.00", totals());
amounts("including");
check("prices including tax: the tax worked out of them", totals() == "Of which before tax GH₵ 2,083.33 | Of which VAT 20% GH₵ 416.67 | Total GH₵ 2,500.00", totals());
amounts("before");
type(part(0, "quantity"), "2.5555");
check("a quantity to more than three places says so at once", lineError(0) == "Enter a quantity above 0, to at most three places." && part(0, "quantity").getAttribute("aria-invalid") == "true" && amount(0) == "");
type(part(0, "quantity"), "2.5");
type(part(0, "price"), "12x");
check("…and a price that can't be read", lineError(0) == "Enter a price like 1,250.50.");
type(part(0, "price"), "1,000.00");
click($(".add-line"));
check("+ Add line, on the default rate; × is on once there's more than one", lines().length == 2 && part(1, "tax").value == "1" && !lines()[0].querySelector(".remove").disabled);
type(part(1, "description"), "Delivery");
part(1, "tax").value = "3"; part(1, "tax").dispatchEvent(new w.Event("change", { bubbles: true }));
type(part(1, "price"), "50");
check("…another rate, one with no tax: nothing to add for it", totals() == "Before tax GH₵ 2,550.00 | VAT 20% GH₵ 500.00 | Total GH₵ 3,050.00" && amount(1) == "50.00", totals());
click(foot("Issue invoice")); await settle();
check("a line missing its account says so under it", lineError(1) == "Choose an income account." && part(1, "account").getAttribute("aria-invalid") == "true" && w.location.pathname == "/sales/invoices/new", lineError(1));
click(lines()[1].querySelector(".remove"));
click($(".add-line"));
check("removed; a line left wholly empty is ignored", lines().length == 2 && lineError(1) == null);
type($("#invoice-due"), "2026-12-05");
check("a due date typed: it's no longer from their terms", $("#invoice-due").value == "2026-12-05" && !$("#invoice-due-hint"));
type($("#invoice-notes"), "Thank you.");
click(foot("Save as draft")); await settle();
const drafted = Number(w.location.pathname.split("/")[3]);
check("Save as draft: its page, still a draft, not in the books", /^\/sales\/invoices\/\d+$/.test(w.location.pathname) && text(".page-head h1") == "Draft invoice Draft" && [...root.querySelectorAll("table.invoice-lines tbody tr")].map(tr => [...tr.children].map(text).join(" | ")).join() == "Rice, 2.5 kg bags | 4000 Sales | 2.5 | 1,000.00 | VAT 20% | 2,500.00" && totals() == "Before tax GH₵ 2,500.00 | VAT 20% GH₵ 500.00 | Total GH₵ 3,000.00" && text(".invoice-notes") == "Notes: Thank you.", `${w.location.pathname} ${totals()}`);
const saved = await api.invoice(drafted);
check("…as it was typed", saved.contactId == 4 && saved.date == "2026-11-05" && saved.dueDate == "2026-12-05" && saved.number === null && saved.entryId === null);
click([...root.querySelectorAll(".page-actions a")].find(a => text(a) == "Edit")); await settle();
check("Edit: the draft's values", w.location.pathname == `/sales/invoices/${drafted}/edit` && text(".page-head h1") == "Edit draft invoice" && $("#invoice-contact").value == "Kumasi Traders" && $("#invoice-date").value == "2026-11-05" && $("#invoice-due").value == "2026-12-05" && lines().length == 1 && part(0, "description").value == "Rice, 2.5 kg bags" && part(0, "quantity").value == "2.5" && part(0, "price").value == "1,000.00" && $("#invoice-notes").value == "Thank you." && $("a.back")?.getAttribute("href") == `/sales/invoices/${drafted}`, `${text(".page-head h1")} ${part(0, "quantity")?.value}`);
type(part(0, "quantity"), "3");
click(foot("Cancel")); await wait(20);
check("leaving with unsaved changes asks first", confirmDialog()?.open && text("#confirm-title") == "Leave without saving?");
answer("Stay"); await settle();
check("…Stay keeps the form as it was", w.location.pathname == `/sales/invoices/${drafted}/edit` && part(0, "quantity").value == "3");
click(foot("Issue invoice")); await settle();
check("Issue invoice: saved, numbered and in the books", w.location.pathname == `/sales/invoices/${drafted}` && text(".page-head h1") == "INV-0012 Awaiting payment" && postings() == "Accounts receivable · Kumasi Traders 3,600.00 Dr | Sales 3,000.00 Cr | VAT payable 600.00 Cr" && !$(".page-actions"), `${text(".page-head h1")} | ${postings()}`);
await router.push(`/sales/invoices/${drafted}/edit`); await settle();
check("an issued invoice can't be edited here", text(".card.empty") == "INV-0012 has been issued, so it can't be changed here. Back to INV-0012" && !$("form.invoice-form"), text(".card.empty"));

const numbered = await api.bookSettings();
await api.updateBooks({ ...numbered, lockDate: "2026-11-02" });
await router.push("/sales/invoices/new"); await settle();
pickIn($("#invoice-contact"), "accra");
type(part(0, "description"), "Rice"); pickIn(part(0, "account"), "sales"); type(part(0, "price"), "100");
check("a date in the locked period says so", text("#invoice-date-note") == "Locked: invoices dated on or before 2 Nov 2026 can be saved as drafts, but not issued.", text("#invoice-date-note"));
click(foot("Issue invoice")); await settle();
check("…issuing it: saved as a draft, whose page says why", /^\/sales\/invoices\/\d+$/.test(w.location.pathname) && text(".page-head h1") == "Draft invoice Draft" && toasts().includes("Saved as a draft, but couldn't issue it") && toasts().includes("locked up to 2026-11-02"), `${w.location.pathname} ${toasts()}`);
await api.deleteInvoice(Number(w.location.pathname.split("/")[3]));
await api.updateBooks({ ...numbered, lockDate: null });
await router.push("/sales/invoices/999/edit"); await settle();
check("an id that isn't an invoice says so", text(".card.empty") == "There's no invoice here. See your invoices");

const draftForViewer = await api.createInvoice({ contactId: 1, date: "2026-11-02", dueDate: "2026-12-02", pricesIncludeTax: false, lines: [{ description: "Rice", accountId: (await api.accounts()).accounts.find(a => a.code == "4000").id, quantity: 1, price: 1000, taxRateId: 1 }], notes: "" });

api.stub.start({ role: "viewer" });
sessionStore.update(await api.me()); await wait(50);
await router.push("/sales/invoices?page=1"); await settle();
check("a viewer sees them too (I12), with no New invoice", rows().length >= 11 && w.location.pathname == "/sales/invoices" && !$(".page-head .btn"));
await router.push(`/sales/invoices/${draftForViewer.id}`); await settle();
check("…and an invoice, but can't issue, edit or delete a draft", text(".page-head h1") == "Draft invoice Draft" && !$(".page-actions"));
for(const path of ["/sales/invoices/new", `/sales/invoices/${draftForViewer.id}/edit`]) {
  await router.push(path); await settle();
  check(`…${path} is refused`, w.location.pathname == "/forbidden", w.location.pathname);
}
api.stub.start({ isNew: true });
sessionStore.update(await api.me()); await wait(50);
await router.push("/sales/invoices?page=2"); await settle();
check("a new organization: none yet, and no tabs or filters; the way to the first", text(".card.empty") == "No invoices yet. An invoice charges a customer: once it's issued it's in the books, and their payments settle it. Create your first invoice" && $(".card.empty a")?.getAttribute("href") == "/sales/invoices/new" && !$(".tabs") && !$(".filters"), text(".card.empty"));

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
