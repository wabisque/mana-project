import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { until } from "./support/until.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { workIn } from "./support/profile.mjs";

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
const { ratePercent, parsePercent } = await import("@/utilities/format");
const err = promise => promise.then(() => null, error => error);
const fieldOf = async promise => { const e = await err(promise); return e ? `${e.field}: ${e.message}` : null; };

// ---------- Showing and reading a percentage ----------
check("a rate as people write it", [2000, 250, 0, 1750, 10000].map(ratePercent).join() == "20%,2.5%,0%,17.5%,100%", [2000, 250, 0, 1750, 10000].map(ratePercent).join());
check("a percentage as typed, in hundredths", ["20", "2.5", " 17.50% ", "0", "100"].map(parsePercent).join() == "2000,250,1750,0,10000");
check("…nothing that isn't one from 0 to 100 to two places", ["", "abc", "2.555", "-1", "100.01", "1,5"].map(parsePercent).every(rate => rate === null));

// ---------- The stub (I3) ----------
await api.signIn("ama@mensah.test", "password");
const accounts = (await api.accounts()).accounts;
const byCode = code => accounts.find(account => account.code == code).id;
const VAT = byCode("2100");
let rates = await api.taxRates();
check("every organization starts with VAT 20% (the default), Zero-rated and Exempt", rates.map(r => `${r.name} ${r.rate} ${r.accountId == VAT ? "VAT" : r.accountId} ${r.isDefault ? "default" : ""}`.trim()).join(" | ") == "VAT 20% 2000 VAT default | Zero-rated 0 VAT | Exempt 0 null", JSON.stringify(rates));
check("…VAT 20% on the sample's 12 invoice lines (the draft's and the voided one's too) and its 20 bills', the others on none; none archived", rates.map(r => r.usedOn).join() == "32,0,0" && rates.every(r => !r.archived), rates.map(r => r.usedOn).join());
const input = (extra = {}) => ({ name: "NHIL 2.5%", rate: 250, accountId: VAT, isDefault: false, ...extra });
check("a rate needs a name, its own",
  await fieldOf(api.createTaxRate(input({ name: " " }))) == "name: Enter the rate's name."
  && await fieldOf(api.createTaxRate(input({ name: "vat 20%" }))) == "name: There's already a rate called VAT 20%.");
check("…a percentage from 0 to 100, to two places (kept in hundredths)",
  await fieldOf(api.createTaxRate(input({ rate: 10001 }))) == "rate: Enter a percentage from 0 to 100, to at most two places."
  && (await err(api.createTaxRate(input({ rate: 2.5 })))).field == "rate");
check("…a Tax account, needed above 0%",
  await fieldOf(api.createTaxRate(input({ accountId: null }))) == "accountId: Choose the Tax account its tax goes to."
  && await fieldOf(api.createTaxRate(input({ accountId: byCode("1010") }))) == "accountId: Choose one of your Tax accounts.");
let nhil = await api.createTaxRate(input({ name: " NHIL 2.5% " }));
check("creating one: trimmed, not the default, unused", nhil.name == "NHIL 2.5%" && nhil.rate == 250 && !nhil.isDefault && nhil.usedOn == 0 && (await api.taxRates()).length == 4);
nhil = await api.updateTaxRate(nhil.id, input({ isDefault: true }));
rates = await api.taxRates();
check("making it the default makes it the only one", nhil.isDefault && rates.filter(r => r.isDefault).map(r => r.name).join() == "NHIL 2.5%");
check("…the default stays one until another takes over", await fieldOf(api.updateTaxRate(nhil.id, input({ isDefault: false }))) == "isDefault: There's always a default: make another rate the default instead.");
check("…and can't be archived or deleted", (await err(api.archiveTaxRate(nhil.id))).message == "It's the default: make another rate the default first." && (await err(api.deleteTaxRate(nhil.id))).message == "It's the default: make another rate the default first.");
const vat = rates.find(r => r.name == "VAT 20%");
check("a rate lines use keeps its percentage, and can't be deleted, only archived", await fieldOf(api.updateTaxRate(vat.id, { name: "VAT 20%", rate: 1500, accountId: VAT, isDefault: false })) == "rate: Lines on invoices or bills use it, so its percentage stays: add a new rate instead." && (await err(api.deleteTaxRate(vat.id))).message == "Lines on invoices or bills use it, so it can only be archived.");
let archived = await api.archiveTaxRate(vat.id);
check("archiving another", archived.archived && (await api.taxRates()).find(r => r.id == vat.id).archived);
check("…an archived rate can't be the default until it's restored", await fieldOf(api.updateTaxRate(vat.id, { name: "VAT 20%", rate: 2000, accountId: VAT, isDefault: true })) == "isDefault: Restore it before making it the default.");
archived = await api.restoreTaxRate(vat.id);
await api.updateTaxRate(vat.id, { name: "VAT 20%", rate: 2000, accountId: VAT, isDefault: true });
await api.deleteTaxRate(nhil.id);
rates = await api.taxRates();
check("restoring, making it the default again, deleting an unused one", !archived.archived && rates.map(r => r.name).join() == "VAT 20%,Zero-rated,Exempt" && rates[0].isDefault);
check("an id that's gone says so", (await err(api.updateTaxRate(99, input()))).message == "This tax rate no longer exists.");
await api.signIn("viewer@mensah.test", "password");
check("a viewer reads the rates (every line picks one) but can't change them", (await api.taxRates()).length == 3 && (await err(api.createTaxRate(input()))).message == "Only the organization's owner or an admin can do this.");
await api.signIn("accountant@mensah.test", "password");
check("…nor can an accountant", (await err(api.archiveTaxRate(2))).message == "Only the organization's owner or an admin can do this.");
await api.signIn("ama@mensah.test", "password");
await workIn(2);
check("a new organization has the starter rates too", (await api.taxRates()).map(r => r.name).join() == "VAT 20%,Zero-rated,Exempt");
await workIn(1);

