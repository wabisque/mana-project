import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { useProfileApi } from "./support/profile.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// What the app has told the user (H32): the bell in the top bar with how many are unread, kept current as they move about; the page of them,
// newest first, 25 to a page; reading one, reading all, deleting one; and the API module's reading of the API's answers.
const fake = useFakeApi();
useProfileApi(fake);
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 20;
const api = await import("@/api/notifications");
const { default: ApiError } = await import("@/api/ApiError");
const err = promise => promise.then(() => null, error => error);

// ---------- The API module ----------
fake.notifications.add("Yaw Asante accepted your invitation and joined Mensah & Sons Trading as an accountant.", { at: "2026-11-01T08:00:00.000Z" });
fake.notifications.add("Ama Mensah removed you from Old Trading.", { type: "RemovedFromOrganisation", read: true, at: "2026-11-02T08:00:00.000Z" });
const page = await api.notifications();
check("a page: newest first, each with what it was, its words, whether it's read and when it came; how many there are, how many unread", page.notifications.length == 2 && page.notifications[0].type == "RemovedFromOrganisation" && page.notifications[0].message == "Ama Mensah removed you from Old Trading." && page.notifications[0].readAt !== null && page.notifications[1].readAt === null && page.notifications[1].createdAt == "2026-11-01T08:00:00.000Z" && page.total == 2 && page.unread == 1 && page.page == 1 && page.pageSize == 25, JSON.stringify(page));
check("the unread alone; the unread count by a page of one", (await api.notifications({ unread: true })).notifications.length == 1 && await api.unreadCount() == 1 && fake.calls.at(-1).path == "/api/user/notifications?per_page=1");
fake.notifications.items[0].data = {};
check("one with no message of its own is shown by what it was", (await api.notifications()).notifications[0].message == "Removed From Organisation");
fake.notifications.items[0].data = { message: "Ama Mensah removed you from Old Trading." };
await api.markRead(fake.notifications.items[1].id);
check("marking one read; one that isn't there is the API's 404 in its words", fake.notifications.unread() == 0 && (await err(api.markRead("nope"))) instanceof ApiError && (await err(api.markRead("nope"))).status == 404);
fake.notifications.add("A new one");
await api.markAllRead();
check("marking all read", fake.notifications.unread() == 0 && fake.calls.at(-1).path == "/api/user/notifications/read" && fake.calls.at(-1).method == "POST");
await api.remove(fake.notifications.items[0].id);
check("deleting one", fake.notifications.items.length == 2 && fake.calls.at(-1).method == "DELETE");
fake.notifications.reset();

// ---------- The pages ----------
w.sessionStorage.clear();
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let sessionStore;
const Probe = { setup() { sessionStore = useSession(); return {}; }, template: `<i></i>` };
createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = el => el?.textContent.replace(/\s+/g, " ").trim() ?? null;
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const go = async path => { await router.push(path); await settle(); };
const bell = () => $(".topbar .bell");
const rows = () => [...root.querySelectorAll(".notices li")];
const buttonOf = (el, label) => [...el.querySelectorAll("button")].find(b => text(b).startsWith(label));

await sessionStore.signIn("ama@mensah.test", "password");
await go("/");
check("with nothing told them, the bell has no count", !!bell() && bell().getAttribute("aria-label") == "Notifications" && !bell().querySelector(".badge"), bell()?.outerHTML);

fake.notifications.add("Yaw Asante accepted your invitation and joined Mensah & Sons Trading as an accountant.");
await go("/accounts");
check("going to another page asks again: the bell counts what's unread, and its name says so", bell().getAttribute("aria-label") == "Notifications, 1 unread" && text(bell().querySelector(".badge")) == "1");
for(let index = 2; index <= 30; index++)
  fake.notifications.add(`Notice ${index}`, { read: index > 20 });
await go("/notifications");
check("the page: the bell links to it, 25 to a page, newest first, the pager says which", w.location.pathname == "/notifications" && text($("h1")) == "Notifications" && rows().length == 25 && text(rows()[0].querySelector("p")) == "Notice 30" && text($(".pager .muted")) == "1–25 of 30", `${rows().length} ${text($(".pager .muted"))}`);
check("…unread ones marked, with Mark as read; read ones without; every one with Delete", rows().filter(row => row.classList.contains("unread")).length == 15 && !!buttonOf(rows()[10], "Mark as read") && !buttonOf(rows()[0], "Mark as read") && rows().every(row => !!buttonOf(row, "Delete")) && text(rows()[14].querySelector(".when")).includes("2 Nov 2026"), rows().filter(row => row.classList.contains("unread")).length);
check("…the bell says how many in all are unread: 20 (the first, and 2 to 20)", text(bell().querySelector(".badge")) == "20", text(bell().querySelector(".badge")));
click($(".pager-buttons button:last-child")); await settle();
check("Next: the rest, in the URL", w.location.search == "?page=2" && rows().length == 5 && text($(".pager .muted")) == "26–30 of 30" && $(".pager-buttons button:last-child").disabled, w.location.search);
click($(".pager-buttons button")); await settle();
check("Previous: the first page again", w.location.search == "" && rows().length == 25);

