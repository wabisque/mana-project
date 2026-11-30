// Signing in, registering (with an organisation of one's own, or by an invitation's link), the guards and signing out, through the real pages and router against a faked API.
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { apiUser } from "./support/users.mjs";

const w = useDom('<main id="app"></main>', { url: "http://app.test/login" });
const api = useFakeApi();
let signedIn = false;
let user = apiUser();

api.get("/api/user", () => signedIn ? { json: user } : { status: 401, json: { message: "Unauthenticated." } });
api.get("/api/user/notifications", () => ({ json: { notifications: [], total: 0, unread: 0, page: 1, page_size: 25 } }));
api.post("/api/login", body => body.password == "password" ? (signedIn = true, { json: user }) : { status: 422, json: { message: "Wrong email or password.", errors: { email: ["Wrong email or password."] } } });
api.post("/api/logout", () => (signedIn = false, { status: 204 }));
api.post("/api/register", body => body.email == "taken@example.test"
  ? { status: 422, json: { message: "An account with this email already exists.", errors: { email: ["An account with this email already exists."] } } }
  : (signedIn = true, user = body.invitation
    ? apiUser({ name: body.name, email: "yaw@example.test", verified: true, current_organisation_id: 2, organisations: [{ id: 2, name: "Bakery", role: "member" }] })
    : apiUser({ name: body.name, email: body.email, verified: false, current_organisation_id: 3, organisations: [{ id: 3, name: body.organisation, role: "owner" }] }), { status: 201, json: user }));
api.get("/api/invitations/abc", () => ({ json: { email: "yaw@example.test", role: "member", organisation: "Bakery", invited_by: "Esi", expired: false } }));

const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let session;
const Probe = { setup() { session = useSession(); return {}; }, template: `<i></i>` };
const events = createEvents();

w.sessionStorage.clear();
createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(events).use(router).mount("#app");
events.on("signedOut", () => void router.replace({ name: "login" }));
await router.isReady();

const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = s => $(s)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const type = (id, value) => { const input = $(id); input.value = value; input.dispatchEvent(new w.Event("input")); };
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const button = label => [...root.querySelectorAll("button")].find(b => b.textContent.trim() == label);
const go = async path => { await router.push(path); await settle(); };
const wait = async () => { await new Promise(resolve => setTimeout(resolve, 30)); await settle(); };

await settle();
check("signed out: the sign-in page, and a signed-in page goes to it", w.location.pathname == "/login" && /^Sign in to /.test(text("h1")) && (await go("/"), w.location.pathname == "/login"));

type("#login-email", "ama@example.test"); type("#login-password", "wrong");
click(button("Sign in")); await wait();
check("a wrong password: told so, and still on the sign-in page", w.location.pathname == "/login" && document.body.textContent.includes("Wrong email or password."));
type("#login-password", "password");
click(button("Sign in")); await wait();
check("the right one: signed in, on the home page, in Acme", w.location.pathname == "/" && /Welcome, Ama Owusu/.test(text("h1")) && /Acme/.test(text(".topbar") ?? ""));
click(button("Sign out")); await wait();
check("signing out lands on the sign-in page, the user gone", session.user === null && w.location.pathname == "/login");

// Registering: an organisation of one's own.
await go("/register");
check("the register page asks for an organisation too", ["#register-name", "#register-email", "#register-organisation", "#register-password", "#register-confirm"].every(id => $(id)));
click(button("Create account")); await settle();
check("empty: it says what's wrong, the organisation's name too, and sends nothing", text("#register-organisation-error") != null && api.calls.every(call => call.path != "/api/register"));
type("#register-name", "Kofi Boateng"); type("#register-email", "kofi@example.test"); type("#register-organisation", "Kofi's Shop"); type("#register-password", "longenough"); type("#register-confirm", "longenough");
click(button("Create account")); await wait();
const made = api.calls.find(call => call.path == "/api/register");
check("registered: sent with the organisation, signed in, working in it as its owner, and the banner asks to confirm the email", made?.body.organisation == "Kofi's Shop" && !made.body.invitation && /working in Kofi's Shop as owner/.test(text("main") ?? "") && /Confirm your email/.test(text(".banner") ?? ""));

// Joining by an invitation's link.
click(button("Sign out")); await wait();
await go("/register?invite=abc");
await wait();
check("an invitation's link: who invited them, to what, the email fixed and no organisation asked for", /To join Bakery as a member, as Esi invited you/.test(text(".lead") ?? "") && text(".fixed-value") == "yaw@example.test" && !$("#register-organisation"));
type("#register-name", "Yaw Asante"); type("#register-password", "longenough"); type("#register-confirm", "longenough");
click(button("Create account")); await wait();
const joined = api.calls.filter(call => call.path == "/api/register").at(-1);
check("registered by it: the invitation's token sent, not an organisation; they work in the one they joined, as a member", joined.body.invitation == "abc" && !joined.body.organisation && /working in Bakery as member/.test(text("main") ?? ""));

// The guard for someone in none.
user = apiUser({ current_organisation_id: null, organisations: [] });
await session.load();
await go("/profile");
check("someone in no organisation is sent to the page for it", w.location.pathname == "/no-organisation");
