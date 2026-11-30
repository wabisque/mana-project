// What the app has told the user: the bell in the frame shows how many are unread, links to the page that lists them newest first, and the page marks one read or all, and deletes.
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { apiUser } from "./support/users.mjs";

const w = useDom('<main id="app"></main>', { url: "http://app.test/notifications" });
const api = useFakeApi();
let list = [
  { id: "a1", type: "InviteeJoined", data: { message: "Yaw Asante accepted your invitation and joined Acme as a member." }, readAt: null, createdAt: "2026-11-02T10:00:00Z" },
  { id: "a2", type: "RemovedFromOrganisation", data: { message: "Ama removed you from Bakery." }, readAt: "2026-11-01T09:00:00Z", createdAt: "2026-11-01T08:00:00Z" },
];
const page = () => ({ notifications: list, total: list.length, unread: list.filter(one => one.readAt === null).length, page: 1, page_size: 25 });

api.get("/api/user", () => ({ json: apiUser() }));
api.get("/api/user/notifications", () => ({ json: page() }));
api.post("/api/user/notifications/a1/read", () => (list = list.map(one => one.id == "a1" ? { ...one, readAt: "2026-11-02T11:00:00Z" } : one), { status: 204 }));
api.post("/api/user/notifications/read", () => (list = list.map(one => ({ ...one, readAt: one.readAt ?? "x" })), { status: 204 }));
api.delete("/api/user/notifications/a2", () => (list = list.filter(one => one.id != "a2"), { status: 204 }));

const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let session;
const Probe = { setup() { session = useSession(); return {}; }, template: `<i></i>` };

createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await session.load();
await router.isReady();
await router.push("/notifications");
await new Promise(resolve => setTimeout(resolve, 50));
await settle();

const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = s => $(s)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const type = (id, value) => { const input = $(id); input.value = value; input.dispatchEvent(new w.Event("input")); };
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const button = label => [...root.querySelectorAll("button")].find(b => b.textContent.trim() == label);
const wait = async () => { await new Promise(resolve => setTimeout(resolve, 30)); await settle(); };

check("the bell: one unread, and a link to the page", $(".bell .badge")?.textContent.trim() == "1" && /unread|notification/i.test($(".bell").getAttribute("aria-label") ?? ""));
check("the page lists them, newest first, what each says, the unread marked", /Notifications/.test(text("h1") ?? "") && [...root.querySelectorAll(".notices li")].length == 2 && /Yaw Asante accepted/.test(text(".notices li:first-child") ?? "") && root.querySelector(".notices li.unread"));
click([...root.querySelectorAll(".notices li button")].find(b => /Mark as read/.test(b.getAttribute("aria-label") ?? ""))); await wait();
check("Mark as read: the API's asked, nothing's unread, the bell's count goes", api.calls.some(call => call.path == "/api/user/notifications/a1/read") && !root.querySelector(".notices li.unread") && !$(".bell .badge"));
click([...root.querySelectorAll(".notices li button")].find(b => /Delete: Ama removed/.test(b.getAttribute("aria-label") ?? ""))); await wait();
check("Delete takes it away", api.calls.some(call => call.method == "DELETE" && call.path == "/api/user/notifications/a2") && root.querySelectorAll(".notices li").length == 1);
