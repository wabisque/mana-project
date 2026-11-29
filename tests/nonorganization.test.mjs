import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { useProfileApi } from "./support/profile.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Someone in no organization (S12): removed from their only one. The API says so with a null current organisation
// and none listed; Ledger's router takes them to /no-organization, which lists the invitations to their email,
// to accept or decline by id, and lets them start an organization of their own.
const fake = useFakeApi();
const profileApi = useProfileApi(fake);
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 20;
const members = await import("@/api/members");
const auth = await import("@/api/auth");
const { default: ApiError } = await import("@/api/ApiError");
const err = promise => promise.then(() => null, error => error);

// ---------- The API: who's in none, and the invitations to them ----------
let waiting;
let joined;
const NONE = { id: 9, name: "Yaw Asante", email: "yaw@example.com", verified: true, pending_email: null, current_organisation_id: null, organisations: [] };
const inOsei = () => ({ ...NONE, current_organisation_id: 3, organisations: [{ id: 3, name: "Osei Pharmacy", currency: "GHS", role: joined.role }] });
const reset = () => {
  joined = null;
  waiting = [
    { id: 11, organisation: "Mensah & Sons Trading", role: "accountant", invited_by: "Ama", sent_at: "2026-11-01", expires_at: "2026-11-08", expired: false },
    { id: 12, organisation: "Osei Pharmacy", role: "viewer", invited_by: "Kwame Osei", sent_at: "2026-11-02", expires_at: "2026-11-09", expired: false },
    { id: 13, organisation: "Old Trading Co", role: "admin", invited_by: null, sent_at: "2026-10-01", expires_at: "2026-10-08", expired: true },
  ];
};
reset();
const current = () => joined ? inOsei() : NONE;
fake.post("/api/login", () => ({ json: current() }));
fake.get("/api/user", () => ({ json: current() }));
fake.get("/api/user/invitations", () => ({ json: waiting }));
fake.post("/api/user/invitations/{invitation}/accept", (body, url, params) => {
  const found = waiting.find(one => one.id == Number(params.invitation));

  if(!found) return { status: 404, json: { message: "This invitation isn't valid: it may have been revoked or used." } };
  if(found.expired) return { status: 410, json: { message: "This invitation has expired." } };

  waiting = waiting.filter(one => one != found);
  joined = { role: found.role };

  return { json: inOsei() };
});
fake.post("/api/user/invitations/{invitation}/decline", (body, url, params) => {
  waiting = waiting.filter(one => one.id != Number(params.invitation));

  return { status: 204 };
});

// ---------- The calls ----------
const read = await auth.signIn("yaw@example.com", "password");
check("the API's user with none: no current organization, none listed", read.organizationId === null && read.organizations.length == 0, JSON.stringify(read));
const list = await members.userInvitations();
check("the invitations to them: which, as what, from whom, until when, expired or not", list.length == 3 && list[0].organization == "Mensah & Sons Trading" && list[0].role == "accountant" && list[0].invitedBy == "Ama" && list[0].expiresAt == "2026-11-08" && !list[0].expired && list[2].expired, JSON.stringify(list[0]));
check("…one whose sender has gone is still readable", list[2].invitedBy == "someone who has since left");
check("an expired one: the API's 410 in its words; one that isn't there: 404", await err(members.acceptUserInvitation(13)).then(e => e instanceof ApiError && e.status == 410 && e.message.includes("expired")) && await err(members.acceptUserInvitation(99)).then(e => e.status == 404));
await members.declineUserInvitation(11);
check("declining by id", !waiting.some(one => one.id == 11) && fake.calls.at(-1).method == "POST" && fake.calls.at(-1).path == "/api/user/invitations/11/decline");
const user = await members.acceptUserInvitation(12);
check("accepting by id: the user, in it, working in it", user.organizationId == 3 && user.organizations[0].name == "Osei Pharmacy" && user.organizations[0].role == "viewer" && fake.calls.at(-1).path == "/api/user/invitations/12/accept");

// ---------- The pages ----------
reset();
w.sessionStorage.clear();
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
const cards = () => [...root.querySelectorAll(".invitations li")];
const card = name => cards().find(c => c.textContent.includes(name));
const buttonOf = (el, label) => [...el.querySelectorAll("button")].find(b => b.textContent.trim() == label);