const target = rows().find(row => text(row).startsWith("Notice 20"));
click(buttonOf(target, "Mark as read")); await settle();
check("Mark as read: it's read, the bell's count goes down", !rows().find(row => text(row).startsWith("Notice 20")).classList.contains("unread") && text(bell().querySelector(".badge")) == "19", text(bell().querySelector(".badge")));
click(buttonOf(rows().find(row => text(row).startsWith("Notice 19")), "Delete")); await settle();
check("Delete: it's gone, and if it was unread the count goes down", !rows().some(row => text(row).startsWith("Notice 19")) && fake.notifications.items.length == 29 && text(bell().querySelector(".badge")) == "18", text(bell().querySelector(".badge")));
click(buttonOf($(".card .all"), "Mark all as read")); await settle();
check("Mark all as read: none unread, the button and the badge gone", rows().every(row => !row.classList.contains("unread")) && !$(".card .all") && !bell().querySelector(".badge") && bell().getAttribute("aria-label") == "Notifications", text($(".page-head")));

// Nothing, and a failure.
fake.notifications.reset();
await go("/accounts"); await go("/notifications");
check("none told: the page says so", text($(".card .empty")) == "Nothing yet. What the app tells you shows here.");
fake.get("/api/user/notifications", () => ({ status: 500, json: { message: "boom" } }));
await go("/contacts");
check("the bell failing is quiet: no error toast, no error logged", !document.querySelector(".toasts")?.textContent.trim() && !errors.length, errors.join(" | "));
await go("/notifications");
check("the page failing says so, with Try again", (text($(".alert")) ?? "").includes("We couldn't load your notifications.") && !!buttonOf($(".alert"), "Try again"));

// ---------- Someone in no organization ----------
{
  const NONE = { id: 9, name: "Yaw Asante", email: "yaw@example.com", verified: true, pending_email: null, current_organisation_id: null, organisations: [] };

  fake.notifications.reset();
  fake.get("/api/user", () => ({ json: NONE }));
  fake.post("/api/login", () => ({ json: NONE }));
  fake.get("/api/user/invitations", () => ({ json: [] }));
  fake.get("/api/user/notifications", (_, url) => {
    const shown = url.searchParams.get("unread") == "1" ? fake.notifications.items.filter(one => one.read_at === null) : fake.notifications.items;

    return { json: { notifications: shown.slice(0, Number(url.searchParams.get("per_page") ?? 25)), total: shown.length, unread: fake.notifications.unread(), page: 1, page_size: Number(url.searchParams.get("per_page") ?? 25) } };
  });
  sessionStore.signOut(); await wait(80);
  await router.push("/login"); await settle();
  await sessionStore.signIn("yaw@example.com", "password");
  await go("/");
  const noneBell = () => $(".none .bell");
  const section = () => $("#none-notifications");
  check("someone in no organization with nothing told them: no bell, no section", w.location.pathname == "/no-organization" && !noneBell() && !section());

  fake.notifications.add("Ama Mensah removed you from Mensah & Sons Trading.", { type: "RemovedFromOrganisation" });
  const asked = fake.calls.length;
  Object.defineProperty(document, "hidden", { value: true, configurable: true });
  document.dispatchEvent(new w.Event("visibilitychange")); await settle();
  check("…the tab being hidden asks nothing", fake.calls.length == asked && !noneBell());
  Object.defineProperty(document, "hidden", { value: false, configurable: true });
  document.dispatchEvent(new w.Event("visibilitychange")); await settle();
  check("…the tab coming back to the front asks again: the bell appears, a link to the section, saying how many are unread", !!noneBell() && noneBell().getAttribute("href") == "#none-notifications" && noneBell().getAttribute("aria-label") == "Notifications, 1 unread" && text(noneBell().querySelector(".badge")) == "1", noneBell()?.outerHTML);
  check("…and the section lists them, above the invitations, as the notifications page does", !!section() && text(section().querySelector("h2")) == "Notifications" && text(section().querySelector(".said p")) == "Ama Mensah removed you from Mensah & Sons Trading." && !!buttonOf(section(), "Mark as read") && !!buttonOf(section(), "Delete") && section().compareDocumentPosition($("#none-invitations-title")) & w.Node.DOCUMENT_POSITION_FOLLOWING, text(section()));
  click(buttonOf(section(), "Mark as read")); await settle();
  check("Mark as read: the badge goes, the bell stays (there's one told to them still)", !noneBell().querySelector(".badge") && noneBell().getAttribute("aria-label") == "Notifications" && !buttonOf(section(), "Mark as read"));
  click(buttonOf(section(), "Delete")); await settle();
  await settle();
  check("Delete: nothing told them again, so the bell and the section go", !noneBell() && !section(), text($(".none")).slice(0, 80));
}

check("no warnings", !warnings.length, warnings.join(" | "));
