// The home page, signed in: it greets the user by name and says where they work and as what; the frame offers Members and Settings to those who manage the organisation and not to a member; and an
// address with no page is said so.
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { apiUser } from "./support/users.mjs";

useDom('<main id="app"></main>', { url: "http://app.test/" });

const api = useFakeApi();
let user = apiUser();

api.get("/api/user", () => ({ json: user }));
api.get("/api/user/notifications", () => ({ json: { notifications: [], total: 0, unread: 0, page: 1, page_size: 25 } }));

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
const text = selector => root.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() ?? null;

check("the home page: a greeting, the organisation they work in and their role", text("h1") == "Welcome, Ama Owusu" && /working in Acme as owner/.test(text("main") ?? ""));
check("the owner's frame: the organisation switcher, Members and Settings, their name and Sign out", /Acme/.test(text(".topbar") ?? "") && /Members/.test(text(".nav") ?? "") && /Settings/.test(text(".nav") ?? "") && /Sign out/.test(text(".topbar") ?? ""));

user = apiUser({ organisations: [{ id: 1, name: "Acme", role: "member" }] });
await session.load();
await settle();
check("a member's frame has no Members or Settings", !root.querySelector(".nav"));

await router.push("/nowhere/at/all");
await settle();
check("an address with no page: not found, with the way back", text("h1") == "Page not found" && root.querySelector("a[href='/']") !== null);
