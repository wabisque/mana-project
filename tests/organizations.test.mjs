import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("@/api/stub");
stub.delay = 200;
const api = await import("@/api/stub");
const { default: ApiError } = await import("@/api/ApiError");

// ---------- The stub's world (S16) ----------
let user = await api.signIn("ama@mensah.test", "password");
check("an established account belongs to two organizations, working in the first, which it owns", user.organizations.map(o => `${o.name}:${o.role}`).join() == "Mensah & Sons Trading:owner,Adjoa's Bakery:accountant" && user.organizationId == 1 && user.pendingEmail === null && user.verified, JSON.stringify(user));
let chart = await api.accounts();
check("…with the sample books in the first", chart.accounts.length == 29 && (await api.dashboard("month")).entryCount > 0);
user = await api.switchOrganization(2);
check("switching works in the other", user.organizationId == 2 && (await api.dashboard("month")).entryCount === 0 && (await api.accounts()).accounts.length == 27);
const recorded = await api.createEntry({ date: "2026-11-02", reference: "JE-0001", description: "Flour", rate: null, lines: [{ accountId: 1, memo: "", debit: 1000, credit: 0 }, { accountId: 18, memo: "", debit: 0, credit: 1000 }] }).catch(error => error);
user = await api.switchOrganization(1);
check("…and back, each keeping its own books", user.organizationId == 1 && (await api.accounts()).accounts.length == 29);
await api.switchOrganization(2);
check("…what was recorded in the other is still there", recorded instanceof ApiError || (await api.dashboard("month")).entryCount === 1, recorded?.message);
const notMine = await api.switchOrganization(9).catch(error => error);
check("an organization you're not in is refused", notMine instanceof ApiError && notMine.message.includes("not a member"));
user = await api.signIn("viewer@mensah.test", "password");
check("an email starting with a role signs in with it in the first organization", user.organizations[0].role == "viewer" && user.organizations[1].role == "accountant");
user = await api.signIn("new@ledger.test", "password");
check("a new account: one new organization, its own", user.organizations.length == 1 && user.organizations[0].role == "owner" && !user.verified);
const blank = await api.createOrganization({ name: "  ", currency: "GHS" }).catch(error => error);
const badCurrency = await api.createOrganization({ name: "Kente Co", currency: "XYZ" }).catch(error => error);
check("a new organization needs a name and a listed currency, on their fields", blank.field == "name" && badCurrency.field == "currency");
user = await api.createOrganization({ name: " Kente Co ", currency: "USD" });
check("creating one: you own it and work in it, starting from the template, nothing recorded", user.organizations.length == 2 && user.organizations[1].name == "Kente Co" && user.organizations[1].role == "owner" && user.organizationId == user.organizations[1].id && (await api.accounts()).currency == "USD" && (await api.dashboard("month")).entryCount === 0);
check("it's kept for a reload", JSON.parse(w.sessionStorage.getItem("ledger:stub-world")).organizations.length == 2);

// ---------- The app ----------
w.sessionStorage.clear();
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
const { useAccounts } = await import("@/stores/accounts");
let sessionStore, accountsStore;
const Probe = { setup() { sessionStore = useSession(); accountsStore = useAccounts(); return {}; }, template: `<i></i>` };
createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
const text = selector => root.querySelector(selector)?.textContent.trim() ?? null;

await sessionStore.signIn("ama@mensah.test", "password");
await router.push("/"); await settle();
check("the session knows the organization and your role in it", sessionStore.organization?.name == "Mensah & Sons Trading" && sessionStore.role == "owner");
const button = () => root.querySelector(".switcher-button");
check("the top bar has the switcher, with the organization's name, and your name", button()?.getAttribute("aria-haspopup") == "menu" && button().getAttribute("aria-expanded") == "false" && text(".switcher-button span") == "Mensah & Sons Trading" && text(".topbar .user-name") == "ama");
check("the accounts store has this organization's chart", accountsStore.chart.data?.accounts.length == 29);

// The dashboard is kept alive (C14): its period stays when you come back.
const periodButtons = () => [...root.querySelectorAll(".period button, [role='radiogroup'] button, .periods button")];
click(button()); await wait(10);
const items = () => [...root.querySelectorAll(".switcher-menu button")];
check("opening it lists your organizations with your role, then New organization", button().getAttribute("aria-expanded") == "true" && items().map(b => b.textContent.replace(/\s+/g, " ").trim()).join(" | ") == "Mensah & Sons Trading Owner | Adjoa's Bakery Accountant | New organization", items().map(b => b.textContent.trim()).join(" | "));
check("…the current one checked and focused", items()[0].getAttribute("aria-checked") == "true" && items()[1].getAttribute("aria-checked") == "false" && document.activeElement == items()[0]);
key(items()[0], "ArrowDown");
check("arrow keys move between items", document.activeElement == items()[1]);
key(items()[1], "End");
check("End goes to the last", document.activeElement == items()[2]);
key(items()[2], "Escape"); await wait(10);
check("Escape closes it and returns to the button", !root.querySelector(".switcher-menu") && document.activeElement == button() && button().getAttribute("aria-expanded") == "false");
key(button(), "ArrowDown"); await wait(10);
check("the down arrow on the button opens it", !!root.querySelector(".switcher-menu"));
document.body.dispatchEvent(new w.MouseEvent("pointerdown", { bubbles: true })); await wait(10);
check("a click elsewhere closes it", !root.querySelector(".switcher-menu"));

// Switching from another page: to the other organization's dashboard, every page afresh (C19).
await router.push("/accounts"); await settle();
click(button()); await wait(10);
click(items()[1]); await settle();
check("switching opens the other organization's dashboard", w.location.pathname == "/" && sessionStore.organization?.name == "Adjoa's Bakery" && sessionStore.role == "accountant" && text(".switcher-button span") == "Adjoa's Bakery", w.location.pathname);
check("…its own dashboard: new, so the first steps, for Adjoa's Bakery", (text("#setup-title") ?? "").includes("Adjoa's Bakery"), text("#setup-title"));
check("…and the accounts store reloads by itself (it reads the organization)", accountsStore.chart.data?.accounts.length == 27, accountsStore.chart.data?.accounts.length);

// New organization
click(button()); await wait(10);
click(items().at(-1)); await settle();
check("New organization opens its page", w.location.pathname == "/organizations/new" && text(".page-head h1") == "New organization");
click(root.querySelector('form button[type="submit"]')); await wait(20);
check("a name is needed", (text("form .error") ?? "").includes("Enter the organization's name"));
const name = root.querySelector("#organization-name");
name.value = "Kente Co"; name.dispatchEvent(new w.Event("input", { bubbles: true }));
const currency = root.querySelector("#organization-currency");
currency.value = "USD"; currency.dispatchEvent(new w.Event("change", { bubbles: true }));
click(root.querySelector('form button[type="submit"]')); await settle();
check("creating it: its dashboard, working in it as its owner", w.location.pathname == "/" && sessionStore.organization?.name == "Kente Co" && sessionStore.role == "owner" && sessionStore.user.organizations.length == 3 && (text("#setup-title") ?? "").includes("Kente Co"), `${w.location.pathname} ${sessionStore.organization?.name}`);
check("…in its currency", accountsStore.chart.data?.currency == "USD");
check("the session keeps it for a reload", JSON.parse(w.sessionStorage.getItem("mana:session"))._user.organizations.length == 3);

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
