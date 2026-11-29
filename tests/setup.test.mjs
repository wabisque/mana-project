import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
const api = await import("./support/stub.ts");
const { default: ApiError } = await import("@/api/ApiError");

// The stub: who's new
const registered = await api.register({ email: "ama@mensah.test", name: "Ama Mensah", organization: "Mensah & Sons Trading", currency: "NGN", password: "password1" });
check("registering keeps the currency chosen, on the user's organization, which they own", registered.organizations.length == 1 && registered.organizations[0].currency == "NGN" && registered.organizations[0].role == "owner" && registered.organizations[0].name == "Mensah & Sons Trading" && registered.organizationId == registered.organizations[0].id);
let data = await api.dashboard("month");
check("after registering, the organization has nothing recorded, in its currency", data.currency == "NGN" && data.entryCount === 0 && data.recent.length === 0 && !data.chartReviewed && data.figures.income.change === null);
await api.signIn("wes@ledger.test", "password");
data = await api.dashboard("month");
check("an established account's organization has its figures, in cedis", data.entryCount > 0 && data.currency == "GHS");
await api.signIn("new@ledger.test", "password");
check("an account whose email starts with 'new' is new too", (await api.dashboard("year")).entryCount === 0);
const savedOrg = () => JSON.parse(w.sessionStorage.getItem("ledger:stub-world") ?? "null")?.organizations?.[0];
check("the stub remembers it for a reload, in sessionStorage", savedOrg()?.isNew === true && savedOrg()?.currency == "GHS" && savedOrg()?.chartReviewed === false, w.sessionStorage.getItem("ledger:stub-world"));
await api.register({ email: "taken@ledger.test", name: "x", organization: "y", currency: "USD", password: "password1" }).catch(() => {});
check("a failed registration doesn't change it", savedOrg()?.isNew === true && savedOrg()?.currency == "GHS");
const unknown = await api.register({ email: "a@b.test", name: "x", organization: "y", currency: "XYZ", password: "password1" }).catch(error => error);
check("a currency that isn't offered is refused, on its field", unknown instanceof ApiError && unknown.field == "currency");

// The page
w.sessionStorage.setItem("mana:session", JSON.stringify({ _user: { email: "ama@mensah.test", name: "Ama Mensah", verified: false, pendingEmail: null, organizationId: 1, organizations: [{ id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "owner" }] }, _bannerHidden: false }));
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
const app = createApp(App).use(createStores()).use(createEvents()).use(router);
app.mount("#app");
await router.isReady();
await settle();
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const steps = () => [...root.querySelectorAll(".setup li")].map(li => `${li.classList.contains("done") ? "done" : "todo"} ${li.querySelector(".tick").textContent} ${li.querySelector(".step").textContent.replace(/\s+/g, " ").trim()} ${li.querySelector("a")?.getAttribute("href") ?? "-"}`);
check("a new organization sees the checklist, named for it, instead of figures", $(".setup h2")?.textContent == "Get Ledger ready for Mensah & Sons Trading" && $(".setup > p")?.textContent == "Your figures will show here once there's something to count." && !$(".kpis") && !$(".chart") && !$(".recent"), $(".content")?.innerHTML.slice(0, 300));
check("four numbered steps; the email isn't confirmed yet; Review, Enter and Record go where they say", steps().join(" ; ") == "todo 1 Confirm your email (to do) - ; todo 2 Review your chart of accounts (started from a small-business template) (to do) /accounts ; todo 3 Enter your opening balances (if you're not starting from zero) (to do) /transactions/opening ; todo 4 Record your first transaction (to do) /transactions/new", steps().join(" ; "));
check("no period to choose; New journal entry stays", !$(".page-head .seg") && $(".page-head a.btn")?.getAttribute("href") == "/transactions/new");
check("the confirmation banner shows too", $(".banner") != null);
await app.runWithContext(() => useSession().verify("ok"));
check("confirming the email ticks the first step off", steps()[0] == "done ✓ Confirm your email (done) -" && !$(".banner"), steps()[0]);
check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
