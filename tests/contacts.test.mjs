import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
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
const refusal = promise => promise.then(() => null, error => error.field ? `${error.field}: ${error.message}` : error.message);

// ---------- The stub ----------
await api.signIn("ama@mensah.test", "password");
let list = await api.contacts();
const byName = name => list.contacts.find(c => c.name == name);
check("the sample's contacts, in name order", list.contacts.map(c => c.name).join() == "Accra Wholesale,Adom Traders,Harbor Studio,Kumasi Traders,Tamale Stores,Tema Supplies,Volta Packaging", list.contacts.map(c => c.name).join());
check("…with what they owe and are owed, agreeing with the accounts", byName("Kumasi Traders").owes == 664980 && byName("Tema Supplies").owed == 1180100 && byName("Accra Wholesale").owes == 0 && byName("Accra Wholesale").hasLines && !byName("Harbor Studio").hasLines);
let detail = await api.contact(byName("Kumasi Traders").id);
check("a customer's page: October's sale is 9 days overdue (14-day terms)", detail.payable === null && JSON.stringify(detail.receivable.ageing) == JSON.stringify({ notDue: 0, upTo30: 664980, upTo60: 0, upTo90: 0, over90: 0, total: 664980 }), JSON.stringify(detail.receivable?.ageing));
check("…their lines newest first, a charge with its due date, a payment without, the balance after each", detail.receivable.lines[0].description == "Invoice to Kumasi Traders" && detail.receivable.lines[0].dueDate == "2026-10-24" && detail.receivable.lines[0].balance == 664980 && detail.receivable.lines[1].dueDate === null && detail.receivable.lines[1].paid > 0 && detail.receivable.lines[1].balance == 0);
detail = await api.contact(byName("Tema Supplies").id);
check("a supplier's page: what's owed to them, not yet due", detail.receivable === null && detail.payable.ageing.notDue == 1180100 && detail.payable.ageing.total == 1180100);
detail = await api.contact(byName("Adom Traders").id);
check("someone who's both, with no lines: both sides, empty", detail.receivable.lines.length == 0 && detail.payable.lines.length == 0);

check("a contact needs a name, a unique one", await refusal(api.createContact({ name: " ", kind: "customer", email: "", phone: "", address: "", tin: "", terms: 30, notes: "" })) == "name: Enter the contact's name." && await refusal(api.createContact({ name: "kumasi traders", kind: "customer", email: "", phone: "", address: "", tin: "", terms: 30, notes: "" })) == "name: There's already a contact called Kumasi Traders.");
check("…an email that's one, whole days from 0 to 365", await refusal(api.createContact({ name: "X", kind: "customer", email: "nope", phone: "", address: "", tin: "", terms: 30, notes: "" })) == "email: Enter an email like name@company.com." && await refusal(api.createContact({ name: "X", kind: "customer", email: "", phone: "", address: "", tin: "", terms: 400, notes: "" })) == "terms: Enter a whole number of days, from 0 to 365.");
check("…a TIN of letters, digits and hyphens (I9)", await refusal(api.createContact({ name: "X", kind: "customer", email: "", phone: "", address: "", tin: "C000 123", terms: 30, notes: "" })) == "tin: Enter the TIN as on their tax documents, e.g. C0001234567 or GHA-123456789-0.");
const osu = await api.createContact({ name: " Osu Mart ", kind: "customer", email: " osu@mart.test ", phone: "", address: " Oxford Street, Osu \n Accra ", tin: " gha-123456789-0 ", terms: 30, notes: "" });
check("creating one: trimmed, with nothing owed", osu.name == "Osu Mart" && osu.email == "osu@mart.test" && osu.owes == 0 && !osu.hasLines && !osu.archived);
check("…its address trimmed, its TIN in capitals (I9)", osu.address == "Oxford Street, Osu \n Accra" && osu.tin == "GHA-123456789-0", `${JSON.stringify(osu.address)} ${osu.tin}`);
check("the sample's contacts have addresses and TINs for their invoices", byName("Kumasi Traders").address == "Adum, Kumasi" && byName("Kumasi Traders").tin == "C0007654321" && byName("Adom Traders").tin == "");
check("a customer with Receivables lines can't become only a supplier", await refusal(api.updateContact(byName("Kumasi Traders").id, { name: "Kumasi Traders", kind: "supplier", email: "", phone: "", address: "", tin: "", terms: 14, notes: "" })) == "kind: They have lines on Receivables, so they stay a customer (or both).");
check("…one with lines can't be deleted", await refusal(api.deleteContact(byName("Kumasi Traders").id)) == "Lines name this contact, so they can only be archived.");

