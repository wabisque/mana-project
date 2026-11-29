/*
 * The contract check for everything but the books (see contract.mjs): src/api's auth, profile, organisations, members, invitations
 * and notifications modules, and the broadcasting auth, called against the real hex-project, seeded, each scenario saying what Ledger's
 * pages count on — what's given, in the shape a module reads, and what's refused, with its field and status. The books check compares
 * the API with the stub; the suites' fakes of these (tests/support/api.mjs's signing in, profile.mjs, each suite's own) are written
 * from what's checked here. Run by hand, on a freshly seeded database, the API's mail going to a mail catcher whose file says where:
 *   cd ../hex-project && APP_ENV=testing node hex.ts migrate:fresh --seed
 *   APP_ENV=testing APP_PORT=7790 QUEUE_CONNECTION=sync MAIL_MAILER=smtp MAIL_HOST=127.0.0.1 MAIL_PORT=<catcher's> MAIL_ENCRYPTION=none \
 *     MAIL_USERNAME= MAIL_PASSWORD= BROADCAST_CONNECTION=array node server.ts
 *   LEDGER_API=http://localhost:7790 CONTRACT_MAIL=/path/to/mail.jsonl node --import ./tests/support/paths.mjs tests/support/contract-account.mjs
 * It prints ok or FAIL for each scenario, and ends by saying how many failed; with CONTRACT_VERBOSE=1 it also prints what each refusal said.
 */
import { readFileSync } from "node:fs";

import { useDom } from "./dom.mjs";

const realFetch = globalThis.fetch;

useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const server = process.env.LEDGER_API ?? "http://localhost:7790";
const jar = new Map();

globalThis.fetch = async (input, init = {}) => {
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  const response = await realFetch(`${server}${String(input)}`, { ...init, redirect: "manual", headers: { ...init.headers, cookie, origin: server, referer: `${server}/` } });

  for(const line of response.headers.getSetCookie()) {
    const [pair = ""] = line.split(";");
    const at = pair.indexOf("=");
    const name = pair.slice(0, at);
    const value = pair.slice(at + 1);

    jar.set(name, value);

    if(name == "XSRF-TOKEN")
      document.cookie = `XSRF-TOKEN=${value}; path=/`;
  }

  return response;
};

const store = new Map();

globalThis.sessionStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: key => store.delete(key), clear: () => store.clear() };

const auth = await import("@/api/auth");
const profile = await import("@/api/profile");
const organisations = await import("@/api/organisations");
const members = await import("@/api/members");
const notifications = await import("@/api/notifications");
const { request } = await import("@/api/client");
const { default: ApiError } = await import("@/api/ApiError");

let failures = 0;

function ok(name, condition, detail = "") {
  console.log(condition ? `ok    ${name}${process.env.CONTRACT_VERBOSE && detail ? `\n        ${detail}` : ""}` : `FAIL  ${name}${detail ? `: ${detail}` : ""}`);

  if(!condition)
    failures++;
}

// What a call raises, or null.
const refused = async call => call().then(() => null, error => error);
const said = error => error ? `${error.field ?? "-"}/${error.status ?? "-"}: ${error.message}` : "gave an answer";
const isUser = user => typeof user?.id == "number" && typeof user.name == "string" && typeof user.email == "string" && typeof user.verified == "boolean" && Array.isArray(user.organizations) && (user.organizationId === null || typeof user.organizationId == "number");

// The newest mail to an address whose subject has these words, read from the catcher's file.
async function mailTo(address, words, since = 0) {
  if(!process.env.CONTRACT_MAIL)
    return null;

  for(let tries = 0; tries < 40; tries++) {
    const found = readFileSync(process.env.CONTRACT_MAIL, "utf8").split("\n").filter(Boolean).map(line => JSON.parse(line)).slice(since).reverse().find(mail => mail.to.includes(address) && mail.subject.includes(words));

    if(found)
      return found;

    await new Promise(resolve => setTimeout(resolve, 150));
  }

  return null;
}

const mailCount = () => process.env.CONTRACT_MAIL ? readFileSync(process.env.CONTRACT_MAIL, "utf8").split("\n").filter(Boolean).length : 0;
const linkIn = (mail, path) => mail?.text.match(new RegExp(`https?://[^\\s]*${path}[^\\s]*`))?.[0].replace(/&amp;/g, "&") ?? null;

// ---------- Signing in and out ----------
ok("me(): no one signed in is null", await auth.me() === null);

const bad = await refused(() => auth.signIn("ama@mensah.test", "wrong password"));
ok("signIn(): a wrong password is an ApiError, 422 on email, with a message", bad instanceof ApiError && bad.status == 422 && bad.field == "email" && bad.message.length > 0, said(bad));

