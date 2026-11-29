import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/register" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
const api = useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
const { createApp, createEvents, createStores, createRouter } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: routes } = await import("@/router/routes");
const { useSession } = await import("@/stores/session");
const middleware = router => { router.middleware("auth", () => useSession().signedIn ? undefined : { name: "login" }); router.middleware("guest", () => useSession().signedIn ? { name: "dashboard" } : undefined); router.middleware("organization", () => undefined); router.middleware("without-organization", () => undefined); };
let mounts = 0;
async function load(url) {
  w.history.replaceState(null, "", url);
  const id = `app${++mounts}`; document.body.insertAdjacentHTML("beforeend", `<main id="${id}"></main>`);
  const router = createRouter({ routes }); middleware(router);
  const events = createEvents();
  createApp(App).use(createStores()).use(events).use(router).mount("#" + id);
  events.on("signedOut", () => void router.replace("/login"));
  await router.isReady();
  return { root: document.getElementById(id), router };
}
let { root, router } = await load("/register");
const $ = s => root.querySelector(s);
const text = s => $(s)?.textContent.replace(/\s+/g, " ").trim();
const button = t => [...root.querySelectorAll("button")].find(b => b.textContent.trim() == t);
const link = t => [...root.querySelectorAll("a")].find(a => a.textContent.trim() == t);
const type = (id, value) => { const input = $(id); input.value = value; input.dispatchEvent(new w.Event("input")); };
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));

type("#register-name", "Ama Mensah"); type("#register-email", "ama@mensah.test"); type("#register-organization", "Mensah & Sons"); type("#register-password", "longenough"); type("#register-confirm", "longenough");
const box = $('input[name="terms"]'); box.checked = true; box.dispatchEvent(new w.Event("change"));
$("form").dispatchEvent(new w.Event("submit", { cancelable: true })); await settle();
check("a new account lands on / with the banner under the top bar", w.location.pathname == "/" && text(".banner p") == "Confirm your email. We sent a link to ama@mensah.test." && $(".topbar + .banner") != null, text(".banner p"));
check("the page itself still shows, inside the layout", text(".content .page-head h1") == "Dashboard");
click(button("Resend link")); await settle();
check("Resend link sends, says so, and disables itself", text(".banner-actions .muted") == "Sent. Check your inbox." && button("Resend link").disabled);
click($(".close"));
check("× hides the banner", !$(".banner"));
({ root, router } = await load("/"));
check("a reload in the same tab keeps it hidden", w.location.pathname == "/" && !root.querySelector(".banner") && root.querySelector(".topbar") != null);
click([...root.querySelectorAll("button")].find(b => b.textContent.trim() == "Sign out")); await wait(60);
type("#login-email", "new.person@ledger.test"); type("#login-password", "password");
$("form").dispatchEvent(new w.Event("submit", { cancelable: true })); await settle();
check("the next sign-in (an unconfirmed account) brings it back", w.location.pathname == "/" && $(".banner") != null);
await router.push("/verify-email?id=1&hash=ab12&expires=1795420000&signature=abc123");
check("the link opens the confirm page, confirming at once", $("h1")?.textContent == "Confirm your email" && text(".lead") == "Confirming your email…");
await settle();
check("then it's confirmed (and the user read again)", text(".notice") == "Your email is confirmed.");
check("…the link's four values posted to the API, signed as they came (H22)", api.calls.some(call => call.method == "POST" && call.path == "/api/verify-email/1/ab12?expires=1795420000&signature=abc123") && api.calls.at(-1)?.path == "/api/user", JSON.stringify(api.calls.slice(-2)));
click(link("Continue to Ledger")); await wait(60);
check("Continue to Ledger: no banner any more", w.location.pathname == "/" && !$(".banner"));
click(button("Sign out")); await wait(60);
type("#login-email", "wes@ledger.test"); type("#login-password", "password");
$("form").dispatchEvent(new w.Event("submit", { cancelable: true })); await settle();
check("a confirmed account never sees the banner", w.location.pathname == "/" && !$(".banner"));
click(button("Sign out")); await wait(60);
await router.push("/verify-email?id=1&hash=ab12&expires=1&signature=expired"); await settle();
check("signed out, the page still opens; an expired link says so and points back", w.location.pathname == "/verify-email" && text(".alert")?.startsWith("This confirmation link has expired.") && link("Back to Ledger")?.getAttribute("href") == "/");
await router.push("/verify-email");
check("without the link's values it says it needs the link", text(".alert") == "This page needs the link from your confirmation email.");
await router.push("/verify-email?id=1&hash=ab12");
check("…nor with some of them", text(".alert") == "This page needs the link from your confirmation email.");
check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
