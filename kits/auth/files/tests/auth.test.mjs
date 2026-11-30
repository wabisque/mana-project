// Signing in, registering, the guards and signing out, through the real pages and router against a faked API: the sign-in page asks the API and lands on the home page; a wrong password says so as a
// toast and stays; the register page checks what it can before asking, and shows the API's answer about a field on that field; a signed-out visit to a signed-in page goes to sign in; the
// confirmation banner shows for an unconfirmed email; forgot password says the same whether or not there's an account; signing out lands on the sign-in page.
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
api.post("/api/login", body => body.password == "password" ? (signedIn = true, { json: user }) : { status: 422, json: { message: "Wrong email or password.", errors: { email: ["Wrong email or password."] } } });
api.post("/api/logout", () => (signedIn = false, { status: 204 }));
api.post("/api/register", body => body.email == "taken@example.test"
  ? { status: 422, json: { message: "An account with this email already exists.", errors: { email: ["An account with this email already exists."] } } }
  : (signedIn = true, user = apiUser({ name: body.name, email: body.email, verified: false }), { status: 201, json: user }));
api.post("/api/forgot-password", () => ({ status: 204 }));
api.post("/api/email/verification-notification", () => ({ status: 204 }));

const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
const events = createEvents();
let session;
const Probe = { setup() { session = useSession(); return {}; }, template: `<i></i>` };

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
check("signed out, the sign-in page: its heading, the way to register and to reset a password", w.location.pathname == "/login" && /^Sign in to /.test(text("h1")) && [...root.querySelectorAll("a")].some(a => a.getAttribute("href") == "/register") && [...root.querySelectorAll("a")].some(a => a.getAttribute("href") == "/forgot-password"));

await go("/");
check("a signed-in page, signed out: it goes to sign in", w.location.pathname == "/login");

click(button("Sign in")); await settle();
check("empty: it asks for both and sends nothing", text("#login-email-error") != null && api.calls.every(call => call.path != "/api/login"));

type("#login-email", "ama@example.test"); type("#login-password", "wrong");
click(button("Sign in")); await wait();
check("a wrong password: told so, and still on the sign-in page", w.location.pathname == "/login" && document.body.textContent.includes("Wrong email or password."));

type("#login-password", "password");
click(button("Sign in")); await wait();
check("the right one: signed in, on the home page, greeted by name", w.location.pathname == "/" && /Welcome, Ama Owusu/.test(text("h1")) && api.calls.some(call => call.path == "/api/login"));
check("a signed-in user has no use for the sign-in page: it goes home", await (async () => { await go("/login"); return w.location.pathname == "/"; })());

click(button("Sign out")); await wait();
check("signing out: the API's asked, the user's gone, the sign-in page shows", api.calls.some(call => call.path == "/api/logout") && session.user === null && w.location.pathname == "/login");

// Registering.
await go("/register");
check("the register page: a name, an email, a password and its confirmation", ["#register-name", "#register-email", "#register-password", "#register-confirm"].every(id => $(id)));
click(button("Create account")); await settle();
check("empty: each field says what's wrong, and nothing's sent", text("#register-name-error") != null && text("#register-password-error") != null && api.calls.every(call => call.path != "/api/register"));
type("#register-name", "Kofi Boateng"); type("#register-email", "taken@example.test"); type("#register-password", "longenough"); type("#register-confirm", "different");
click(button("Create account")); await settle();
check("a password that isn't confirmed: said, on its field, before asking the API", /don't match/.test(text("#register-confirm-error") ?? "") && api.calls.every(call => call.path != "/api/register"));
type("#register-confirm", "longenough");
click(button("Create account")); await wait();
check("an email that has an account: the API's words, on the email", text("#register-email-error") == "An account with this email already exists." && w.location.pathname == "/register");
type("#register-email", "kofi@example.test");
click(button("Create account")); await wait();
const registered = api.calls.find(call => call.path == "/api/register" && call.body.email == "kofi@example.test");
check("registered: sent as the API takes it, signed in, on the home page", registered?.body.password_confirmation == "longenough" && registered.body.name == "Kofi Boateng" && w.location.pathname == "/" && /Welcome, Kofi Boateng/.test(text("h1")));
check("an unconfirmed email: the banner asks to confirm, and Resend link asks the API", /Confirm your email/.test(text(".banner") ?? "") && (click(button("Resend link")), await settle(), api.calls.some(call => call.path == "/api/email/verification-notification")));

// Forgot password.
click(button("Sign out")); await wait();
await go("/forgot-password");
type("#forgot-email", "nobody@example.test");
click(button("Send link")); await wait();
check("forgot password: the API's asked, and the page says the same whatever the email is", api.calls.some(call => call.path == "/api/forgot-password" && call.body.email == "nobody@example.test") && /we.ve sent it a link/.test(document.body.textContent));

// A page that isn't one.
await go("/nowhere/at/all");
check("an address with no page: not found, with the way back", /Page not found/.test(text("h1")));
