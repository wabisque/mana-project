import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
useFakeApi();

const P = w.HTMLDialogElement.prototype;
P.showModal = function() { if(!this.isConnected) throw new Error("InvalidStateError: not connected"); this.setAttribute("open", ""); };
P.close = function() { if(!this.open) return; this.removeAttribute("open"); setTimeout(() => this.dispatchEvent(new w.Event("close"))); };
Object.defineProperty(P, "open", { get() { return this.hasAttribute("open"); }, configurable: true });
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("@/api/stub");
stub.delay = 200;
const api = await import("@/api/stub");
const { default: ApiError } = await import("@/api/ApiError");
const err = promise => promise.then(() => null, error => error);

// ---------- The stub ----------
await api.signIn("ama@mensah.test", "password");
let list = await api.members();
check("everyone, and the invitation waiting, with when it expires", list.members.map(m => `${m.name}:${m.role}${m.you ? ":you" : ""}`).join() == "ama:owner:you,Kofi Boateng:admin,Esi Owusu:accountant,Yaw Asante:viewer" && list.invitations.length == 1 && list.invitations[0].expiresAt == "2026-11-07", JSON.stringify(list.invitations));
let user = await api.me();
check("an organization you're only invited to isn't yours yet", user.organizations.length == 2 && !user.organizations.some(o => o.name == "Osei Pharmacy"));
list = await api.changeRole("esi.owusu@mail.test", "viewer");
check("changing a role", list.members.find(m => m.email == "esi.owusu@mail.test").role == "viewer");
check("not the owner's, not your own, not to owner", (await err(api.changeRole("ama@mensah.test", "admin"))).message.includes("owner's role") && (await err(api.changeRole("kofi@mensah.test", "owner"))).message.includes("transferred"));
list = await api.removeMember("yaw@mensah.test");
check("removing someone", !list.members.some(m => m.email == "yaw@mensah.test"));
list = await api.invite({ email: " Yaw@Mensah.test ", role: "viewer" });
check("inviting: lower-cased, from you, today", list.invitations.some(i => i.email == "yaw@mensah.test" && i.role == "viewer" && i.invitedBy == "ama" && i.sentAt == "2026-11-02"));
check("someone in already, or invited already, is refused on the email", (await err(api.invite({ email: "kofi@mensah.test", role: "viewer" }))).field == "email" && (await err(api.invite({ email: "yaw@mensah.test", role: "admin" }))).field == "email" && (await err(api.invite({ email: "nope", role: "admin" }))).field == "email");
const yaw = list.invitations.find(i => i.email == "yaw@mensah.test");
list = await api.revokeInvitation(yaw.token);
check("revoking", !list.invitations.some(i => i.email == "yaw@mensah.test"));
list = await api.resendInvitation("join-mensah");
check("resending starts its 7 days again", list.invitations[0].sentAt == "2026-11-02" && list.invitations[0].expiresAt == "2026-11-09");
user = await api.transferOwnership("kofi@mensah.test");
list = await api.members();
check("transferring ownership: Kofi owns it, you're an admin", user.organizations[0].role == "admin" && list.members.find(m => m.email == "kofi@mensah.test").role == "owner");
check("now an admin: the owner can't be touched, nor another admin, nor ownership", (await err(api.removeMember("kofi@mensah.test"))).message.includes("owner's role") && (await err(api.transferOwnership("esi.owusu@mail.test"))) instanceof ApiError);
let details = await api.invitation("join-osei");
check("an invitation, for anyone with the link", details.organization == "Osei Pharmacy" && details.role == "viewer" && details.invitedBy == "Kwame Osei" && details.email == "ama@mensah.test" && !details.expired);
check("an older one has expired; a made-up token isn't one", (await api.invitation("old-osei")).expired && (await err(api.invitation("nope"))).message.includes("isn't valid"));
check("accepting someone else's, or an expired one, is refused", (await err(api.acceptInvitation("join-mensah"))).message.includes("efua.darko") && (await err(api.acceptInvitation("old-osei"))).message.includes("expired"));
user = await api.acceptInvitation("join-osei");
check("accepting: it's yours, as a viewer, and you work in it", user.organizations.some(o => o.name == "Osei Pharmacy" && o.role == "viewer") && user.organizationId == 3);
check("…and the invitation's used", (await err(api.invitation("join-osei"))) instanceof ApiError);
await api.signIn("ama@mensah.test", "password");
await api.declineInvitation("join-osei");
check("declining takes it away", (await err(api.invitation("join-osei"))) instanceof ApiError && (await api.me()).organizations.length == 2);
await api.signIn("ama@mensah.test", "password");
check("registering with someone else's email is refused", (await err(api.register({ email: "x@y.test", name: "X", organization: "", currency: "", password: "password1", invitation: "join-osei" }))).field == "email");
user = await api.register({ email: "ama@mensah.test", name: "Ama", organization: "", currency: "", password: "password1", invitation: "join-osei" });
check("registering with an invitation: only its organization, its role, the email confirmed", user.organizations.length == 1 && user.organizations[0].name == "Osei Pharmacy" && user.organizations[0].role == "viewer" && user.verified);