// ---------- The page ----------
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
const tick = (selector, on) => { const el = root.querySelector(selector); el.checked = on; el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const rows = () => [...root.querySelectorAll("table.tax-rates tbody tr")].map(tr => [...tr.children].map(td => td.textContent.replace(/\s+/g, " ").trim()).join(" | "));
const row = name => [...root.querySelectorAll("table.tax-rates tbody tr")].find(tr => tr.children[0].textContent.trim().startsWith(name));
const button = (within, label) => [...within.querySelectorAll("button")].find(b => b.textContent.trim() == label);
const rateDialog = () => root.querySelector('dialog[aria-labelledby="tax-rate-title"]');
const confirmDialog = () => root.querySelector('dialog[aria-labelledby="confirm-title"]');

await sessionStore.signIn("ama@mensah.test", "password");
await router.push("/settings/tax-rates"); await until(() => root.querySelector("table.tax-rates")); await settle();
check("Settings › Tax rates, after Books in the sidebar, marked current", text(".page-head h1") == "Tax rates" && root.querySelector('nav.nav .sub a[href="/settings/tax-rates"]')?.classList.contains("router-link-exact-active"));
check("every rate: its name, percentage, account and lines", rows().join(" || ") == "VAT 20%Default | 20% | 2100 VAT payable | 32 lines | Edit || Zero-rated | 0% | 2100 VAT payable | None yet | Edit Delete || Exempt | 0% | — | None yet | Edit Delete", rows().join(" || "));

click(button(root.querySelector(".page-head"), "New tax rate")); await wait(20);
check("New tax rate opens the dialog, its tax going to the first Tax account", rateDialog()?.open && text("#tax-rate-title") == "New tax rate" && root.querySelector("#tax-rate-account").value == String(VAT) && root.querySelector("#tax-rate-name").value == "");
click(button(rateDialog(), "Add tax rate")); await wait(20);
check("…a name and a percentage are needed", text("#tax-rate-name-error") == "Enter the rate's name." && text("#tax-rate-percent-error") == "Enter a percentage from 0 to 100, to at most two places.");
type("#tax-rate-name", "Tourism levy 1%"); type("#tax-rate-percent", "1");
click(button(rateDialog(), "Add tax rate")); await settle();
check("…saving closes it, and the rate is listed", !rateDialog().open && rows().some(r => r.startsWith("Tourism levy 1% | 1% | 2100 VAT payable | None yet")), rows().join(" || "));

click(button(row("Tourism levy 1%"), "Edit")); await wait(20);
check("Edit opens it filled in", rateDialog().open && text("#tax-rate-title") == "Edit Tourism levy 1%" && root.querySelector("#tax-rate-percent").value == "1" && !root.querySelector("#tax-rate-default").checked);
type("#tax-rate-percent", "1.5"); type("#tax-rate-account", "");
click(button(rateDialog(), "Save changes")); await settle();
check("…above 0% with no account: the refusal shows under Account", rateDialog().open && text("#tax-rate-account-error") == "Choose the Tax account its tax goes to.", text("#tax-rate-account-error"));
type("#tax-rate-account", String(VAT)); tick("#tax-rate-default", true);
click(button(rateDialog(), "Save changes")); await settle();
check("…made the default: it's marked, and VAT 20%, which lines use, can now be archived (not deleted)", !rateDialog().open && rows().some(r => r.startsWith("Tourism levy 1%Default | 1.5% |")) && row("VAT 20%").textContent.includes("Archive") && !row("VAT 20%").textContent.includes("Delete"), rows().join(" || "));

click(button(row("VAT 20%"), "Edit")); await wait(20); tick("#tax-rate-default", true);
click(button(rateDialog(), "Save changes")); await settle();
check("VAT 20% the default again", row("VAT 20%").textContent.includes("Default") && !row("Tourism levy 1%").textContent.includes("Default"));
click(button(row("Tourism levy 1%"), "Delete")); await wait(20);
check("Delete asks first", confirmDialog()?.open && text("#confirm-title") == "Delete Tourism levy 1%?");
click(button(confirmDialog(), "Delete")); await settle();
check("…and it's gone", !row("Tourism levy 1%") && rows().length == 3, rows().join(" || "));

api.stub.start({ role: "accountant" });
sessionStore.update(await api.me()); await wait(50);
await router.push("/settings/profile"); await settle();
check("an accountant: no Tax rates in the sidebar", !root.querySelector('nav.nav .sub a[href="/settings/tax-rates"]'));
await router.push("/settings/tax-rates"); await settle();
check("…and the page says they don't have access", w.location.pathname == "/forbidden", w.location.pathname);

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
