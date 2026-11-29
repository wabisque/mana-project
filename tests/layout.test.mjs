import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

// The books are the API's: answered by the fake, through the stub's logic.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const tick = () => new Promise(r => setTimeout(r, 10));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
w.sessionStorage.setItem("mana:session", JSON.stringify({ _user: { email: "ama@mensah.test", name: "Ama Mensah", verified: true, pendingEmail: null, organizationId: 1, organizations: [{ id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "owner" }] }, _bannerHidden: false }));
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
createApp(App).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const links = () => [...root.querySelectorAll("nav.nav a")];
const active = () => links().filter(a => a.classList.contains("router-link-active")).map(a => a.textContent.trim()).join();
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const menu = root.querySelector("button.menu");
const nav = root.querySelector("nav.nav");
check("signed in, / shows the layout: top bar, sidebar, the page beside it", root.querySelector(".topbar .user-name")?.textContent == "Ama Mensah" && nav?.getAttribute("aria-label") == "Main" && root.querySelector(".body > .content > .page-head h1")?.textContent == "Dashboard", root.innerHTML.slice(0, 300));
check("the sidebar links go by route name", links().map(a => a.getAttribute("href")).join() == "/,/accounts,/transactions,/sales,/purchases,/contacts,/reports,/settings", links().map(a => a.getAttribute("href")).join());
check("on /, Dashboard is the current section", active() == "Dashboard" && links()[0].getAttribute("aria-current") == "page");
check("the Menu button says the drawer is closed", menu?.getAttribute("aria-expanded") == "false" && menu.getAttribute("aria-controls") == "nav" && !nav.classList.contains("open"));
click(menu);
check("Menu opens the drawer", menu.getAttribute("aria-expanded") == "true" && nav.classList.contains("open"));
const topbar = root.querySelector(".topbar");
click(links()[1]); await tick(); await new Promise(r => setTimeout(r, 60));
check("a sidebar link swaps the page, keeping the frame", w.location.pathname == "/accounts" && root.querySelector(".content h1")?.textContent == "Accounts" && root.querySelector(".topbar") === topbar);
check("…marks the new section", active() == "Accounts");
check("…and closes the drawer", menu.getAttribute("aria-expanded") == "false" && !nav.classList.contains("open"));
await router.push({ name: "reports" }); await settle();
check("Reports opens profit and loss, its first report, under it in the sidebar", w.location.pathname == "/reports/profit-and-loss" && root.querySelector(".content h1")?.textContent == "Profit and loss" && active().startsWith("Reports"), active());
check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