const accounts = (await api.accounts()).accounts;
const code = c => accounts.find(a => a.code == c).id;
const input = (date, lines) => ({ date, reference: `T-${Math.random().toString(36).slice(2, 7)}`, description: "Test", lines, rate: null });
const line = (c, debit, credit, extra = {}) => ({ accountId: code(c), memo: "", debit, credit, contactId: null, dueDate: null, ...extra });
check("a Receivables line needs a customer", await refusal(api.createEntry(input("2026-10-01", [line("1100", 1000, 0), line("4000", 0, 1000)]))) == "lines: Choose the customer for the Accounts receivable line.");
check("…not a supplier", await refusal(api.createEntry(input("2026-10-01", [line("1100", 1000, 0, { contactId: byName("Tema Supplies").id, dueDate: "2026-10-31" }), line("4000", 0, 1000)]))) == "lines: Tema Supplies is a supplier: the Accounts receivable line needs a customer.");
check("…a charge needs a due date, not before the entry's", await refusal(api.createEntry(input("2026-10-01", [line("1100", 1000, 0, { contactId: osu.id }), line("4000", 0, 1000)]))) == "lines: Enter when the Accounts receivable line is due." && await refusal(api.createEntry(input("2026-10-01", [line("1100", 1000, 0, { contactId: osu.id, dueDate: "2026-09-30" }), line("4000", 0, 1000)]))) == "lines: The Accounts receivable line can't be due before the entry's date.");
const first = await api.createEntry(input("2026-09-01", [line("1100", 100000, 0, { contactId: osu.id, dueDate: "2026-09-15" }), line("4000", 0, 100000, { contactId: osu.id, dueDate: "2026-09-15" })]));
check("kept: a charge's contact and due date; none on a line that isn't Receivables or Payables", first.lines[0].contactId == osu.id && first.lines[0].dueDate == "2026-09-15" && first.lines[1].contactId === null && first.lines[1].dueDate === null);
await api.createEntry(input("2026-10-20", [line("1100", 50000, 0, { contactId: osu.id, dueDate: "2026-10-25" }), line("4000", 0, 50000)]));
const payment = await api.createEntry(input("2026-10-30", [line("1010", 60000, 0), line("1100", 0, 60000, { contactId: osu.id, dueDate: "2026-11-30" })]));
check("a payment keeps its contact, not a due date", payment.lines[1].contactId == osu.id && payment.lines[1].dueDate === null);
detail = await api.contact(osu.id);
check("ageing: the payment settles the oldest charge first; what's left by how overdue", JSON.stringify(detail.receivable.ageing) == JSON.stringify({ notDue: 0, upTo30: 50000, upTo60: 40000, upTo90: 0, over90: 0, total: 90000 }), JSON.stringify(detail.receivable.ageing));
const archived = await api.archiveContact(osu.id);
check("archiving: hidden, and refused on a new line", archived.archived && await refusal(api.createEntry(input("2026-10-31", [line("1100", 100, 0, { contactId: osu.id, dueDate: "2026-11-30" }), line("4000", 0, 100)]))) == "lines: Osu Mart is archived; restore them to record with them.");
await api.restoreContact(osu.id);
const spare = await api.createContact({ name: "Spare", kind: "supplier", email: "", phone: "", address: "", tin: "", terms: 7, notes: "" });
await api.deleteContact(spare.id);
check("one no line names can be deleted", !(await api.contacts()).contacts.some(c => c.name == "Spare"));
await api.signIn("viewer@mensah.test", "password");
check("a viewer can't add one", await refusal(api.createContact({ name: "V", kind: "customer", email: "", phone: "", address: "", tin: "", terms: 30, notes: "" })) == "Viewers can't change the books. The owner or an admin can give you another role.");

