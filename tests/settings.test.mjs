import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { apiUser, useFakeApi } from "./support/api.mjs";
import { useProfileApi, workIn } from "./support/profile.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
const fake = useFakeApi();
const profileApi = useProfileApi(fake);

const P = w.HTMLDialogElement.prototype;
P.showModal = function() { if(!this.isConnected) throw new Error("InvalidStateError: not connected"); this.setAttribute("open", ""); };
P.close = function() { if(!this.open) return; this.removeAttribute("open"); setTimeout(() => this.dispatchEvent(new w.Event("close"))); };
Object.defineProperty(P, "open", { get() { return this.hasAttribute("open"); }, configurable: true });
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
const api = await import("./support/stub.ts");
const { default: ApiError } = await import("@/api/ApiError");
const err = promise => promise.then(() => null, error => error);

// ---------- The API: Profile and the organization's settings (src/api/profile.ts, organisations.ts) ----------
await api.signIn("ama@mensah.test", "password");
const profile = await import("@/api/profile");
const organisations = await import("@/api/organisations");
const members = await import("@/api/members");
let user = await profile.updateProfile({ name: " Ama Mensah-Boateng ", email: "AMA.MENSAH@GMAIL.COM " });
check("a new name applies at once; a new email waits for its link, sent as typed (the API tidies it)", user.name == "Ama Mensah-Boateng" && user.email == "ama@mensah.test" && user.pendingEmail == "ama.mensah@gmail.com" && fake.calls.at(-1).method == "PATCH" && fake.calls.at(-1).path == "/api/user" && fake.calls.at(-1).body.email == "AMA.MENSAH@GMAIL.COM ", JSON.stringify(fake.calls.at(-1)));
check("someone else's email, or one that isn't an email, is refused on its field, with the status", (await err(profile.updateProfile({ name: "A", email: "taken@ledger.test" }))).field == "email" && (await err(profile.updateProfile({ name: "A", email: "nope" }))).status == 422 && (await err(profile.updateProfile({ name: " ", email: "a@b.co" }))).field == "name");
await profile.resendEmailChange();
check("resending the link: the API is told", fake.calls.at(-1).method == "POST" && fake.calls.at(-1).path == "/api/user/email/resend");
user = await profile.cancelEmailChange();
check("cancelling the change", user.pendingEmail === null && user.email == "ama@mensah.test" && fake.calls.at(-1).path == "/api/user/email/pending");
check("resending with nothing waiting is refused: the API's 409", await err(profile.resendEmailChange()).then(e => e instanceof ApiError && e.status == 409 && e.message.includes("no new email")));
check("the current password is checked, and the new one: Ledger's field names", (await err(profile.changePassword({ current: "nope", password: "longenough" }))).field == "current" && (await err(profile.changePassword({ current: "password", password: "short" }))).field == "password" && (await err(profile.changePassword({ current: "password", password: "longenough" }))) === null);
check("…the new password is its own confirmation, and the current one is the API's `current_password`", JSON.stringify(fake.calls.at(-1).body) == JSON.stringify({ current_password: "password", password: "longenough", password_confirmation: "longenough" }), JSON.stringify(fake.calls.at(-1).body));
// Leaving an organization is the API's (S10): hex-project's policy decides who can, and these are its answers.
fake.delete("/api/organisations/1/membership", () => ({ status: 403, json: { message: "You own Mensah & Sons Trading: transfer ownership to an admin before you leave." } }));
check("the owner can't leave: the API's 403, in its words", await members.leaveOrganization(1).then(() => null, error => `${error.status} ${error.message}`) == "403 You own Mensah & Sons Trading: transfer ownership to an admin before you leave.");
await workIn(2);
// The API answers with the user as it has them: the organizations they're still in, working in the first.
fake.delete("/api/organisations/2/membership", async () => {
  const me = await api.me();
  const staying = me.organizations.filter(one => one.id != 2);

  return { json: apiUser({ ...me, organizationId: staying[0].id, organizations: staying }) };
});
user = await members.leaveOrganization(2);
check("leaving the one you're in: the API's user, working in another", user.organizations.length == 1 && user.organizationId == 1 && fake.calls.at(-1).method == "DELETE" && fake.calls.at(-1).path == "/api/organisations/2/membership", JSON.stringify(fake.calls.at(-1)));
await workIn(1);
await api.signIn("viewer@mensah.test", "password");
check("a viewer can't read or change the books' settings", (await err(api.bookSettings())) instanceof ApiError);
await api.signIn("ama@mensah.test", "password");
profileApi.reset();
let org = await organisations.organizationSettings(1);
check("the organization's settings, as Ledger names them: its currency fixed because the stub's books have entries", org.name == "Mensah & Sons Trading" && org.currency == "GHS" && org.fiscalYearStart == 1 && org.hasTransactions && fake.calls.at(-1).path == "/api/organisations/1/settings", JSON.stringify(org));
check("…and what heads its invoices (I9)", org.address == "14 Liberation Road, Accra\nGA-123-4567" && org.phone == "030 200 0000" && org.email == "accounts@mensah.test" && org.tin == "C0001234567" && org.vatNumber == "V0012345678", JSON.stringify(org));
const { hasTransactions: _, ...input } = org;
check("an email that's one, and a TIN and VAT number of letters, digits and hyphens, refused on their fields, Ledger's names", (await err(organisations.updateOrganization(1, { ...input, email: "nope" }))).field == "email" && (await err(organisations.updateOrganization(1, { ...input, tin: "C 123" }))).field == "tin" && (await err(organisations.updateOrganization(1, { ...input, vatNumber: "V/123" }))).field == "vatNumber" && (await err(organisations.updateOrganization(1, { ...input, fiscalYearStart: 13 }))).field == "fiscalYearStart");
check("…a save sends the API's names", JSON.stringify(Object.keys(fake.calls.at(-1).body)) == '["name","currency","fiscal_year_start","address","phone","email","tin","vat_number"]', JSON.stringify(fake.calls.at(-1).body));
org = await organisations.updateOrganization(1, { ...input, address: " Ring Road, Accra ", tin: " c0001234567 ", vatNumber: " v0012345678 ", email: "" });
check("…saved trimmed, the numbers in capitals, as the API answers; any of them can be empty", org.address == "Ring Road, Accra" && org.tin == "C0001234567" && org.vatNumber == "V0012345678" && org.email == "", JSON.stringify(org));
// The stub still reads its own copy of the settings (the dashboard, reports, invoices), until the books leave it.
const yearFromJanuary = (await api.dashboard("year")).figures.income.amount;
api.applySettings(1, { ...input, fiscalYearStart: 7 });
const yearFromJuly = (await api.dashboard("year")).figures.income.amount;
check("the stub given the settings: the dashboard's This year follows the fiscal year (July to November, not January to November)", yearFromJuly > 0 && yearFromJuly < yearFromJanuary, `${yearFromJuly} < ${yearFromJanuary}`);
api.applySettings(1, input);
await workIn(2);
await workIn(1);
profileApi.reset();
let books = await api.bookSettings();
check("the books: JE-, the number after the highest used, no lock date, the books' start", books.referencePrefix == "JE-" && books.nextReference > 200 && books.lockDate === null && books.booksStart == "2026-01-01", JSON.stringify(books));
check("the prefix, a used number and a future lock date are refused on their fields",
  (await err(api.updateBooks({ ...books, referencePrefix: "J E" }))).field == "referencePrefix"
  && (await err(api.updateBooks({ ...books, nextReference: 5 }))).field == "nextReference"
  && (await err(api.updateBooks({ ...books, nextReference: 1.5 }))).field == "nextReference"
  && (await err(api.updateBooks({ ...books, lockDate: "2027-01-01" }))).field == "lockDate");
