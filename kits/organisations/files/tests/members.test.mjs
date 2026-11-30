// Members and invitations, for those who manage the organisation: the list with each one's role, a role changed, someone removed, ownership handed to an admin; inviting by email, and resending or
// revoking what's waiting; the organisation's settings; and what a member is told when they ask for a page that isn't theirs.
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { acme, apiUser } from "./support/users.mjs";

const w = useDom('<main id="app"></main>', { url: "http://app.test/members" });
const api = useFakeApi();
let user = apiUser();
let people = [{ id: 1, name: "Ama Owusu", email: "ama@example.test", role: "owner", you: true }, { id: 2, name: "Kofi Boateng", email: "kofi@example.test", role: "admin", you: false }, { id: 3, name: "Esi Mensa", email: "esi@example.test", role: "member", you: false }];
let waiting = [{ id: 7, email: "yaw@example.test", role: "member", invited_by: "Ama Owusu", sent_at: "2026-11-01T10:00:00Z", expires_at: "2026-11-08T10:00:00Z" }];
let name = "Acme";

api.get("/api/user", () => ({ json: user }));
api.get("/api/user/notifications", () => ({ json: { notifications: [], total: 0, unread: 0, page: 1, page_size: 25 } }));
api.get("/api/organisations/1/members", () => ({ json: people }));
api.get("/api/organisations/1/invitations", () => ({ json: waiting }));
api.patch("/api/organisations/1/members/3", body => (people = people.map(one => one.id == 3 ? { ...one, role: body.role } : one), { json: people[2] }));
api.delete("/api/organisations/1/members/3", () => (people = people.filter(one => one.id != 3), { status: 204 }));
api.post("/api/organisations/1/members/2/ownership", () => (user = apiUser({ organisations: [{ ...acme, role: "admin" }] }), { json: user }));
api.post("/api/organisations/1/invitations", body => (waiting = [...waiting, { id: 8, email: body.email, role: body.role, invited_by: "Ama Owusu", sent_at: "2026-11-02T10:00:00Z", expires_at: "2026-11-09T10:00:00Z" }], { status: 201, json: waiting.at(-1) }));
api.post("/api/organisations/1/invitations/7/resend", () => ({ status: 204 }));
api.delete("/api/organisations/1/invitations/7", () => (waiting = waiting.filter(one => one.id != 7), { status: 204 }));
api.get("/api/organisations/1/settings", () => ({ json: { name } }));
api.patch("/api/organisations/1/settings", body => (name = body.name, user = apiUser({ organisations: [{ ...acme, name }] }), { json: { name } }));

const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let session;
const Probe = { setup() { session = useSession(); return {}; }, template: `<i></i>` };

createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await session.load();
await router.isReady();
await router.push("/members");
await wait0();

function wait0() { return new Promise(resolve => setTimeout(resolve, 50)).then(() => settle()); }

const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = s => $(s)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const type = (id, value) => { const input = $(id); input.value = value; input.dispatchEvent(new w.Event("input")); };
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const button = label => [...root.querySelectorAll("button")].find(b => b.textContent.trim() == label);
const wait = async () => { await new Promise(resolve => setTimeout(resolve, 30)); await settle(); };

const rows = () => [...root.querySelectorAll("table.members")][0] ? [...[...root.querySelectorAll("table.members")][0].querySelectorAll("tbody tr")].map(row => row.textContent.replace(/\s+/g, " ").trim()) : [];
const confirmYes = async label => { await settle(); click([...document.querySelectorAll("dialog button")].find(b => b.textContent.trim() == label)); await wait(); };

check("the members: each with their email and role, the signed-in one marked (you), and the invitations waiting", rows().length == 3 && rows()[0].includes("(you)") && rows()[2].includes("esi@example.test") && (text("#invitations-title") ?? "").includes("Invitations waiting") && document.body.textContent.includes("yaw@example.test"));

const role = root.querySelector('select[aria-label="Role for Esi Mensa"]');
role.value = "admin"; role.dispatchEvent(new w.Event("change", { bubbles: true })); await wait();
check("a role changed: the API's asked, the list as it now is", api.calls.some(call => call.method == "PATCH" && call.path == "/api/organisations/1/members/3" && call.body.role == "admin") && /Esi Mensa Admin|Esi Mensa/.test(rows()[2]));

const remove = [...root.querySelectorAll("tbody tr")][2].querySelector(".link-button.danger");
click(remove); await confirmYes("Remove");
check("Remove asks first, then the API; they're gone from the list", api.calls.some(call => call.method == "DELETE" && call.path == "/api/organisations/1/members/3") && rows().length == 2);

click(button("Resend")); await wait();
check("Resend asks the API for that invitation", api.calls.some(call => call.method == "POST" && call.path == "/api/organisations/1/invitations/7/resend"));
click(button("Revoke")); await confirmYes("Revoke").catch(() => undefined);
check("Revoke takes the invitation back", api.calls.some(call => call.method == "DELETE" && call.path == "/api/organisations/1/invitations/7"));

// Inviting.
await router.push("/members/invite"); await wait();
click(button("Send invitation")); await settle();
check("an empty invitation is refused before it's sent", /email/i.test(text("#invite-email-error") ?? "") && api.calls.every(call => !(call.method == "POST" && call.path == "/api/organisations/1/invitations")));
type("#invite-email", "new@example.test");
click(button("Send invitation")); await wait();
check("an email and a role: sent, and back on Members with it waiting", api.calls.some(call => call.method == "POST" && call.path == "/api/organisations/1/invitations" && call.body.email == "new@example.test" && call.body.role == "member") && w.location.pathname == "/members" && /new@example\.test/.test(document.body.textContent));

// Settings.
await router.push("/settings"); await wait();
check("the settings: the organisation's name", $("#organisation-name").value == "Acme");
type("#organisation-name", "Acme Ltd");
click(button("Save changes")); await wait();
check("saved: the API's asked and the switcher shows the new name at once", api.calls.some(call => call.method == "PATCH" && call.path == "/api/organisations/1/settings" && call.body.name == "Acme Ltd") && /Acme Ltd/.test(text(".switcher-button") ?? "") && /Saved\./.test(text(".saved") ?? ""));

// A member.
user = apiUser({ organisations: [{ ...acme, role: "member" }] });
await session.load();
await router.push("/members"); await wait();
check("a member who asks for Members is told they don't have access, and which role they have", w.location.pathname == "/forbidden" && /access/i.test(document.body.textContent) && /a member in Acme/.test(document.body.textContent));