await sessionStore.signIn("yaw@example.com", "password");
await router.push("/"); await settle();
check("signed in with no organization: the dashboard isn't theirs, they land on the page for it", w.location.pathname == "/no-organization" && text("h1") == "You're not in an organization", w.location.pathname);
check("…the session knows: none, no role", sessionStore.organization === null && sessionStore.role === null && sessionStore.signedIn);
check("the invitations waiting, with who sent each, its role and when it expires", cards().length == 3 && (text(".invitations li") ?? "").includes("Mensah & Sons Trading") && (card("Osei") ?? { textContent: "" }).textContent.includes("Kwame Osei") && card("Osei").textContent.includes("Viewer") && card("Osei").textContent.includes("expires 9 Nov 2026"), cards().map(c => c.textContent.replace(/\s+/g, " ").trim()).join(" | "));
check("…an expired one says so and can't be accepted, only declined", card("Old Trading").textContent.includes("expired 8 Oct 2026") && buttonOf(card("Old Trading"), "Accept").disabled && !buttonOf(card("Old Trading"), "Decline").disabled);
for(const path of ["/accounts", "/settings/profile", "/transactions"]) {
  await router.push(path); await settle();
  check(`…${path} sends them back here`, w.location.pathname == "/no-organization", w.location.pathname);
}

click(buttonOf(card("Mensah"), "Decline")); await settle();
check("Decline takes it off the list", cards().length == 2 && !card("Mensah"), cards().length);

// Starting one
click(root.querySelector('form button[type="submit"]')); await wait(20);
check("a name is needed, shown on its field", (text("form .error") ?? "").includes("Enter the organization's name"));
fake.post("/api/organisations", () => ({ status: 422, json: { message: "x", errors: { currency: ["Choose one of the currencies listed."] } } }));
type("#organization-name", "Yaw's Farm");
click(root.querySelector('form button[type="submit"]')); await settle();
check("the API's answer about a field shows on it", text("#organization-currency-error") == "Choose one of the currencies listed." && w.location.pathname == "/no-organization", text("#organization-currency-error"));
fake.post("/api/organisations", body => {
  joined = { role: "owner" };

  return { status: 201, json: { ...inOsei(), current_organisation_id: 5, organisations: [{ id: 5, name: body.name, currency: body.currency, role: "owner" }] } };
});
const currency = root.querySelector("#organization-currency");
currency.value = "USD"; currency.dispatchEvent(new w.Event("change", { bubbles: true }));
click(root.querySelector('form button[type="submit"]')); await settle();
check("creating it: its dashboard, working in it as its owner", w.location.pathname == "/" && sessionStore.organization?.name == "Yaw's Farm" && sessionStore.role == "owner" && fake.calls.findLast(c => c.path == "/api/organisations").body.currency == "USD", `${w.location.pathname} ${sessionStore.organization?.name}`);
await router.push("/no-organization"); await settle();
check("someone who works in an organization has no use for the page: it sends them to the dashboard", w.location.pathname == "/", w.location.pathname);

// Accepting one
reset();
sessionStore.signOut(); await wait(50);
await router.push("/login"); await settle();
fake.post("/api/user/invitations/{invitation}/accept", (body, url, params) => {
  const found = waiting.find(one => one.id == Number(params.invitation));

  if(!found) return { status: 404, json: { message: "This invitation isn't valid: it may have been revoked or used." } };
  if(found.expired) return { status: 410, json: { message: "This invitation has expired." } };

  waiting = waiting.filter(one => one != found);
  joined = { role: found.role };

  return { json: inOsei() };
});
await sessionStore.signIn("yaw@example.com", "password");
await router.push("/"); await settle();
check("signing in again: the page, with the three", w.location.pathname == "/no-organization" && cards().length == 3, w.location.pathname);
click(buttonOf(card("Osei"), "Accept")); await settle();
check("Accept: its dashboard, working in it, as a viewer, in your switcher", w.location.pathname == "/" && sessionStore.organization?.name == "Osei Pharmacy" && sessionStore.role == "viewer" && (text(".switcher-button span") ?? "") == "Osei Pharmacy", `${w.location.pathname} ${sessionStore.organization?.name}`);

// Signing out from the page
reset();
sessionStore.signOut(); await wait(50);
await router.push("/login"); await settle();
await sessionStore.signIn("yaw@example.com", "password");
await router.push("/"); await settle();
click(buttonOf(root.querySelector(".none"), "Sign out")); await settle();
check("Sign out ends the session (main.ts, not this suite, then takes them to the sign-in page)", sessionStore.user === null && fake.calls.at(-1).path == "/api/logout", fake.calls.at(-1).path);

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