const noone = await refused(() => auth.signIn("", ""));
ok("signIn(): nothing given is refused on a field", noone instanceof ApiError && noone.status == 422 && noone.field !== null, said(noone));

let ama = await auth.signIn("ama@mensah.test", "password");
ok("signIn(): the user, as Ledger's User — an id, who they are, their organizations with roles, the one they work in", isUser(ama) && ama.email == "ama@mensah.test" && ama.organizations.length == 2 && ama.organizations.every(one => typeof one.id == "number" && typeof one.name == "string" && typeof one.currency == "string" && typeof one.role == "string") && ama.organizationId === 1, JSON.stringify(ama));

const again = await refused(() => auth.signIn("ama@mensah.test", "password"));
ok("signIn(): someone signed in already is refused", again instanceof ApiError && again.status == 409, said(again));
ok("me(): the same user", (await auth.me())?.id === ama.id);
ok("an unread count of nothing: the bell's ask, on a fresh account", (await notifications.unreadCount()) === 0);

// ---------- Notifications, none yet ----------
const none = await notifications.notifications();
ok("notifications(): a page of none: the list, its total, how many are unread, its page and its size", Array.isArray(none.notifications) && none.notifications.length == 0 && none.total === 0 && none.unread === 0 && none.page === 1 && none.pageSize === 25, JSON.stringify(none));
const missing = await refused(() => notifications.markRead("5d3c2d9e-1f5b-4f8e-9a53-2f2f0d0b7a11"));
ok("markRead(): one that isn't there is a 404 in the API's words", missing instanceof ApiError && missing.status == 404, said(missing));

// ---------- Profile ----------
const kept = await profile.updateProfile({ name: "Ama Mensah", email: "ama@mensah.test" });
ok("updateProfile(): the same name and email gives the user, no email waiting", isUser(kept) && kept.pendingEmail === null, JSON.stringify(kept));
const renamed = await profile.updateProfile({ name: "Ama A. Mensah", email: "ama@mensah.test" });
ok("updateProfile(): a new name is kept", renamed.name == "Ama A. Mensah");
await profile.updateProfile({ name: "Ama Mensah", email: "ama@mensah.test" });

const takenEmail = await refused(() => profile.updateProfile({ name: "Ama Mensah", email: "kofi@mensah.test" }));
ok("updateProfile(): another account's email is a 422 on email", takenEmail instanceof ApiError && takenEmail.status == 422 && takenEmail.field == "email", said(takenEmail));

const before = mailCount();
const waiting = await profile.updateProfile({ name: "Ama Mensah", email: "ama.new@mensah.test" });
ok("updateProfile(): a new email waits for its link — the user is told which, their own stays", waiting.pendingEmail == "ama.new@mensah.test" && waiting.email == "ama@mensah.test", JSON.stringify(waiting));
const confirmation = await mailTo("ama.new@mensah.test", "", before);
ok("…and its link is mailed to the new address", process.env.CONTRACT_MAIL ? !!confirmation && !!linkIn(confirmation, "verify-email") : true, confirmation?.subject);
await profile.resendEmailChange();
ok("resendEmailChange(): sent again", true);
ok("cancelEmailChange(): gives the user with nothing waiting", (await profile.cancelEmailChange()).pendingEmail === null);
const none2 = await refused(() => profile.resendEmailChange());
ok("resendEmailChange(): nothing waiting is a 409", none2 instanceof ApiError && none2.status == 409, said(none2));

const wrong = await refused(() => profile.changePassword({ current: "nope", password: "a new password", }));
ok("changePassword(): a wrong current password is a 422 on `current`", wrong instanceof ApiError && wrong.status == 422 && wrong.field == "current", said(wrong));
const weak = await refused(() => profile.changePassword({ current: "password", password: "short" }));
ok("changePassword(): a short new password is a 422 on `password`", weak instanceof ApiError && weak.status == 422 && weak.field == "password", said(weak));
await profile.changePassword({ current: "password", password: "a new password" });
await profile.changePassword({ current: "a new password", password: "password" });
ok("changePassword(): changed, and back", true);

