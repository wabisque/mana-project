import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { useProfileApi } from "./support/profile.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// What the API pushes while a page is open (H38): the realtime module — a connection made when someone listens and closed when no one does,
// private channels signed by the API, pings, a lost connection made again with what was listened to subscribed again — and the bell and the list
// of notifications hearing the API push a notification to the user's channel, asking only now and then when there's no connection.
const fake = useFakeApi();
useProfileApi(fake);
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 20;
const realtime = await import("@/api/realtime");
const { socket } = fake;

// ---------- The module ----------
{
  const heard = [];
  const connects = [];
  const stopConnect = realtime.onConnect(() => connects.push(socket.sockets.length));
  const stopOrders = realtime.listen("orders", (event, data) => heard.push(`${event}:${JSON.stringify(data)}`));

  check("the first listener opens the connection, on the page's own origin at /ws; it's not up till the server says", socket.sockets.length == 1 && socket.last.url == "ws://ledger.test/ws" && !realtime.connected() && !connects.length);
  socket.last.accept("123.456", 30); await settle();
  check("the server says who it is: connected; those waiting are told; a public channel's subscribed, with no one's say-so", realtime.connected() && connects.join() == "1" && JSON.stringify(socket.last.sent) == '[{"event":"hex:subscribe","data":{"channel":"orders"}}]' && !socket.authorised.length, JSON.stringify(socket.last.sent));

  socket.last.push("orders", "paid", { id: 4 });
  socket.last.push("elsewhere", "paid", { id: 5 });
  socket.last.push("orders", "hex:subscription_succeeded", {});
  socket.last.push(undefined, "hex:pong", {});
  socket.last.push("orders", "again", undefined);
  check("what's pushed to a channel reaches its listeners, as (event, data); other channels' and the protocol's own don't", heard.join() == 'paid:{"id":4},again:undefined', heard.join());

  const stopUser = realtime.listen("private-user.1", () => {});
  await settle();
  check("a private channel is signed by the API first — the socket's id and the channel — and subscribed with what it says", socket.authorised.join() == "private-user.1" && JSON.stringify(socket.last.sent.at(-1)) == '{"event":"hex:subscribe","data":{"channel":"private-user.1","auth":"ledger:123.456:private-user.1"}}', JSON.stringify(socket.last.sent.at(-1)));

  const second = [];
  const stopSecond = realtime.listen("orders", event => second.push(event));
  socket.last.push("orders", "paid", {});
  check("a second listener of a channel hears too, and doesn't subscribe again", heard.length == 3 && second.join() == "paid" && socket.last.sent.filter(m => m.data?.channel == "orders").length == 1);
  stopSecond(); stopOrders();
  check("the last listener of a channel leaving unsubscribes it; the others stay", socket.last.sent.at(-1).event == "hex:unsubscribe" && socket.last.sent.at(-1).data.channel == "orders" && socket.live.length == 1);
  stopUser();
  check("the last listener leaving closes the connection", socket.live.length == 0 && !realtime.connected());
  await wait(1200);
  check("…and it isn't made again", socket.sockets.length == 1);
  stopConnect();
  realtime.reset();
}