// Opening balances by contact (K6)
await api.signIn("ama@mensah.test", "password");
let opening = await api.openingBalances();
const receivable = opening.accounts.find(a => a.code == "1100");
check("opening balances: Receivables split by contact", receivable.party && receivable.amount == 900000 && JSON.stringify(receivable.parties) == JSON.stringify([{ contactId: byName("Kumasi Traders").id, amount: 900000, dueDate: "2026-01-10" }]) && !opening.accounts.find(a => a.code == "1010").party);
const amounts = parts => opening.accounts.map(a => ({ accountId: a.id, amount: a.code == "1100" ? parts.reduce((s, p) => s + p.amount, 0) : a.amount, parties: a.code == "1100" ? parts : a.parties }));
check("a Receivables balance with no split is refused", await refusal(api.saveOpeningBalances({ date: opening.booksStart, amounts: opening.accounts.map(a => ({ accountId: a.id, amount: a.amount, parties: a.code == "1100" ? [] : a.parties })), rates: {} })) == "amounts: Split Accounts receivable's balance by who owes it.");
check("…as is one that doesn't add up", await refusal(api.saveOpeningBalances({ date: opening.booksStart, amounts: opening.accounts.map(a => ({ accountId: a.id, amount: a.code == "1100" ? 1 : a.amount, parties: a.parties })), rates: {} })) == "amounts: Accounts receivable's amounts don't add up to its balance.");
const saved = await api.saveOpeningBalances({ date: opening.booksStart, amounts: amounts([{ contactId: byName("Kumasi Traders").id, amount: 600000, dueDate: "2026-01-10" }, { contactId: byName("Accra Wholesale").id, amount: 300000, dueDate: "2026-01-31" }]), rates: {} });
check("…and a split one is a line per contact", saved.lines.filter(l => l.accountId == code("1100")).map(l => `${l.contactId}:${l.debit}:${l.dueDate}`).join() == `${byName("Kumasi Traders").id}:600000:2026-01-10,${byName("Accra Wholesale").id}:300000:2026-01-31`);
await api.saveOpeningBalances({ date: opening.booksStart, amounts: amounts([{ contactId: byName("Kumasi Traders").id, amount: 900000, dueDate: "2026-01-10" }]), rates: {} });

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
const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
const type = (el, value) => { el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const go = async path => { await router.push(path); await settle(); };
const dialog = () => root.querySelector('dialog[aria-labelledby="confirm-title"]');
const answer = label => click([...dialog().querySelectorAll("button")].find(b => b.textContent.trim() == label));
const rows = () => [...root.querySelectorAll("table.contacts tbody tr")];
const names = () => rows().map(r => text(r.querySelector("td a")));

await sessionStore.signIn("ama@mensah.test", "password");
await go("/contacts");
check("Contacts is in the sidebar, between Purchases and Reports", [...root.querySelectorAll("nav.nav > ul > li > a")].map(a => text(a)).join() == "Dashboard,Accounts,Transactions,Sales,Purchases,Contacts,Reports,Settings" && $('nav.nav a[href="/contacts"]').classList.contains("router-link-active"));
check("the list: every contact (Osu Mart, added above, stays for the session), with what they owe or are owed", names().length == 8 && text(rows()[3]).includes("Kumasi Traders") && text(rows()[3]).includes("GH₵ 6,649.80") && text(rows()[6]).includes("GH₵ 11,801.00"), rows().map(text).join(" | "));
type($("input.search"), "tema"); await wait(20);
check("search by name, email or phone", names().join() == "Tema Supplies");
type($("input.search"), ""); type($(".kind-filter"), "supplier"); await wait(20);
check("…a kind (both shows under either)", names().join() == "Adom Traders,Tema Supplies,Volta Packaging", names().join());
type($(".kind-filter"), "all");
click(rows()[3].querySelector("td a")); await settle();
check("a contact's page: name, kind, details", w.location.pathname.startsWith("/contacts/") && text($(".content h1")) == "Kumasi Traders Customer" && text($(".meta")) == "orders@kumasitraders.test · 032 555 0142 · TIN C0007654321 · 14 days to pay", text($(".meta")));
check("…and their address, under them (I9)", text($(".meta.address")) == "Adum, Kumasi", text($(".meta.address")));
check("…what they owe, as at today, by how overdue", text($(".contact-side .side-figure")) == "GH₵ 6,649.80" && [...root.querySelectorAll(".brackets b")].map(text).join() == "GH₵ 0.00,GH₵ 6,649.80,GH₵ 0.00,GH₵ 0.00,GH₵ 0.00" && root.querySelectorAll(".contact-side").length == 1);
check("…their lines, each opening its entry", root.querySelectorAll("table.contact-lines tbody tr").length == 9 && text(root.querySelector("table.contact-lines tbody tr")).startsWith("10 Oct 2026 Invoice to Kumasi Traders INV-0010") && root.querySelector("table.contact-lines tbody a")?.getAttribute("href")?.startsWith("/transactions/"), `${root.querySelectorAll("table.contact-lines tbody tr").length} ${text(root.querySelector("table.contact-lines tbody tr"))}`);
check("…Edit and Archive (lines name them)", [...root.querySelectorAll(".page-head .btn")].map(text).join() == "Edit,Archive");

// New contact
await go("/contacts/new");
click($('.contact-form button[type="submit"]')); await wait(10);
check("New contact: a name is needed", text($("#contact-name-error")) == "Enter the contact's name." || (text($(".contact-form")) ?? "").includes("Enter the contact's name."));
type($("#contact-name"), "Labadi Beach Café");
void router.push("/contacts"); await settle();
check("…leaving with a name typed asks first", dialog()?.open);
answer("Stay"); await settle();
click([...root.querySelectorAll('input[name="contact-kind"]')][2]); root.querySelectorAll('input[name="contact-kind"]')[2].checked = true; root.querySelectorAll('input[name="contact-kind"]')[2].dispatchEvent(new w.Event("change", { bubbles: true }));
type($("#contact-terms"), "21");
type($("#contact-tin"), "C000 123"); type($("#contact-address"), "Labadi Beach Road, Accra");
click($('.contact-form button[type="submit"]')); await settle();
check("…a TIN with a space: the API's refusal shows under the field", text($("#contact-tin-error")) == "Enter the TIN as on their tax documents, e.g. C0001234567 or GHA-123456789-0." && $("#contact-tin").getAttribute("aria-invalid") == "true", text($("#contact-tin-error")));
type($("#contact-tin"), "c0009998887");
click($('.contact-form button[type="submit"]')); await settle();
check("…saving opens their page", text($(".content h1")) == "Labadi Beach Café Customer and supplier" && (text($(".meta")) ?? "").includes("21 days to pay") && root.querySelectorAll(".contact-side").length == 2, text($(".content h1")));
check("…with their TIN in capitals and their address", (text($(".meta")) ?? "").includes("TIN C0009998887") && text($(".meta.address")) == "Labadi Beach Road, Accra", text($(".meta")));
check("…with Delete, since no line names them", [...root.querySelectorAll(".page-head .btn")].map(text).join() == "Edit,Delete");
click([...root.querySelectorAll(".page-head .btn")].find(b => text(b) == "Delete")); await wait(50);
check("Delete asks first", dialog()?.open && text(dialog().querySelector("#confirm-title")) == "Delete Labadi Beach Café?");
answer("Delete"); await settle();
check("…and goes back to the list", w.location.pathname == "/contacts" && !names().includes("Labadi Beach Café"));

// A journal line on Receivables
await go("/transactions/new");
const lines = () => [...root.querySelectorAll(".line:not(.head):not(.totals)")];
const pickIn = (field, search) => { type(field, search); key(field, "Enter"); };
pickIn(lines()[0].querySelector('.l-account [role="combobox"]'), "receivable"); await wait(20);
check("a Receivables line asks for the customer", !!lines()[0].querySelector(".party [role='combobox']") && text(lines()[0].querySelector(".party label")) == "Customer" && !lines()[0].querySelector(".party input[type='date']"));
type(lines()[0].querySelector(".l-debit input"), "1,150"); await wait(20);
check("…a charge has a due date", !!lines()[0].querySelector(".party input[type='date']"));
pickIn(lines()[1].querySelector('.l-account [role="combobox"]'), "sales"); type(lines()[1].querySelector(".l-credit input"), "1,150");
type($("#entry-description"), "Credit sale to Kumasi Traders");
click($('.form-foot button[type="submit"]')); await wait(20);
check("…which saving won't skip", text(lines()[0].querySelector(".line-error")) == "Choose the customer.");
pickIn(lines()[0].querySelector('.party [role="combobox"]'), "kumasi"); await wait(20);
check("choosing Kumasi Traders: due 14 days on, their terms", lines()[0].querySelector(".party [role='combobox']").value == "Kumasi Traders" && lines()[0].querySelector(".party input[type='date']").value == "2026-11-16" && text(lines()[0].querySelector(".party .hint")) == "14 days on, Kumasi Traders' terms.");
click($('.form-foot button[type="submit"]')); await settle();
check("saved: the entry's page shows the customer and the due date", /^\/transactions\/\d+$/.test(w.location.pathname) && text($("table.lines .line-party")) == "Kumasi Traders · due 16 Nov 2026", text($("table.lines .line-party")));

// Opening balances, Receivables by customer
await go("/transactions/opening");
const party = () => [...(root.querySelector(".party-row")?.querySelectorAll(".opening-party") ?? [])];
check("opening balances: Receivables by customer, its total their sum", party().length == 1 && party()[0].querySelector("[role='combobox']").value == "Kumasi Traders" && party()[0].querySelector(".o-amount input").value == "9,000.00" && party()[0].querySelector(".o-due input").value == "2026-01-10" && text($(".party-total")) == "9,000.00", `${party().length} ${party()[0]?.querySelector("[role='combobox']").value} ${party()[0]?.querySelector(".o-amount input").value} ${party()[0]?.querySelector(".o-due input").value} ${text($(".party-total"))}`);
click($(".add-party")); await wait(20);
pickIn(party()[1].querySelector("[role='combobox']"), "accra"); type(party()[1].querySelector(".o-amount input"), "500"); await wait(20);
check("+ Add a customer: the total follows; the due date starts from their terms", text($(".party-total")) == "9,500.00" && party()[1].querySelector(".o-due input").value == "2026-01-31");

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