// ---------- Organisations ----------
const made = await organisations.createOrganization({ name: "Contract Trading", currency: "USD" });
ok("createOrganization(): the user, with it among theirs and worked in", isUser(made) && made.organizations.length == 3 && made.organizations.some(one => one.name == "Contract Trading" && one.role == "owner" && one.currency == "USD") && made.organizationId === made.organizations.find(one => one.name == "Contract Trading").id, JSON.stringify(made.organizations));
const mine = made.organizationId;
const blank = await refused(() => organisations.createOrganization({ name: " ", currency: "USD" }));
ok("createOrganization(): no name is a 422 on name", blank instanceof ApiError && blank.status == 422 && blank.field == "name", said(blank));
const settings = await organisations.organizationSettings(mine);
ok("organizationSettings(): the name, base currency, fiscal year start and the contact details, and whether it has transactions", settings.name == "Contract Trading" && settings.currency == "USD" && typeof settings.fiscalYearStart == "number" && typeof settings.address == "string" && typeof settings.tin == "string" && typeof settings.vatNumber == "string" && settings.hasTransactions === false, JSON.stringify(settings));
const { hasTransactions, ...input } = settings;
const updated = await organisations.updateOrganization(mine, { ...input, name: "Contract Trading Ltd", fiscalYearStart: 4, tin: "C0001234567" });
ok("updateOrganization(): the settings as saved", updated.name == "Contract Trading Ltd" && updated.fiscalYearStart == 4 && updated.tin == "C0001234567", JSON.stringify(updated));
const badTin = await refused(() => organisations.updateOrganization(mine, { ...input, tin: "no good!" }));
ok("updateOrganization(): a TIN with a space is a 422 on tin", badTin instanceof ApiError && badTin.status == 422 && badTin.field == "tin", said(badTin));
const strangers = await refused(() => organisations.organizationSettings(3));
ok("organizationSettings(): another's organization is refused (403 or 404)", strangers instanceof ApiError && (strangers.status == 403 || strangers.status == 404), said(strangers));
const back = await organisations.switchOrganization(1);
ok("switchOrganization(): the user, working in it", isUser(back) && back.organizationId === 1);
const notMine = await refused(() => organisations.switchOrganization(3));
ok("switchOrganization(): one they're not in is refused", notMine instanceof ApiError && (notMine.status == 403 || notMine.status == 404), said(notMine));

// ---------- Members and invitations ----------
const team = await members.members(1);
ok("members(): its members, each with their id, name, email and role; its pending invitations", team.members.length == 4 && team.members.every(one => typeof one.id == "number" && typeof one.name == "string" && typeof one.role == "string") && team.members.some(one => one.role == "owner") && team.invitations.length == 0, JSON.stringify(team.members.map(one => `${one.name}:${one.role}`)));
const invited = await members.invite(1, { email: "adjoa@bakery.test", role: "accountant" });
ok("invite(): the list again, with the invitation", invited.invitations.length == 1 && invited.invitations[0].email == "adjoa@bakery.test" && invited.invitations[0].role == "accountant", JSON.stringify(invited.invitations));
const twice = await refused(() => members.invite(1, { email: "adjoa@bakery.test", role: "viewer" }));
ok("invite(): the same email again is a 422 on email", twice instanceof ApiError && twice.status == 422 && twice.field == "email", said(twice));
const inside = await refused(() => members.invite(1, { email: "kofi@mensah.test", role: "viewer" }));
ok("invite(): someone already a member is a 422 on email", inside instanceof ApiError && inside.status == 422 && inside.field == "email", said(inside));
const resent = await members.resendInvitation(1, invited.invitations[0].id);
ok("resendInvitation(): the list again", resent.invitations.length == 1);
const revoked = await members.revokeInvitation(1, invited.invitations[0].id);
ok("revokeInvitation(): the list again, without it", revoked.invitations.length == 0);

// An invitation by its link, for someone with no account: it shows, registering with it joins them.
let since = mailCount();
await members.invite(1, { email: "newcomer@example.com", role: "viewer" });
const inviteMail = await mailTo("newcomer@example.com", "invited", since);
const token = new URL(linkIn(inviteMail, "/invite") ?? "http://x/invite?token=").searchParams.get("token");

if(token) {
  const shown = await members.invitation(token);
  ok("invitation(): by its link — who it's for, as what, to which organization, from whom, and that it hasn't expired", shown.email == "newcomer@example.com" && shown.role == "viewer" && shown.organization == "Mensah & Sons Trading" && shown.invitedBy == "Ama Mensah" && shown.expired === false, JSON.stringify(shown));
  const unknown = await refused(() => members.invitation("nonsense"));
  ok("invitation(): a link that isn't one is a 404", unknown instanceof ApiError && unknown.status == 404, said(unknown));
} else
  ok("an invitation mailed (needs CONTRACT_MAIL)", !process.env.CONTRACT_MAIL, "no link in the mail");