// ---------- Pings, loss, refusal, no WebSocket ----------
{
  const stop = realtime.listen("orders", () => {});
  const first = socket.last;

  first.accept("1.1", 1); await settle();
  await wait(1150);
  check("a ping goes as often as the server asks (its activity timeout, here a second), so a quiet connection isn't taken for dead", first.sent.filter(m => m.event == "hex:ping").length == 1, JSON.stringify(first.sent));

  const connects = [];
  const stopConnect = realtime.onConnect(() => connects.push(1));
  const before = socket.sockets.length;

  first.drop(); await settle();
  check("a lost connection isn't connected any more, and no more pings go", !realtime.connected() && first.sent.filter(m => m.event == "hex:ping").length == 1);
  await wait(1150);
  check("…it's made again within a second (the first wait is half to the whole of one), the page still listening", socket.sockets.length == before + 1 && socket.last !== first);
  socket.last.accept("2.2", 30); await settle();
  check("…and what was listened to is subscribed again, those waiting told", realtime.connected() && socket.last.sent.map(m => m.data.channel).join() == "orders" && connects.length == 1);
  stopConnect();
  stop();
  realtime.reset();

  // The API won't sign a channel: it isn't subscribed.
  fake.post("/api/broadcasting/auth", () => ({ status: 403, json: { message: "You can't listen to that channel." } }));
  const stopRefused = realtime.listen("private-user.9", () => {});

  socket.last.accept("3.3", 30); await settle();
  check("a private channel the API won't sign isn't subscribed, and nothing's thrown", realtime.connected() && socket.last.sent.length == 0 && !errors.length, errors.join(" | "));
  stopRefused();
  realtime.reset();

  // A browser with no WebSocket.
  const kept = globalThis.WebSocket;
  const count = socket.sockets.length;

  delete globalThis.WebSocket;
  const stopNone = realtime.listen("orders", () => {});
  check("with no WebSocket nothing's connected and nothing's thrown", socket.sockets.length == count && !realtime.connected());
  stopNone();
  globalThis.WebSocket = kept;
  realtime.reset();
}

// ---------- The bell and the list ----------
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
const go = async path => { await router.push(path); await settle(); };
const bell = () => $(".topbar .bell");
const rows = () => [...root.querySelectorAll(".notices li")];

fake.post("/api/broadcasting/auth", body => ({ json: { auth: `ledger:${body.socket_id}:${body.channel_name}` } }));
await sessionStore.signIn("ama@mensah.test", "password");
await go("/");
const live = socket.live;
check("the signed-in frame listens to the user's own channel: a connection is made", live.length == 1 && live[0].url == "ws://ledger.test/ws");
live[0].accept("5.5", 30); await settle();
check("…signed by the API for it, and subscribed", socket.authorised.at(-1) == "private-user.1" && live[0].sent.at(-1)?.data?.channel == "private-user.1", JSON.stringify(live[0].sent));

fake.notifications.add("Yaw Asante accepted your invitation and joined Mensah & Sons Trading as an accountant.");
live[0].push("private-user.1", "notification", { id: "x", type: "InviteeJoined", message: "…" }); await settle();
check("a notification pushed to it: the bell counts it at once, with no asking by the page", bell().getAttribute("aria-label") == "Notifications, 1 unread" && text(bell().querySelector(".badge")) == "1", bell()?.outerHTML);

await go("/notifications");
check("the list shows it", rows().length == 1);
fake.notifications.add("Ama Mensah removed you from Old Trading.", { type: "RemovedFromOrganisation" });
live[0].push("private-user.1", "notification", { id: "y" }); await settle();
check("one pushed while the list shows is on it at once, and the bell counts it", rows().length == 2 && text(bell().querySelector(".badge")) == "2", `${rows().length} ${text(bell()?.querySelector(".badge"))}`);

const before = socket.sockets.length;

live[0].drop(); await settle();
fake.notifications.add("Told while the connection was down");
await wait(1150);
check("a lost connection is made again", socket.sockets.length == before + 1);
socket.last.accept("6.6", 30); await settle();
check("…and when it's up, what came while it was down is asked for: the bell counts all three, the list shows them", text(bell().querySelector(".badge")) == "3" && rows().length == 3 && socket.last.sent.at(-1)?.data?.channel == "private-user.1", `${text(bell()?.querySelector(".badge"))} ${rows().length}`);

await sessionStore.signOut(); await settle();
await router.push("/login"); await settle();
check("leaving the signed-in pages closes the connection", socket.live.length == 0);
check("no warnings, no errors", !warnings.length && !errors.length, warnings.concat(errors).join(" | "));
