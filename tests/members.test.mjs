import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { apiUser, invalid, useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub, and Members and
// invitations (S5, S9, S10) by a small organization of this suite's own — its rules are hex-project's to check.
const fake = useFakeApi();

const P = w.HTMLDialogElement.prototype;
P.showModal = function() { if(!this.isConnected) throw new Error("InvalidStateError: not connected"); this.setAttribute("open", ""); };
P.close = function() { if(!this.open) return; this.removeAttribute("open"); setTimeout(() => this.dispatchEvent(new w.Event("close"))); };
Object.defineProperty(P, "open", { get() { return this.hasAttribute("open"); }, configurable: true });
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
const api = await import("./support/stub.ts");
const { default: ApiError } = await import("@/api/ApiError");
const err = promise => promise.then(() => null, error => error);

// ---------- The API's organization ----------
// Mensah & Sons Trading (1) as the API has it, and the invitations' tokens: 64 hex digits, as the API makes them.
const OSEI = "1".repeat(64), MENSAH = "2".repeat(64), OLD = "3".repeat(64);
const org = "/api/organisations/1";
let people, invitations, nextInvitation;
const memberOf = one => ({ id: one.id, name: one.name, email: one.email, role: one.role, you: one.id == 1 });
const invitationOf = one => ({ ...one, expires_at: new Date(Date.parse(one.sent_at) + 7 * 86400000).toISOString().slice(0, 10) });
const reset = () => {
  people = [
    { id: 1, name: "ama", email: "ama@mensah.test", role: "owner" },
    { id: 2, name: "Kofi Boateng", email: "kofi@mensah.test", role: "admin" },
    { id: 3, name: "Esi Owusu", email: "esi.owusu@mail.test", role: "accountant" },
    { id: 4, name: "Yaw Asante", email: "yaw@mensah.test", role: "viewer" },
  ];
  invitations = [{ id: 1, email: "efua.darko@mail.test", role: "accountant", invited_by: "Kofi Boateng", sent_at: "2026-10-31" }];
  nextInvitation = 2;
};
const NOT_FOUND = { status: 404, json: { message: "Not Found" } };
const NOT_VALID = { status: 404, json: { message: "This invitation isn't valid: it may have been revoked or used." } };
const OWNER = { status: 403, json: { message: "The owner's role can't change: they'd transfer ownership." } };
// The user as the API has them now, from the stub's, which adopted what the API last said.
const userNow = async (organizations, current) => {
  const me = await api.me();

  return apiUser({ ...me, organizationId: current ?? me.organizationId, organizations: organizations(me.organizations) });
};
const links = {};
const declined = [];

reset();
fake.get(`${org}/members`, () => ({ json: people.map(memberOf) }));
fake.get(`${org}/invitations`, () => ({ json: invitations.map(invitationOf) }));
fake.patch(`${org}/members/{user}`, (body, url, params) => {
  const found = people.find(one => one.id == Number(params.user));

  if(!found) return NOT_FOUND;
  if(found.role == "owner") return OWNER;
  if(!["admin", "accountant", "viewer"].includes(body.role)) return invalid("role", "The selected role is invalid.");

  found.role = body.role;

  return { json: memberOf(found) };
});
fake.delete(`${org}/members/{user}`, (body, url, params) => {
  const found = people.find(one => one.id == Number(params.user));

  if(!found) return NOT_FOUND;
  if(found.role == "owner") return OWNER;

  people = people.filter(one => one != found);

  return { status: 204 };
});
fake.post(`${org}/members/{user}/ownership`, async (body, url, params) => {
  const found = people.find(one => one.id == Number(params.user));

  if(!found || found.role != "admin") return { status: 403, json: { message: "Ownership can only go to an admin." } };

  found.role = "owner";
  people[0].role = "admin";

  return { json: await userNow(organizations => organizations.map(one => one.id == 1 ? { ...one, role: "admin" } : one)) };
});
fake.post(`${org}/invitations`, body => {
  const email = String(body.email).trim().toLowerCase();
  const member = people.find(one => one.email == email);

  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return invalid("email", "The email field must be a valid email address.");
  if(member) return invalid("email", `${member.name} is already in Mensah & Sons Trading.`);
  if(invitations.some(one => one.email == email)) return invalid("email", "This email has been invited already: resend that invitation instead.");

  invitations.push({ id: nextInvitation++, email, role: body.role, invited_by: "ama", sent_at: "2026-11-02" });

  return { status: 201, json: invitationOf(invitations.at(-1)) };
});
fake.post(`${org}/invitations/{invitation}/resend`, (body, url, params) => {
  const found = invitations.find(one => one.id == Number(params.invitation));

  if(!found) return NOT_FOUND;

  found.sent_at = "2026-11-02";

  return { json: invitationOf(found) };
});
fake.delete(`${org}/invitations/{invitation}`, (body, url, params) => {
  invitations = invitations.filter(one => one.id != Number(params.invitation));

  return { status: 204 };
});
fake.get("/api/invitations/{token}", (body, url, params) => links[params.token] ? { json: links[params.token] } : NOT_VALID);
fake.post("/api/invitations/{token}/accept", async (body, url, params) => {
  const link = links[params.token];

  if(!link) return NOT_VALID;
  if(link.email != (await api.me()).email) return { status: 403, json: { message: `This invitation is for ${link.email}.` } };
  if(link.expired) return { status: 410, json: { message: "This invitation has expired." } };

  delete links[params.token];

  return { json: await userNow(organizations => [...organizations, { id: 3, name: "Osei Pharmacy", currency: "GHS", role: link.role }], 3) };
});
fake.post("/api/invitations/{token}/decline", (body, url, params) => {
  declined.push(params.token);
  delete links[params.token];

  return { status: 204 };
});
const resetLinks = () => {
  for(const key of Object.keys(links))
    delete links[key];

  Object.assign(links, {
    [OSEI]: { email: "ama@mensah.test", role: "viewer", organisation: "Osei Pharmacy", invited_by: "Kwame Osei", expired: false },
    [MENSAH]: { email: "efua.darko@mail.test", role: "accountant", organisation: "Mensah & Sons Trading", invited_by: "Kofi Boateng", expired: false },
    [OLD]: { email: "ama@mensah.test", role: "accountant", organisation: "Osei Pharmacy", invited_by: "Kwame Osei", expired: true },
  });
};
resetLinks();

// ---------- The calls (src/api/members.ts) ----------
await api.signIn("ama@mensah.test", "password");
const members = await import("@/api/members");
let list = await members.members(1);
check("everyone, and the invitation waiting, as Ledger has them, with when it expires", list.members.map(m => `${m.name}:${m.role}${m.you ? ":you" : ""}`).join() == "ama:owner:you,Kofi Boateng:admin,Esi Owusu:accountant,Yaw Asante:viewer" && list.invitations.length == 1 && list.invitations[0].expiresAt == "2026-11-07" && list.invitations[0].invitedBy == "Kofi Boateng" && list.members[1].id == 2, JSON.stringify(list));
check("…two requests, in the organization's path", fake.calls.slice(-2).map(c => `${c.method} ${c.path}`).sort().join() == `GET ${org}/invitations,GET ${org}/members`, JSON.stringify(fake.calls.slice(-2)));
list = await members.changeRole(1, 3, "viewer");
check("changing a role: by the member's id, then the list as it now is", list.members.find(m => m.id == 3).role == "viewer" && fake.calls.some(c => c.method == "PATCH" && c.path == `${org}/members/3` && c.body.role == "viewer"));
check("a refusal is the API's word and status", await err(members.changeRole(1, 1, "admin")).then(e => `${e.status} ${e.message}`) == "403 The owner's role can't change: they'd transfer ownership.");
list = await members.removeMember(1, 4);
check("removing someone, by their id", !list.members.some(m => m.id == 4) && fake.calls.some(c => c.method == "DELETE" && c.path == `${org}/members/4`));
list = await members.invite(1, { email: "yaw@mensah.test", role: "viewer" });
check("inviting: it waits, from you, today", list.invitations.some(i => i.email == "yaw@mensah.test" && i.role == "viewer" && i.invitedBy == "ama" && i.sentAt == "2026-11-02"));
const refusals = await Promise.all([
  err(members.invite(1, { email: "kofi@mensah.test", role: "viewer" })),
  err(members.invite(1, { email: "yaw@mensah.test", role: "admin" })),
  err(members.invite(1, { email: "nope", role: "admin" })),
]);
check("someone in already, invited already, or not an email: refused on the email, with the status", refusals.every(e => e instanceof ApiError && e.field == "email" && e.status == 422), JSON.stringify(refusals.map(e => e?.message)));
const yaw = list.invitations.find(i => i.email == "yaw@mensah.test");
list = await members.revokeInvitation(1, yaw.id);
check("revoking, by the invitation's id", !list.invitations.some(i => i.email == "yaw@mensah.test") && fake.calls.some(c => c.method == "DELETE" && c.path == `${org}/invitations/${yaw.id}`));
list = await members.resendInvitation(1, 1);
check("resending starts its 7 days again", list.invitations[0].sentAt == "2026-11-02" && list.invitations[0].expiresAt == "2026-11-09" && fake.calls.some(c => c.method == "POST" && c.path == `${org}/invitations/1/resend`));
let user = await members.transferOwnership(1, 2);
list = await members.members(1);
check("transferring ownership: Kofi owns it, you're an admin, as the API's user says", user.organizations.find(o => o.id == 1).role == "admin" && list.members.find(m => m.id == 2).role == "owner", JSON.stringify(user));
check("…and not to someone who isn't an admin", await err(members.transferOwnership(1, 3)).then(e => e.status) == 403);
const details = await members.invitation(OSEI);
check("an invitation, for anyone with the link", details.organization == "Osei Pharmacy" && details.role == "viewer" && details.invitedBy == "Kwame Osei" && details.email == "ama@mensah.test" && !details.expired && fake.calls.at(-1).path == `/api/invitations/${OSEI}`, JSON.stringify(details));
check("an older one has expired; a made-up token isn't one", (await members.invitation(OLD)).expired && await err(members.invitation("nope")).then(e => e.status == 404 && e.message.includes("isn't valid")));
check("accepting someone else's, or an expired one, is refused", await err(members.acceptInvitation(MENSAH)).then(e => e.status == 403 && e.message.includes("efua.darko")) && await err(members.acceptInvitation(OLD)).then(e => e.status == 410 && e.message.includes("expired")));
user = await members.acceptInvitation(OSEI);
check("accepting: it's yours, as a viewer, and you work in it", user.organizations.some(o => o.name == "Osei Pharmacy" && o.role == "viewer") && user.organizationId == 3);
check("…and the invitation's used", await err(members.invitation(OSEI)).then(e => e instanceof ApiError && e.status == 404));
resetLinks();
await members.declineInvitation(OSEI);
check("declining takes it away", declined.join() == OSEI && await err(members.invitation(OSEI)).then(e => e instanceof ApiError));
check("an answer that isn't a member list is an ApiError", await (async () => { fake.get(`${org}/members`, () => ({ json: { data: [] } })); const e = await err(members.members(1)); fake.get(`${org}/members`, () => ({ json: people.map(memberOf) })); return e instanceof ApiError && e.message.includes("can't read"); })());

// ---------- The pages ----------
reset();
resetLinks();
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
check("it asks the API for the organization you're in", fake.calls.some(c => c.method == "GET" && c.path == `${org}/members`) && fake.calls.some(c => c.method == "GET" && c.path == `${org}/invitations`));
check("everyone, your row fixed, others with a role select and Remove; Make owner only on the admin", rows().length == 4 && !row("(you)").querySelector("select") && !row("(you)").querySelector("button") && row("Kofi").textContent.includes("Make owner") && !row("Esi").textContent.includes("Make owner") && !!row("Esi").querySelector("select"), rows().map(r => r.textContent.replace(/\s+/g, " ").trim()).join(" | "));
check("the invitation waiting, with Resend and Revoke", (text('section[aria-labelledby="invitations-title"]') ?? "").includes("efua.darko@mail.test") && (text('section[aria-labelledby="invitations-title"]') ?? "").includes("expires 7 Nov 2026"), text('section[aria-labelledby="invitations-title"]'));
const esiRole = row("Esi").querySelector("select");
esiRole.value = "viewer"; esiRole.dispatchEvent(new w.Event("change", { bubbles: true })); await settle();
check("choosing a role applies it and says so", text(".status-line") == "Esi Owusu is now a viewer." && row("Esi").querySelector("select").value == "viewer", `${text(".status-line")} | ${row("Esi").querySelector("select").value} | ${errors.join(";")}`);
check("…by the member's id", fake.calls.some(c => c.method == "PATCH" && c.path == `${org}/members/3` && c.body.role == "viewer"));
click(row("Yaw").querySelector("button.danger")); await wait(20);
check("Remove asks first", dialog()?.open && text("#confirm-title") == "Remove Yaw Asante?");
answer("Remove"); await settle();
check("…and removes", !row("Yaw") && text(".status-line") == "Yaw Asante has been removed.");
click(root.querySelector('section[aria-labelledby="invitations-title"] button:not(.danger)')); await settle();
check("Resend sends it again, for 7 more days", text(".status-line") == "The invitation went to efua.darko@mail.test again." && (text('section[aria-labelledby="invitations-title"]') ?? "").includes("expires 9 Nov 2026"), text(".status-line"));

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
click(root.querySelector('section[aria-labelledby="invitations-title"] tr:last-child button.danger')); await settle();
check("Revoke takes it away", !(text('section[aria-labelledby="invitations-title"]') ?? "").includes("abena@mail.test") && text(".status-line") == "The invitation to abena@mail.test is revoked.", text(".status-line"));

// Transferring ownership
click(row("Kofi").querySelector("button:not(.danger)")); await wait(20);
check("Make owner asks first", text("#confirm-title") == "Make Kofi Boateng the owner?");
answer("Transfer ownership"); await settle();
check("…Kofi owns it, you're an admin: no more Make owner, and Kofi's row is fixed", sessionStore.role == "admin" && !root.textContent.includes("Make owner") && !row("Kofi").querySelector("select") && row("Kofi").textContent.includes("Owner"), rows().map(r => r.textContent.replace(/\s+/g, " ").trim()).join(" | "));

// Accepting an invitation, signed in
await router.push(`/invite?token=${OSEI}`); await settle();
check("the invitation: who, what, as what, with Accept and Decline", text("h1") == "Join Osei Pharmacy" && (text(".lead") ?? "").includes("Kwame Osei invited you to join Osei Pharmacy as a viewer") && (text(".actions-stack") ?? "").includes("Decline"), text(".lead"));
click([...root.querySelectorAll(".actions-stack button")][0]); await settle();
check("Accept: its dashboard, working in it, in your switcher", w.location.pathname == "/" && sessionStore.organization?.name == "Osei Pharmacy" && sessionStore.role == "viewer" && (text(".switcher-button span") ?? "") == "Osei Pharmacy");
await router.push(`/invite?token=${MENSAH}`); await settle();
check("someone else's: says whose", text("h1") == "This invitation is for someone else" && (text(".lead") ?? "").includes("efua.darko@mail.test"));
await router.push(`/invite?token=${OLD}`); await settle();
check("an expired one", text("h1") == "This invitation has expired" && (text(".lead") ?? "").includes("Ask Kwame Osei"));
await router.push("/invite?token=nope"); await settle();
check("a made-up one", text("h1") == "This invitation isn't valid");

// Signed in as the invited: Decline
resetLinks();
await router.push(`/invite?token=${OSEI}`); await settle();
click([...root.querySelectorAll(".actions-stack button")][1]); await settle();
check("Decline: the API is told, and you're back on the dashboard", declined.includes(OSEI) && w.location.pathname == "/");

// Signed out: sign in to accept (coming back), or create an account
resetLinks();
api.stub.start();
sessionStore.signOut(); await wait(50);
await router.push(`/invite?token=${OSEI}`); await settle();
const hrefs = [...root.querySelectorAll(".actions-stack a")].map(a => a.getAttribute("href"));
check("signed out: sign in (coming back here), or create an account with the invitation", hrefs[0] == `/login?redirect=%2Finvite%3Ftoken%3D${OSEI}` && hrefs[1] == `/register?invite=${OSEI}`, hrefs.join(" "));
click(root.querySelector('.actions-stack a[href^="/register"]')); await settle();
check("creating the account: the invited email, fixed, no organization or currency", (text(".lead") ?? "").includes("To join Osei Pharmacy as a viewer") && text(".fixed-value") == "ama@mensah.test" && !root.querySelector("#register-organization") && !root.querySelector("#register-currency"), text(".lead"));
fake.post("/api/register", body => ({ status: 201, json: { id: 9, name: body.name, email: body.email, verified: true, pending_email: null, current_organisation_id: 3, organisations: [{ id: 3, name: "Osei Pharmacy", currency: "GHS", role: "viewer" }] } }));
type("#register-name", "Ama Mensah"); type("#register-password", "password1"); type("#register-confirm", "password1");
const terms = root.querySelector('input[name="terms"]'); terms.checked = true; terms.dispatchEvent(new w.Event("change", { bubbles: true }));
root.querySelector(".auth form").dispatchEvent(new w.Event("submit", { cancelable: true })); await settle();
const registration = fake.calls.findLast(c => c.method == "POST" && c.path == "/api/register").body;
check("…it sends the invitation's token, not an organization or currency", registration.invitation == OSEI && registration.email == "ama@mensah.test" && !("organisation" in registration) && !("currency" in registration), JSON.stringify(registration));
check("…signs in to Osei Pharmacy as a viewer, and only that", w.location.pathname == "/" && sessionStore.organization?.name == "Osei Pharmacy" && sessionStore.role == "viewer" && sessionStore.user.organizations.length == 1, `${w.location.pathname} ${sessionStore.organization?.name}`);

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