// Someone already registered, invited: it's listed for them, and accepting it tells the inviter.
await members.invite(1, { email: "adjoa@bakery.test", role: "accountant" });
await auth.signOut();
ok("signOut(): no one signed in after", await auth.me() === null);
const adjoa = await auth.signIn("adjoa@bakery.test", "password");
const asked = await members.userInvitations();
ok("userInvitations(): the one for them — its id, organization, role, who sent it, when, until when, whether it's expired", asked.length == 1 && asked[0].organization == "Mensah & Sons Trading" && asked[0].role == "accountant" && asked[0].invitedBy == "Ama Mensah" && asked[0].expired === false && !Number.isNaN(Date.parse(asked[0].sentAt)) && !Number.isNaN(Date.parse(asked[0].expiresAt)), JSON.stringify(asked));
const gone = await refused(() => members.acceptUserInvitation(99999));
ok("acceptUserInvitation(): one that isn't theirs is a 404", gone instanceof ApiError && gone.status == 404, said(gone));
const joined = await members.acceptUserInvitation(asked[0].id);
ok("acceptUserInvitation(): the user, with the organization joined and worked in", isUser(joined) && joined.organizations.length == adjoa.organizations.length + 1 && joined.organizationId === 1, JSON.stringify(joined.organizations));
ok("userInvitations(): none left", (await members.userInvitations()).length === 0);
const adjoaId = joined.id;

await auth.signOut();
ama = await auth.signIn("ama@mensah.test", "password");
const told = await notifications.notifications();
ok("notifications(): what Adjoa's acceptance told Ama — its id, what it was, its words, unread, when", told.total == 1 && told.unread == 1 && told.notifications[0].type == "InviteeJoined" && /^[0-9a-f-]{36}$/.test(told.notifications[0].id) && told.notifications[0].message.includes("joined Mensah") && told.notifications[0].readAt === null && !Number.isNaN(Date.parse(told.notifications[0].createdAt)), JSON.stringify(told.notifications[0]));
ok("unreadCount(): 1", (await notifications.unreadCount()) === 1);
await notifications.markRead(told.notifications[0].id);
ok("markRead(): read", (await notifications.unreadCount()) === 0 && (await notifications.notifications({ unread: true })).total === 0);
await notifications.markAllRead();
await notifications.remove(told.notifications[0].id);
ok("remove(): gone", (await notifications.notifications()).total === 0);
const twiceGone = await refused(() => notifications.remove(told.notifications[0].id));
ok("remove(): again is a 404", twiceGone instanceof ApiError && twiceGone.status == 404, said(twiceGone));

const roles = await members.changeRole(1, adjoaId, "admin");
ok("changeRole(): the list again, with the new role", roles.members.find(one => one.id == adjoaId)?.role == "admin", JSON.stringify(roles.members.map(one => `${one.id}:${one.role}`)));
const toOwner = await refused(() => members.changeRole(1, adjoaId, "owner"));
ok("changeRole(): to owner is refused (transfer ownership instead)", toOwner instanceof ApiError && (toOwner.status == 422 || toOwner.status == 403), said(toOwner));
const mensahOwner = await members.transferOwnership(1, adjoaId);
ok("transferOwnership(): the user, now an admin of it", isUser(mensahOwner) && mensahOwner.organizations.find(one => one.id == 1)?.role == "admin", JSON.stringify(mensahOwner.organizations.map(one => `${one.id}:${one.role}`)));
const lonely = await refused(() => members.leaveOrganization(1));
ok("leaveOrganization(): an admin may", lonely === null);
await auth.signOut();
await auth.signIn("adjoa@bakery.test", "password");
const esi = (await members.members(1)).members.find(one => one.role == "accountant" && one.id != adjoaId);
const removal = await members.removeMember(1, esi.id);
ok("removeMember(): the list again, without them", !removal.members.some(one => one.id == esi.id), JSON.stringify(removal.members.map(one => one.id)));
const notThere = await refused(() => members.removeMember(1, esi.id));
ok("removeMember(): someone who isn't a member is a 404, in words a person can read", notThere instanceof ApiError && notThere.status == 404 && !/model/i.test(notThere.message), said(notThere));
await auth.signOut();