check("invoices' and credit notes' numbers: INV-, after the highest issued (INV-0011, voided), and CN-, from 1 while none is numbered (I8)", books.invoicePrefix == "INV-" && books.nextInvoice == 12 && books.creditNotePrefix == "CN-" && books.nextCreditNote == 1, JSON.stringify(books));
check("…each prefix of its own, and whole numbers from 1, refused on their fields",
  (await err(api.updateBooks({ ...books, invoicePrefix: "I V" }))).field == "invoicePrefix"
  && (await err(api.updateBooks({ ...books, invoicePrefix: "je-" }))).message == "Use a prefix of its own, not journal entries'."
  && (await err(api.updateBooks({ ...books, creditNotePrefix: "INV-" }))).field == "creditNotePrefix"
  && (await err(api.updateBooks({ ...books, nextInvoice: 0 }))).field == "nextInvoice"
  && (await err(api.updateBooks({ ...books, nextCreditNote: 1.5 }))).field == "nextCreditNote"
  && (await err(api.updateBooks({ ...books, nextInvoice: 4 }))).message == "INV-0004 is already an invoice's number.");
books = await api.updateBooks({ ...books, invoicePrefix: " SI- ", nextInvoice: 13, creditNotePrefix: "CR-", nextCreditNote: 3 });
check("…saved, trimmed", books.invoicePrefix == "SI-" && books.nextInvoice == 13 && books.creditNotePrefix == "CR-" && books.nextCreditNote == 3, JSON.stringify(books));
books = await api.updateBooks({ ...books, invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1 });
books = await api.updateBooks({ invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1, referencePrefix: "GJ-", nextReference: 1, lockDate: "2026-09-30" });
check("saving them", books.referencePrefix == "GJ-" && books.nextReference == 1 && books.lockDate == "2026-09-30");
await api.updateBooks({ invoicePrefix: "INV-", nextInvoice: 12, creditNotePrefix: "CN-", nextCreditNote: 1, referencePrefix: "JE-", nextReference: books.nextReference + 900, lockDate: null });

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
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const text = selector => root.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const type = (selector, value) => { const el = root.querySelector(selector); el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const dialog = () => root.querySelector('dialog[aria-labelledby="confirm-title"]');
const subItems = () => [...root.querySelectorAll("nav.nav .sub a, nav.nav .sub .group")].map(e => e.textContent.trim()).join(" | ");

await sessionStore.signIn("ama@mensah.test", "password");
await router.push("/settings"); await settle();
check("/settings opens Profile", w.location.pathname == "/settings/profile" && text(".page-head h1") == "Profile");
check("Settings unfolds its sections in the sidebar, for an owner", subItems() == "Profile | Mensah & Sons Trading | Organization | Books | Tax rates | Members", subItems());
check("…Settings itself and Profile are marked current", root.querySelector('nav.nav a[href="/settings"]').classList.contains("router-link-active") && root.querySelector('nav.nav .sub a[href="/settings/profile"]').classList.contains("router-link-active"));

// Your details
const save = () => root.querySelector('form[aria-labelledby="details-title"] button[type="submit"]');
check("the form starts from you, Save off", root.querySelector("#profile-name").value == "ama" && root.querySelector("#profile-email").value == "ama@mensah.test" && save().disabled);
type("#profile-name", "Ama Mensah");
check("a change turns Save on", !save().disabled);
click(save()); await settle();
check("saving: the top bar shows the new name, Saved. shows, Save is off again", text(".topbar .user-name") == "Ama Mensah" && text('form[aria-labelledby="details-title"] .saved') == "Saved." && save().disabled);
type("#profile-email", "ama.mensah@gmail.com"); click(save()); await settle();
check("a new email: the page says the link went, and you still sign in with the old one", (text(".pending") ?? "").includes("We sent a link to ama.mensah@gmail.com") && root.querySelector("#profile-email").value == "ama@mensah.test");
click([...root.querySelectorAll(".pending button")].find(b => b.textContent.includes("Cancel"))); await settle();
check("…cancelling it", !root.querySelector(".pending") && sessionStore.user.pendingEmail === null);

// Password
const passwordForm = () => root.querySelector('form[aria-labelledby="password-title"]');
type("#profile-current", "password"); type("#profile-password", "longenough"); type("#profile-confirm", "different");
click(passwordForm().querySelector('button[type="submit"]')); await wait(20);
check("the confirmation must match", (passwordForm().textContent).includes("The passwords don't match"));
type("#profile-confirm", "longenough"); click(passwordForm().querySelector('button[type="submit"]')); await settle();
check("changing it clears the fields and says so", root.querySelector("#profile-current").value == "" && (text('form[aria-labelledby="password-title"] .saved') ?? "") == "Password changed.");

// Your organizations: Leave
const rows = () => [...root.querySelectorAll("table.organizations tr")].map(r => r.textContent.replace(/\s+/g, " ").trim());
check("your organizations: yours, current, and Adjoa's Bakery with Leave", rows()[0].startsWith("Mensah & Sons Trading") && rows()[0].includes("Current") && rows()[0].includes("You own it") && rows()[1].includes("Accountant") && rows()[1].includes("Leave"), rows().join(" | "));
click(root.querySelector("table.organizations button.danger")); await wait(20);
check("Leave asks first, in a dialog", dialog()?.open && text("#confirm-title") == "Leave Adjoa's Bakery?");
click([...dialog().querySelectorAll("button")].find(b => b.textContent.trim() == "Cancel")); await wait(20);
check("…Cancel keeps you in it", !dialog().open && rows().length == 2);
click(root.querySelector("table.organizations button.danger")); await wait(20);
click([...dialog().querySelectorAll("button")].find(b => b.textContent.trim() == "Leave")); await settle();
check("…Leave takes it off", rows().length == 1 && sessionStore.user.organizations.length == 1);

// Unsaved changes (S4, C18)
type("#profile-name", "Someone else");
click(root.querySelector('nav.nav a[href="/"]')); await wait(50);
check("leaving with changes asks first", dialog()?.open && text("#confirm-title") == "Leave without saving?" && w.location.pathname == "/settings/profile");
click([...dialog().querySelectorAll("button")].find(b => b.textContent.trim() == "Stay")); await wait(50);
check("…Stay keeps the page and what was typed", w.location.pathname == "/settings/profile" && root.querySelector("#profile-name").value == "Someone else");
const unload = new w.Event("beforeunload", { cancelable: true }); w.dispatchEvent(unload);
check("…reloading or closing the tab gets the browser's prompt", unload.defaultPrevented);
click(root.querySelector('nav.nav .sub a[href="/settings/organization"]')); await wait(50);
click([...dialog().querySelectorAll("button")].find(b => b.textContent.trim() == "Leave")); await settle();
check("…Leave goes", w.location.pathname == "/settings/organization");
const unload2 = new w.Event("beforeunload", { cancelable: true }); w.dispatchEvent(unload2);
check("…and the page that's gone asks nothing more", !unload2.defaultPrevented);

// Organization
check("Organization: its settings, the currency locked (it has transactions)", root.querySelector("#organization-name").value == "Mensah & Sons Trading" && root.querySelector("#organization-currency").disabled && (text("#organization-currency-hint") ?? "").includes("can't change now"));
type("#organization-name", "Mensah & Sons Ltd");
const fiscal = root.querySelector("#organization-fiscal"); fiscal.value = "7"; fiscal.dispatchEvent(new w.Event("change", { bubbles: true }));
click(root.querySelector('form button[type="submit"]')); await settle();
check("saving: the switcher and the sidebar show the new name", text(".switcher-button span") == "Mensah & Sons Ltd" && subItems().includes("Mensah & Sons Ltd") && text("form .saved") == "Saved.", text(".switcher-button span"));
check("…the fiscal year is kept: the API has it, and the stub (for its dashboard) is handed it", (await organisations.organizationSettings(1)).fiscalYearStart == 7 && (await api.dashboard("year")).figures.income.amount < yearFromJanuary);
check("…nothing's unsaved now", (() => { const e = new w.Event("beforeunload", { cancelable: true }); w.dispatchEvent(e); return !e.defaultPrevented; })());
check("On invoices: what heads them, filled in (I9)", text("fieldset.form-section legend") == "On invoices" && root.querySelector("#organization-address").value == "14 Liberation Road, Accra\nGA-123-4567" && root.querySelector("#organization-tin").value == "C0001234567" && root.querySelector("#organization-vat").value == "V0012345678", root.querySelector("#organization-tin")?.value);
type("#organization-vat", "V/1");
check("…a change turns Save changes on", !root.querySelector('form button[type="submit"]').disabled);
click(root.querySelector('form button[type="submit"]')); await settle();
check("…a VAT number with a slash: the refusal shows under it", text("#organization-vat-error") == "Enter the VAT registration number as GRA gave it: letters, digits and hyphens.", text("#organization-vat-error"));
type("#organization-vat", "v0099887766");
click(root.querySelector('form button[type="submit"]')); await settle();
check("…fixed, it saves, in capitals", text("form .saved") == "Saved." && root.querySelector("#organization-vat").value == "V0099887766" && !text("#organization-vat-error"), root.querySelector("#organization-vat").value);

// Books
click(root.querySelector('nav.nav .sub a[href="/settings/books"]')); await settle();
check("Books: the prefix, the next number, its preview, no lock date, the books' start", root.querySelector("#books-prefix").value == "JE-" && (text(".preview") ?? "").startsWith("JE-") && root.querySelector("#books-lock").value == "" && (text(".readonly-row") ?? "").includes("1 Jan 2026"), text(".preview"));
type("#books-prefix", "GJ-"); type("#books-next", "7");
check("the preview follows", text(".preview") == "GJ-0007");
const previews = () => [...root.querySelectorAll(".numbers .preview")].map(el => el.textContent.trim());
check("Numbers: invoices and credit notes too, each with how its next reads (I8)", root.querySelector("#books-invoice-prefix").value == "INV-" && root.querySelector("#books-credit-prefix").value == "CN-" && previews().slice(1).join() == "INV-0012,CN-0001", previews().join());
type("#books-invoice-prefix", "GJ-"); type("#books-invoice-next", "13");
click(root.querySelector('form button[type="submit"]')); await settle();
check("…an invoice prefix that's journal entries' is refused on its field", text("#books-invoice-prefix-error") == "Use a prefix of its own, not journal entries'.", text("#books-invoice-prefix-error"));
type("#books-invoice-prefix", "INV-");
check("…its preview follows", previews()[1] == "INV-0013", previews().join());
type("#books-prefix", "JE-");
click(root.querySelector('form button[type="submit"]')); await settle();
check("a used number is refused on its field", (text("#books-next-error") ?? "").includes("already an entry's reference"));
type("#books-next", "5000"); type("#books-lock", "2026-09-30");
click(root.querySelector('form button[type="submit"]')); await settle();
check("saving the next number and a lock date", text("form .saved") == "Saved." && (await api.bookSettings()).lockDate == "2026-09-30" && (text("#books-lock-hint") ?? "").includes("30 Sept 2026"), text("#books-lock-hint"));

// Roles (S11)
api.stub.start({ role: "accountant" });
sessionStore.update(await api.me()); await wait(50);
await router.push("/settings/profile"); await settle();
check("an accountant: Settings has only Profile", subItems() == "Profile", subItems());
await router.push("/settings/books"); await settle();
check("…and Books says they don't have access", w.location.pathname == "/forbidden" && text(".page-head h1") == "You don't have access to this page" && (text(".card-text") ?? "").includes("an accountant in Mensah & Sons Trading"), text(".card-text"));

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
