// The profile page: the details and the password, through the real page against a faked API — a new name applies at once; a new email waits for its link, with Resend and Cancel; the API's words about a
// field show on it; a password is checked before it's sent, and the API has the last word.
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { apiUser, acme } from "./support/users.mjs";

const w = useDom('<main id="app"></main>', { url: "http://app.test/profile" });
const api = useFakeApi();
let user = apiUser({ organisations: [acme, { id: 2, name: "Bakery", role: "member" }] });

api.get("/api/user", () => ({ json: user }));
api.get("/api/user/notifications", () => ({ json: { notifications: [], total: 0, unread: 0, page: 1, page_size: 25 } }));
api.delete("/api/organisations/2/membership", () => (user = apiUser({ ...user, organisations: [user.organisations[0]] }), { json: user }));
api.patch("/api/user", body => body.email == "taken@example.test"
  ? { status: 422, json: { message: "Another account uses this email.", errors: { email: ["Another account uses this email."] } } }
  : (user = apiUser({ name: body.name, pending_email: body.email == user.email ? null : body.email }), { json: user }));
api.post("/api/user/email/resend", () => ({ status: 204 }));
api.delete("/api/user/email/pending", () => (user = apiUser({ ...user, pending_email: null }), { json: user }));
api.put("/api/user/password", body => body.current_password == "password" ? { status: 204 } : { status: 422, json: { message: "That isn't your current password.", errors: { current_password: ["That isn't your current password."] } } });

const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let session;
const Probe = { setup() { session = useSession(); return {}; }, template: `<i></i>` };

createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await session.load();
await router.isReady();
await router.push("/profile");
await settle();

const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = s => $(s)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const type = (id, value) => { const input = $(id); input.value = value; input.dispatchEvent(new w.Event("input")); };
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const button = label => [...root.querySelectorAll("button")].find(b => b.textContent.trim() == label);
const wait = async () => { await new Promise(resolve => setTimeout(resolve, 30)); await settle(); };

check("the profile: their name and email in the form, Save changes off until something changes", $("#profile-name").value == "Ama Owusu" && $("#profile-email").value == "ama@example.test" && button("Save changes").disabled);

type("#profile-name", "Ama Owusu-Boateng");
click(button("Save changes")); await wait();
check("a new name applies at once: the API's asked, the top bar follows, Saved.", api.calls.some(call => call.method == "PATCH" && call.body.name == "Ama Owusu-Boateng" && call.body.email == "ama@example.test") && /Ama Owusu-Boateng/.test(text(".topbar") ?? "") && /Saved\./.test(text(".saved") ?? ""));

type("#profile-email", "NEW@example.test");
click(button("Save changes")); await wait();
check("a new email waits for its link: said so, with Resend and Cancel; the old one still signs in", /We sent a link to new@example\.test/.test(text(".pending") ?? "") && button("Resend the link") && button("Cancel the change") && session.user.email == "ama@example.test");
click(button("Resend the link")); await wait();
check("Resend asks the API", api.calls.some(call => call.path == "/api/user/email/resend"));
click(button("Cancel the change")); await wait();
check("Cancel gives it up: nothing's waiting", !$(".pending") && api.calls.some(call => call.method == "DELETE" && call.path == "/api/user/email/pending"));

type("#profile-email", "taken@example.test");
click(button("Save changes")); await wait();
check("an email another account has: the API's words, on the email", text("#profile-email-error") == "Another account uses this email.");

type("#profile-current", "wrong"); type("#profile-password", "short"); type("#profile-confirm", "other");
click(button("Change password")); await settle();
check("a password is checked first: too short and unconfirmed, nothing sent", /at least 8/.test(text("#profile-password-error") ?? "") && /don't match/.test(text("#profile-confirm-error") ?? "") && api.calls.every(call => call.method != "PUT"));
type("#profile-password", "a long new password"); type("#profile-confirm", "a long new password");
click(button("Change password")); await wait();
check("the API has the last word: a wrong current password is said on its field", text("#profile-current-error") == "That isn't your current password.");
type("#profile-current", "password");
click(button("Change password")); await wait();
check("the right one: Password changed., the fields empty", /Password changed\./.test(document.body.textContent) && $("#profile-current").value == "");

// The organisations they belong to, and leaving one.
user = apiUser({ organisations: [acme, { id: 2, name: "Bakery", role: "member" }] });
await session.load();
await settle();
check("their organisations: each with their role, the one they work in marked, Leave for the ones they don't own", /Acme/.test(text("[aria-labelledby=organisations-title]") ?? "") && /Current/.test(text("[aria-labelledby=organisations-title]") ?? "") && /You own it/.test(text("[aria-labelledby=organisations-title]") ?? "") && button("Leave"));
click(button("Leave")); await settle();
click([...document.querySelectorAll("dialog button")].find(b => b.textContent.trim() == "Leave")); await wait();
check("Leave asks first, then the API; the organisation's gone from the list", api.calls.some(call => call.method == "DELETE" && call.path == "/api/organisations/2/membership") && !/Bakery/.test(text("[aria-labelledby=organisations-title]") ?? ""));