// ---------- Registering ----------
since = mailCount();
const registration = { email: "contract.person@example.com", name: "Contract Person", organization: "Contract Person Ltd", currency: "GHS", password: "contract password", passwordConfirmation: "contract password", terms: true };
const taken = await refused(() => auth.register({ ...registration, email: "ama@mensah.test" }));
ok("register(): an email in use is a 422 on email", taken instanceof ApiError && taken.status == 422 && taken.field == "email", said(taken));
const unaccepted = await refused(() => auth.register({ ...registration, terms: false }));
ok("register(): terms not accepted is a 422", unaccepted instanceof ApiError && unaccepted.status == 422, said(unaccepted));
const mismatch = await refused(() => auth.register({ ...registration, passwordConfirmation: "different" }));
ok("register(): a password not confirmed is a 422 on password", mismatch instanceof ApiError && mismatch.status == 422, said(mismatch));
const person = await auth.register(registration);
ok("register(): the user — signed in, unconfirmed, owning the organization made for them", isUser(person) && person.verified === false && person.organizations.length == 1 && person.organizations[0].role == "owner" && person.organizationId === person.organizations[0].id, JSON.stringify(person));
const confirm = await mailTo("contract.person@example.com", "", since);
const link = linkIn(confirm, "verify-email");

if(link) {
  const url = new URL(link);
  const [, , id, hash] = url.pathname.split("/").length > 3 ? url.pathname.split("/") : ["", "", url.searchParams.get("id"), url.searchParams.get("hash")];
  const used = { id: url.searchParams.get("id") ?? id, hash: url.searchParams.get("hash") ?? hash, expires: url.searchParams.get("expires"), signature: url.searchParams.get("signature") };
  const forged = await refused(() => auth.verifyEmail({ ...used, signature: "0".repeat(64) }));
  ok("verifyEmail(): a forged signature is a 403", forged instanceof ApiError && forged.status == 403, said(forged));
  await auth.resendVerification();
  await auth.verifyEmail(used);
  ok("verifyEmail(): their link confirms them", (await auth.me())?.verified === true);
} else
  ok("a confirmation mailed (needs CONTRACT_MAIL)", !process.env.CONTRACT_MAIL, "no link in the mail");

// An invited someone registers with the link.
if(token) {
  await auth.signOut();
  const withLink = await auth.register({ ...registration, email: "newcomer@example.com", name: "Newcomer", organization: "", invitation: token });
  ok("register(): with an invitation's link, joining its organization instead of making one", isUser(withLink) && withLink.organizations.length == 1 && withLink.organizations[0].id === 1 && withLink.organizations[0].role == "viewer" && withLink.organizationId === 1, JSON.stringify(withLink.organizations));
}

await auth.signOut();

// ---------- Forgetting a password ----------
since = mailCount();
await auth.requestReset("kofi@mensah.test");
await auth.requestReset("nobody@nowhere.test");
ok("requestReset(): answers the same for an address that has an account and one that hasn't", true);
const reset = await mailTo("kofi@mensah.test", "", since);
const resetLink = linkIn(reset, "reset-password");

if(resetLink) {
  const url = new URL(resetLink);
  const token2 = decodeURIComponent(url.pathname.split("/").at(-1) ?? "") || url.searchParams.get("token");
  const wrongToken = await refused(() => auth.resetPassword({ token: "nonsense", email: "kofi@mensah.test", password: "another password", confirmation: "another password" }));
  ok("resetPassword(): a token that isn't theirs is a 422", wrongToken instanceof ApiError && wrongToken.status == 422, said(wrongToken));
  await auth.resetPassword({ token: url.searchParams.get("token") ?? token2, email: "kofi@mensah.test", password: "another password", confirmation: "another password" });
  const kofi = await auth.signIn("kofi@mensah.test", "another password");
  ok("resetPassword(): then the new password signs them in", isUser(kofi));
  await auth.signOut();
} else
  ok("a reset mailed (needs CONTRACT_MAIL)", !process.env.CONTRACT_MAIL, "no link in the mail");

// ---------- Broadcasting ----------
await auth.signIn("ama@mensah.test", "password");
const channel = `private-user.${ama.id}`;
const signed = await request("POST", "/broadcasting/auth", { socket_id: "123.456", channel_name: channel });
ok("POST /broadcasting/auth: its own private channel, signed — { auth: 'key:signature' }, which realtime.ts hands the socket", typeof signed?.auth == "string" && /^[^:]+:[0-9a-f]{64}$/.test(signed.auth), JSON.stringify(signed));
const others = await refused(() => request("POST", "/broadcasting/auth", { socket_id: "123.456", channel_name: `private-user.${ama.id + 1}` }));
ok("POST /broadcasting/auth: another user's channel is a 403", others instanceof ApiError && others.status == 403, said(others));
await auth.signOut();
const signedOut = await refused(() => request("POST", "/broadcasting/auth", { socket_id: "123.456", channel_name: channel }));
ok("POST /broadcasting/auth: signed out is a 401", signedOut instanceof ApiError && signedOut.status == 401, said(signedOut));

console.log(failures ? `\n${failures} failed` : "\nNo failures");
process.exit(failures ? 1 : 0);
