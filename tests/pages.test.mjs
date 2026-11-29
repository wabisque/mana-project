import { invalid, useFakeApi } from "./support/api.mjs";
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/register" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;

// The calls on Ledger's real API, answered as hex-project answers them.
const api = useFakeApi();
api.post("/api/forgot-password", ({ email }) => email.includes("@") ? { status: email == "down@ledger.test" ? 500 : 204 } : invalid("email", "The email field must be a valid email address."));
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const events = createEvents();
createApp(App).use(createStores()).use(events).use(router).mount("#app");
events.on("signedOut", () => void router.replace("/login"));
await router.isReady();
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const h1 = () => $("h1")?.textContent;
const text = s => $(s)?.textContent.trim();
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const link = t => [...root.querySelectorAll("a")].find(a => a.textContent.trim() == t);
const type = (id, value) => { const input = $(id); input.value = value; input.dispatchEvent(new w.Event("input")); };
const submit = () => $("form").dispatchEvent(new w.Event("submit", { cancelable: true }));
const err = id => text(`#${id}-error`);

// --- Create account
check("/register shows Create account", h1() == "Create your account" && w.location.pathname == "/register");
{
  const select = $("#register-currency");
  const options = [...select.querySelectorAll("option")].map(o => `${o.value}=${o.textContent}`).join(" | ");
  check("Currency: a select after Organization name, cedis chosen, five currencies with their symbols", select.tagName == "SELECT" && select.value == "GHS" && options == "GHS=Ghanaian cedi (GH₵) | NGN=Nigerian naira (₦) | USD=US dollar ($) | EUR=Euro (€) | GBP=Pound sterling (£)" && select.closest(".field").previousElementSibling.querySelector("#register-organization") != null, `${select.value} ${options}`);
  check("…its hint says what it's for and that it sticks, and is described", text("#register-currency-hint") == "Every amount in Ledger is shown in this currency. It can't change once you've recorded a transaction." && select.getAttribute("aria-describedby") == "register-currency-hint register-currency-error" && $('label[for="register-currency"]')?.textContent == "Currency");
}
check("the password hint shows and is described", text("#register-password-hint") == "At least 8 characters." && $("#register-password").getAttribute("aria-describedby") == "register-password-hint register-password-error");
const terms = link("Terms of Service");
check("terms and privacy links open in a new tab", terms?.getAttribute("href") == "/terms" && terms?.getAttribute("target") == "_blank" && link("Privacy Policy")?.getAttribute("href") == "/privacy");
submit();
check("an empty form shows every field's error", err("register-name") == "Enter your full name." && err("register-email") == "Enter your email." && err("register-organization") == "Enter your organization's name." && err("register-password") == "Use at least 8 characters." && err("register-confirm") == "Enter your password again." && err("register-terms") == "Accept the terms to create an account.", root.querySelectorAll(".error").length);
type("#register-name", "Wesley Webb"); type("#register-email", "wes"); type("#register-organization", "Innova"); type("#register-password", "longenough"); type("#register-confirm", "different");
const box = $('input[name="terms"]'); box.checked = true; box.dispatchEvent(new w.Event("change"));
submit();
check("a bad email and mismatched passwords say so; the rest clear", err("register-email") == "Enter an email like name@company.com." && err("register-confirm") == "The passwords don't match." && !$("#register-name-error") && !$("#register-terms-error"), [...root.querySelectorAll(".error")].map(e => e.textContent).join(" | "));
type("#register-email", "taken@ledger.test"); type("#register-confirm", "longenough");
submit();
check("submitting shows the busy state", text("button.btn") == "Creating account…");
await settle();
check("the server's answer shows on its field", err("register-email") == "An account with this email already exists." && w.location.pathname == "/register");
type("#register-email", "wes@ledger.test");
{ const select = $("#register-currency"); select.value = "NGN"; select.dispatchEvent(new w.Event("change")); }
submit(); await settle();
check("the organization's currency is the one chosen", JSON.parse(w.sessionStorage.getItem("mana:session") ?? "{}")._user?.organizations?.[0]?.currency == "NGN", w.sessionStorage.getItem("mana:session"));
check("registering signs in and lands on /, showing name and organization", w.location.pathname == "/" && text(".topbar .user-name") == "Wesley Webb" && text(".topbar .switcher-button span") == "Innova", `${w.location.pathname} ${text(".topbar .user")}`);
await router.push("/terms");
check("/terms is open to a signed-in user, titled from the route", h1() == "Terms of Service");
await router.push("/");
click([...root.querySelectorAll("button")].find(b => b.textContent.trim() == "Sign out")); await wait(60);
check("Sign out lands on /login", w.location.pathname == "/login");

