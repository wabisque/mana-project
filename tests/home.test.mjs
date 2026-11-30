// The bare starter: the home page at /, and the page for an address with no page, shown through the real router and root component.
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

useDom('<main id="app"></main>', { url: "http://app.test/" });
useFakeApi();

const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");

createApp(App).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
await settle();

const root = document.getElementById("app");
const text = selector => root.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() ?? null;

check("the home page: its heading", text("h1") == "Mana Starter" && /src\/views\/Home\.mana/.test(text("main") ?? ""));

await router.push("/nowhere/at/all");
await settle();
check("an address with no page: not found, with the way back", text("h1") == "Page not found" && root.querySelector("a[href='/']") !== null);

await router.push("/");
await settle();
check("…and back at the home page", text("h1") == "Mana Starter");
