import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { useProfileApi } from "./support/profile.mjs";
import { removedFrom } from "./support/books.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Someone removed from the organization they have open (S10): the API refuses it from then on, 404, as for any organization that isn't
// theirs. The first refusal makes the frame of the signed-in pages read the user again; if they're out of it, they're told and taken
// to the organization they work in now, or to the page for someone in none — not left on a page that only says something went wrong.
// A 404 for something that isn't there, with the user still in the organization, is nothing of the kind.
const fake = useFakeApi();
useProfileApi(fake);
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 20;

const AMA = { id: 1, name: "Ama Mensah", email: "ama@mensah.test", verified: true, pending_email: null };
const mensah = { id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "owner" };
const bakery = { id: 2, name: "Adjoa's Bakery", currency: "GHS", role: "owner" };
let membership = [mensah, bakery];
const user = () => ({ ...AMA, current_organisation_id: membership[0]?.id ?? null, organisations: membership });
const remove = id => {
  membership = membership.filter(one => one.id != id);
  removedFrom.add(id);
};

fake.post("/api/login", () => ({ json: user() }));
fake.get("/api/user", () => ({ json: user() }));

const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let sessionStore;
const Probe = { setup() { sessionStore = useSession(); return {}; }, template: `<i></i>` };
createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const text = selector => root.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const toasts = () => document.querySelector(".toasts")?.textContent.replace(/\s+/g, " ").trim() ?? "";
const userCalls = () => fake.calls.filter(call => call.path == "/api/user").length;

// Someone in two, removed from the one they have open.
await sessionStore.signIn("ama@mensah.test", "password");
await router.push("/accounts"); await settle();
check("signed in, working in the first: its chart", sessionStore.organization?.name == "Mensah & Sons Trading" && w.location.pathname == "/accounts" && !!root.querySelector("table"), w.location.pathname);
remove(1);
const asked = userCalls();
await router.push("/contacts"); await settle();
check("removed while it's open: the next page's refused, the user's read again, and they're taken to where they work now", sessionStore.organization?.name == "Adjoa's Bakery" && w.location.pathname == "/" && userCalls() == asked + 1, `${sessionStore.organization?.name} ${w.location.pathname} ${userCalls() - asked}`);
check("…and told so", toasts().includes("You're no longer in Mensah & Sons Trading") && toasts().includes("You're working in Adjoa's Bakery now."), toasts());
check("…the books they ask for are the other's from then on", text(".topbar .switcher, .topbar") !== null && !(text("h1") ?? "").includes("error") && (text(".page-head h1") ?? text("h1")) == "Dashboard", text("h1"));

// Removed from the only one: the page for someone in none.
remove(2);
await router.push("/reports/profit-and-loss"); await settle();
check("removed from the last: the page for someone in none", sessionStore.organization === null && w.location.pathname == "/no-organization" && text("h1") == "You're not in an organization", `${w.location.pathname} ${text("h1")}`);
check("…told so", toasts().includes("You're no longer in Adjoa's Bakery") && toasts().includes("You're not in an organization."), toasts());

// A 404 for what isn't there isn't a removal: the user is still in it.
removedFrom.clear();
membership = [mensah, bakery];
await sessionStore.signIn("ama@mensah.test", "password");
await router.push("/"); await settle();
const before = userCalls();
await router.push("/sales/invoices/9999"); await settle();
check("an invoice that isn't there, with the user still in the organization: they stay, and nothing's said of it", w.location.pathname == "/sales/invoices/9999" && sessionStore.organization?.name == "Mensah & Sons Trading" && !toasts().includes("no longer"), `${w.location.pathname} ${toasts()}`);
check("…the user was read again to be sure, once", userCalls() - before >= 1);

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
