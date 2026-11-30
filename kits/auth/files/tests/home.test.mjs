// The home page, signed in: it greets the user by name; and an address with no page, said so. Signed out, the home page is the sign-in page (tests/auth.test.mjs).
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { apiUser } from "./support/users.mjs";

useDom('<main id="app"></main>', { url: "http://app.test/" });

const api = useFakeApi();

api.get("/api/user", () => ({ json: apiUser() }));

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

check("the home page, signed in: it greets them by name, in the frame with their name and Sign out", text("h1") == "Welcome, Ama Owusu" && /Ama Owusu/.test(text(".topbar") ?? "") && /Sign out/.test(text(".topbar") ?? ""));

await router.push("/nowhere/at/all");
await settle();
check("an address with no page: not found, with the way back", text("h1") == "Page not found" && root.querySelector("a[href='/']") !== null);

await router.push("/");
await settle();
check("…and back at the home page", text("h1") == "Welcome, Ama Owusu");
