import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { apiUser, invalid, useFakeApi } from "./support/api.mjs";
import { useProfileApi } from "./support/profile.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Who's signed in, as Ledger's API says (A8, Hex's H23): the session store's load(), signIn(), register() and
// signOut() over src/api/auth.ts; the API's user as Ledger's User; the stub adopting each, so the books are
// theirs; and joining by invitation (S9), whose organization is the account's alone.
const api = useFakeApi();
useProfileApi(api);
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const stubApi = await import("./support/stub.ts");
stubApi.stub.delay = 20;
const auth = await import("@/api/auth");
const { default: ApiError } = await import("@/api/ApiError");
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { useSession } = await import("@/stores/session");

let sessionStore;
const signedOut = [];
const events = createEvents();
events.on("signedOut", user => signedOut.push(user.email));
const Probe = { setup() { sessionStore = useSession(); return {}; }, template: `<i></i>` };
createApp(Probe).use(createStores()).use(events).mount("#app");

// The API's user for Ama: her organizations by hex-project's ids, the bakery new to the stub.
const ama = {
  id: 7,
  name: "Ama Mensah",
  email: "ama@mensah.test",
  verified: true,
  pending_email: null,
  current_organisation_id: 1,
  organisations: [
    { id: 2, name: "Adjoa's Bakery", currency: "GHS", role: "accountant" },
    { id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "owner" },
  ],
};

api.auth.signedIn = false;
await sessionStore.load();
check("load(): no one signed in (401), no one here", sessionStore.user === null && !sessionStore.signedIn && api.calls.at(-1)?.path == "/api/user");

api.get("/api/user", () => ({ json: ama }));
await sessionStore.load();
check("load(): the API's user, as Ledger's User — its organisations as organizations, its current one as organizationId", JSON.stringify(sessionStore.user) == JSON.stringify({ id: 7, name: "Ama Mensah", email: "ama@mensah.test", verified: true, pendingEmail: null, organizationId: 1, organizations: [{ id: 2, name: "Adjoa's Bakery", currency: "GHS", role: "accountant" }, { id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "owner" }] }) && sessionStore.role == "owner", JSON.stringify(sessionStore.user));

const me = await stubApi.me();
const dashboard = await stubApi.dashboard("month");
check("…adopted by the stub: the same organizations and roles, Mensah & Sons Trading with the sample books", me.organizationId == 1 && me.organizations.map(one => `${one.id} ${one.role}`).join() == "2 accountant,1 owner" && dashboard.entryCount > 0, JSON.stringify(me));
// The stub's team for an organization, as it keeps them for its own roles' rules.
const team = id => JSON.parse(w.sessionStorage.getItem("ledger:stub-world")).organizations.find(one => one.id == id)?.members.length;
check("…and its team", team(1) == 4 && team(2) == 1);
await sessionStore.switchOrganization(2);
const bakery = await stubApi.dashboard("month");
check("…any other organization new: nothing recorded", bakery.entryCount == 0 && sessionStore.user.organizationId == 2);

api.get("/api/user", () => ({ json: { ...ama, name: "Ama M.", organisations: [{ ...ama.organisations[1], name: "Mensah & Sons" }] } }));
await sessionStore.load();
const renamed = await stubApi.me();
check("adopting again, the same user: what the stub has kept stays (its books, its team), the API's names and roles win, an organization they've left is gone", renamed.name == "Ama M." && renamed.organizations.map(one => one.name).join() == "Mensah & Sons" && team(1) == 4 && (await stubApi.dashboard("month")).entryCount > 0, JSON.stringify(renamed));

api.get("/api/user", () => { throw new TypeError("Failed to fetch"); });
check("load(): an API that can't be reached is an error, for main.ts to say so", await sessionStore.load().then(() => null, error => error.message) == "Failed to fetch");
api.get("/api/user", () => ({ status: 500, json: { message: "Server Error" } }));
check("…as is an API that fails", await auth.me().then(() => null, error => error instanceof ApiError && error.status == 500));
api.get("/api/user", () => ({ json: { name: "Ama" } }));
check("…or one whose user Ledger can't read", await auth.me().then(() => null, error => error.message) == "The API answered with a user Ledger can't read.");

// Signing out and in.
await sessionStore.signOut(); await settle();
check("signOut(): no one here, announced, and the API's session ended", sessionStore.user === null && signedOut.join() == "ama@mensah.test" && api.calls.at(-1)?.path == "/api/logout");

api.post("/api/login", body => body.password == "password" ? { json: { ...ama, email: body.email } } : invalid("email", "Wrong email or password."));
await sessionStore.signIn("ama@mensah.test", "password");
check("signIn(): the API's answer, adopted", sessionStore.user?.email == "ama@mensah.test" && (await stubApi.me()).organizations.length == 2);
check("…a wrong password: the API's words", await auth.signIn("ama@mensah.test", "nope").then(() => null, error => `${error.field}: ${error.message}`) == "email: Wrong email or password.");

api.post("/api/register", () => invalid("organisation", "The organisation field is required."));
const registering = { name: "Wes", email: "wes@innova.test", organization: "", currency: "GHS", password: "longenough", passwordConfirmation: "longenough", terms: true };
check("register(): the API's `organisation` error is Ledger's `organization`", await auth.register(registering).then(() => null, error => `${error.field}: ${error.message}`) == "organization: The organisation field is required.");

// Joining by invitation (S9): the API puts them in its organization alone, with the invited role.
const joined = { ...ama, id: 9, name: "Efua Darko", email: "efua.darko@mail.test", current_organisation_id: 1, organisations: [{ id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "accountant" }] };
api.post("/api/register", () => ({ status: 201, json: joined }));
await sessionStore.register({ ...registering, email: "efua.darko@mail.test", organization: "", invitation: "a".repeat(64) });
const sent = api.calls.at(-1).body;
check("register() with an invitation sends its token and no organization or currency of their own", sent.invitation == "a".repeat(64) && !("organisation" in sent) && !("currency" in sent) && sent.email == "efua.darko@mail.test", JSON.stringify(sent));
check("…and signs them in to its organization alone, adopted by the stub", sessionStore.user?.email == "efua.darko@mail.test" && sessionStore.organization?.name == "Mensah & Sons Trading" && sessionStore.role == "accountant" && sessionStore.user.organizations.length == 1 && (await stubApi.me()).organizations.length == 1);

check("apiUser() in the suites' fake writes what hex-project's UserResource does", JSON.stringify(Object.keys(apiUser(await stubApi.me()))) == '["id","name","email","verified","pending_email","current_organisation_id","organisations"]');
check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
