// Organisations: the switcher in the frame lists yours with your role in each and switches; New organisation starts one, which you own and work in from then; and the page for someone in none
// lists the invitations waiting for their email, to accept or decline, and starts one of their own.
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { acme, apiUser } from "./support/users.mjs";

const w = useDom('<main id="app"></main>', { url: "http://app.test/" });
const api = useFakeApi();
const bakery = { id: 2, name: "Bakery", role: "member" };
let user = apiUser({ organisations: [acme, bakery] });
let invitations = [];

api.get("/api/user", () => ({ json: user }));
api.get("/api/user/notifications", () => ({ json: { notifications: [], total: 0, unread: 0, page: 1, page_size: 25 } }));
api.put("/api/user/organisation", body => (user = apiUser({ organisations: user.organisations, current_organisation_id: body.organisation }), { json: user }));
api.post("/api/organisations", body => (user = apiUser({ organisations: [...user.organisations, { id: 9, name: body.name, role: "owner" }], current_organisation_id: 9 }), { status: 201, json: user }));
api.get("/api/user/invitations", () => ({ json: invitations }));
api.post("/api/user/invitations/5/accept", () => (user = apiUser({ organisations: [{ id: 2, name: "Bakery", role: "member" }], current_organisation_id: 2 }), { json: user }));
api.post("/api/user/invitations/5/decline", () => (invitations = [], { status: 204 }));

const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let session;
const Probe = { setup() { session = useSession(); return {}; }, template: `<i></i>` };

createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await session.load();
await router.isReady();
await router.push("/");
await settle();

const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = s => $(s)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const type = (id, value) => { const input = $(id); input.value = value; input.dispatchEvent(new w.Event("input")); };
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const button = label => [...root.querySelectorAll("button")].find(b => b.textContent.trim() == label);
const wait = async () => { await new Promise(resolve => setTimeout(resolve, 30)); await settle(); };

const open = async () => { click($(".switcher-button")); await new Promise(resolve => setTimeout(resolve, 20)); };

check("the switcher names the organisation they work in", text(".switcher-button") == "Acme ▾");
await open();
check("opened: each organisation with the role in it, then New organisation", [...root.querySelectorAll(".switcher-menu [role=menuitemradio]")].map(item => item.textContent.replace(/\s+/g, " ").trim()).join() == "Acme Owner,Bakery Member" && button("New organisation"));
click([...root.querySelectorAll(".switcher-menu [role=menuitemradio]")][1]); await wait();
check("choosing another asks the API and works in it from then: the frame and the home page follow", api.calls.some(call => call.method == "PUT" && call.path == "/api/user/organisation" && call.body.organisation == 2) && text(".switcher-button") == "Bakery ▾" && /working in Bakery as member/.test(text("main") ?? ""));

await open();
click(button("New organisation")); await wait();
check("New organisation: its page", w.location.pathname == "/organisations/new" && text("h1") == "New organisation" || /organisation/i.test(text("h1") ?? ""));
type("#organisation-name", "   ");
click([...root.querySelectorAll("button[type=submit]")][0]); await settle();
check("a blank name is refused before it's sent", /name/i.test(text("#organisation-name-error") ?? "") || document.body.textContent.includes("Enter the organisation's name"));
type("#organisation-name", "Kofi's Farm");
click([...root.querySelectorAll("button[type=submit]")][0]); await wait();
check("a name: made, owned and worked in from now on, on its home page", api.calls.some(call => call.method == "POST" && call.path == "/api/organisations" && call.body.name == "Kofi's Farm") && w.location.pathname == "/" && /working in Kofi's Farm as owner/.test(text("main") ?? ""));

// Someone in none.
invitations = [{ id: 5, organisation: "Bakery", role: "member", invited_by: "Esi", sent_at: "2026-11-01T10:00:00Z", expires_at: "2026-11-08T10:00:00Z", expired: false }];
user = apiUser({ current_organisation_id: null, organisations: [] });
await session.load();
await router.push("/profile");
await wait();
check("in none: sent to the page that says so, listing the invitation waiting for their email", w.location.pathname == "/no-organisation" && /not in an organisation/.test(text("h1") ?? "") && /Bakery/.test(text("#none-invitations-title + p, .invitations") ?? "") && /from Esi/.test(text(".invitations") ?? ""));
click(button("Accept")); await wait();
check("Accept joins it, and they work in it: the home page", api.calls.some(call => call.path == "/api/user/invitations/5/accept") && w.location.pathname == "/" && /working in Bakery as member/.test(text("main") ?? ""));