// --- Forgot password
const forgot = link("Forgot password?");
check("Forgot password? is a real link now", forgot?.getAttribute("href") == "/forgot-password" && forgot.classList.contains("link"));
click(forgot); await wait(60);
check("it opens /forgot-password", w.location.pathname == "/forgot-password" && h1() == "Reset your password");
submit();
check("an empty email says so", err("forgot-email") == "Enter your email.");
type("#forgot-email", "wes"); submit(); await wait(60); await settle();
check("an email the API turns down: its message under the field", err("forgot-email") == "The email field must be a valid email address." && $("form") && api.calls.at(-1)?.path == "/api/forgot-password");
check("…the API's CSRF token asked for first of all, then sent back as X-XSRF-TOKEN (H17)", api.calls[0]?.path == "/api/csrf-cookie" && api.calls.slice(1).every(call => call.method == "GET" || call.xsrf == "token-1") && document.cookie.includes("XSRF-TOKEN=token-1"), JSON.stringify(api.calls));
check("registering asked the API, in its words: organisation, the password confirmed, the terms agreed to (H23)", JSON.stringify(api.calls.find(call => call.path == "/api/register" && call.body.email == "wes@ledger.test")?.body) == '{"name":"Wesley Webb","email":"wes@ledger.test","organisation":"Innova","currency":"NGN","password":"longenough","password_confirmation":"longenough","terms":true}' && api.calls.some(call => call.path == "/api/logout"));
type("#forgot-email", "down@ledger.test"); submit(); await wait(60); await settle();
check("…the API failing otherwise: a toast, the form still there", document.querySelector(".toasts")?.textContent.includes("Couldn't send the link") && $("form"));
type("#forgot-email", "wes@ledger.test"); submit(); await wait(60); await settle();
check("then it says a link was sent, without saying whether the account exists", text(".notice")?.replace(/\s+/g, " ") == "If an account exists for wes@ledger.test, we've sent it a link to set a new password." && !$("form"));
check("…asked of Ledger's API: POST /api/forgot-password with the email, as JSON", JSON.stringify(api.calls.at(-1)) == '{"method":"POST","path":"/api/forgot-password","body":{"email":"wes@ledger.test"},"xsrf":"token-1"}');
check("…the token asked for once, while the cookie has it", api.calls.filter(call => call.path == "/api/csrf-cookie").length == 1);
api.expireToken();
await router.push("/login"); await router.push("/forgot-password"); await wait(60);
type("#forgot-email", "wes@ledger.test"); submit(); await wait(150); await settle();
check("a 419, the session having expired: a new token asked for, and the request tried once more", api.calls.slice(-3).map(call => `${call.method} ${call.path} ${call.xsrf ?? ""}`.trim()).join() == "POST /api/forgot-password token-1,GET /api/csrf-cookie,POST /api/forgot-password token-2" && text(".notice")?.includes("wes@ledger.test"), JSON.stringify(api.calls.slice(-3)));
click(link("Back to sign in")); await wait(60);
check("Back to sign in", w.location.pathname == "/login");

// --- Reset password
await router.push("/reset-password");
check("without a token it points to a new link", text(".alert")?.includes("needs the link from your reset email") && link("Ask for a new link")?.getAttribute("href") == "/forgot-password" && !$("form"));
await router.push("/reset-password?token=abc123");
check("…nor without the link's email", text(".alert")?.includes("needs the link from your reset email") && !$("form"));
await router.push("/reset-password?token=expired&email=wes%40ledger.test");
type("#reset-password", "short"); type("#reset-confirm", "short"); submit();
check("the page checks the length", err("reset-password") == "Use at least 8 characters.");
type("#reset-password", "newpassword"); type("#reset-confirm", "newpasswerd"); submit();
check("…and that both match", err("reset-confirm") == "The passwords don't match." && !$("#reset-password-error"));
type("#reset-confirm", "newpassword"); submit(); await settle();
const toast = () => document.querySelector("body > .toasts .toast");
check("an expired token shows the server's answer in a toast, with a way to a new link", toast()?.textContent.includes("This reset link has expired.") && toast()?.querySelector("a")?.getAttribute("href") == "/forgot-password" && !$(".alert"), document.querySelector(".toasts")?.innerHTML);
type("#reset-password", "newpassword"); type("#reset-confirm", "newpassword"); submit();
check("trying again clears it", !toast());
await settle();
check("…and a second failure shows a fresh one", document.querySelectorAll(".toasts .toast").length == 1);
toast().querySelector("button").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
check("× dismisses it", !toast());
type("#reset-password", "newpassword"); type("#reset-confirm", "newpassword"); submit(); await settle();
toast().querySelector("a").dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); await wait(60);
check("its action leads on, and moving page clears it", w.location.pathname == "/forgot-password" && !toast());
await router.push("/reset-password?token=abc123&email=wes%40ledger.test");
type("#reset-password", "newpassword"); type("#reset-confirm", "newpassword"); submit(); await settle();
check("…asked of the API with the link's token and email, and the password confirmed", JSON.stringify(api.calls.at(-1)?.body) == '{"token":"abc123","email":"wes@ledger.test","password":"newpassword","password_confirmation":"newpassword"}', JSON.stringify(api.calls.at(-1)));
check("a good token changes it, and offers sign in", text(".notice") == "Your password has been changed." && link("Sign in with your new password")?.getAttribute("href") == "/login");
await router.push("/privacy");
check("/privacy is open signed out too", h1() == "Privacy Policy");
check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