// ---------- The pages ----------
api.stub.start();
w.sessionStorage.removeItem("mana:session");
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let sessionStore;
const Probe = { setup() { sessionStore = useSession(); return {}; }, template: `<i></i>` };
createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const text = selector => root.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const type = (selector, value) => { const el = root.querySelector(selector); el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const dialog = () => root.querySelector('dialog[aria-labelledby="confirm-title"]');
const answer = label => click([...dialog().querySelectorAll("button")].find(b => b.textContent.trim() == label));
const rows = () => [...root.querySelectorAll('section[aria-labelledby="members-title"] tbody tr')];
const row = name => rows().find(r => r.textContent.includes(name));

await sessionStore.signIn("ama@mensah.test", "password");
await router.push("/settings/members"); await settle();
check("Members is under Settings, for an owner", [...root.querySelectorAll("nav.nav .sub a")].map(a => a.textContent.trim()).join() == "Profile,Organization,Books,Tax rates,Members" && text(".page-head h1") == "Members");
check("everyone, your row fixed, others with a role select and Remove; Make owner only on the admin", rows().length == 4 && !row("(you)").querySelector("select") && !row("(you)").querySelector("button") && row("Kofi").textContent.includes("Make owner") && !row("Esi").textContent.includes("Make owner") && !!row("Esi").querySelector("select"), rows().map(r => r.textContent.replace(/\s+/g, " ").trim()).join(" | "));
check("the invitation waiting, with Resend and Revoke", (text('section[aria-labelledby="invitations-title"]') ?? "").includes("efua.darko@mail.test") && (text('section[aria-labelledby="invitations-title"]') ?? "").includes("expires 7 Nov 2026"), text('section[aria-labelledby="invitations-title"]'));
const esiRole = row("Esi").querySelector("select");
esiRole.value = "viewer"; esiRole.dispatchEvent(new w.Event("change", { bubbles: true })); await settle();
check("choosing a role applies it and says so", text(".status-line") == "Esi Owusu is now a viewer." && row("Esi").querySelector("select").value == "viewer", `${text(".status-line")} | ${row("Esi").querySelector("select").value} | ${errors.join(";")}`);
click(row("Yaw").querySelector("button.danger")); await wait(20);
check("Remove asks first", dialog()?.open && text("#confirm-title") == "Remove Yaw Asante?");
answer("Remove"); await settle();
check("…and removes", !row("Yaw") && text(".status-line") == "Yaw Asante has been removed.");

// Inviting
click(root.querySelector('.page-head a.btn')); await settle();
check("Invite someone opens its page, Accountant chosen", w.location.pathname == "/settings/members/invite" && root.querySelector('input[name="invite-role"]:checked')?.value == "accountant");
type("#invite-email", "kofi@mensah.test");
click(root.querySelector('form button[type="submit"]')); await settle();
check("someone already in is refused on the email", (root.querySelector("#invite-email-error")?.textContent ?? "").includes("already in"));
type("#invite-email", "abena@mail.test");
click(root.querySelector('input[name="invite-role"][value="admin"]'));
click(root.querySelector('nav.nav .sub a[href="/settings/books"]')); await wait(50);
check("leaving with an email typed asks first", dialog()?.open && text("#confirm-title") == "Leave without saving?");
answer("Stay"); await wait(50);
click(root.querySelector('form button[type="submit"]')); await settle();
check("sending it goes back to Members, where it waits", w.location.pathname == "/settings/members" && (text('section[aria-labelledby="invitations-title"]') ?? "").includes("abena@mail.test") && (text('section[aria-labelledby="invitations-title"]') ?? "").includes("Admin"), text('section[aria-labelledby="invitations-title"]'));

// Transferring ownership
click(row("Kofi").querySelector("button:not(.danger)")); await wait(20);
check("Make owner asks first", text("#confirm-title") == "Make Kofi Boateng the owner?");
answer("Transfer ownership"); await settle();
check("…Kofi owns it, you're an admin: no more Make owner, and Kofi's row is fixed", sessionStore.role == "admin" && !root.textContent.includes("Make owner") && !row("Kofi").querySelector("select") && row("Kofi").textContent.includes("Owner"), rows().map(r => r.textContent.replace(/\s+/g, " ").trim()).join(" | "));

// Accepting an invitation, signed in
await router.push("/invite?token=join-osei"); await settle();
check("the invitation: who, what, as what, with Accept and Decline", text("h1") == "Join Osei Pharmacy" && (text(".lead") ?? "").includes("Kwame Osei invited you to join Osei Pharmacy as a viewer") && (text(".actions-stack") ?? "").includes("Decline"), text(".lead"));
click([...root.querySelectorAll(".actions-stack button")][0]); await settle();
check("Accept: its dashboard, working in it, in your switcher", w.location.pathname == "/" && sessionStore.organization?.name == "Osei Pharmacy" && sessionStore.role == "viewer" && (text(".switcher-button span") ?? "") == "Osei Pharmacy");
await router.push("/invite?token=join-mensah"); await settle();
check("someone else's: says whose", text("h1") == "This invitation is for someone else" && (text(".lead") ?? "").includes("efua.darko@mail.test"));
await router.push("/invite?token=old-osei"); await settle();
check("an expired one", text("h1") == "This invitation has expired" && (text(".lead") ?? "").includes("Ask Kwame Osei"));
await router.push("/invite?token=nope"); await settle();
check("a made-up one", text("h1") == "This invitation isn't valid");

// Signed out: sign in to accept (coming back), or create an account
api.stub.start();
sessionStore.signOut(); await wait(50);
await router.push("/invite?token=join-osei"); await settle();
const links = [...root.querySelectorAll(".actions-stack a")].map(a => a.getAttribute("href"));
check("signed out: sign in (coming back here), or create an account with the invitation", links[0] == "/login?redirect=%2Finvite%3Ftoken%3Djoin-osei" && links[1] == "/register?invite=join-osei", links.join(" "));
click(root.querySelector('.actions-stack a[href^="/register"]')); await settle();
check("creating the account: the invited email, fixed, no organization or currency", (text(".lead") ?? "").includes("To join Osei Pharmacy as a viewer") && text(".fixed-value") == "ama@mensah.test" && !root.querySelector("#register-organization") && !root.querySelector("#register-currency"), text(".lead"));
type("#register-name", "Ama Mensah"); type("#register-password", "password1"); type("#register-confirm", "password1");
const terms = root.querySelector('input[name="terms"]'); terms.checked = true; terms.dispatchEvent(new w.Event("change", { bubbles: true }));
root.querySelector(".auth form").dispatchEvent(new w.Event("submit", { cancelable: true })); await settle();
check("…signs in to Osei Pharmacy as a viewer, and only that", w.location.pathname == "/" && sessionStore.organization?.name == "Osei Pharmacy" && sessionStore.role == "viewer" && sessionStore.user.organizations.length == 1, `${w.location.pathname} ${sessionStore.organization?.name}`);

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
