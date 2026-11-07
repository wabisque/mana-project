/*
 * Settings › Members (S5, S9, S10): /settings/members ("settings.members"),
 * for the organization's owner and admins (its route middleware, S11).
 *
 * Everyone in the organization, with their role. The owner and admins change
 * a role from its select, which applies at once and says so, and remove
 * someone, confirmed first; never the owner, nor themselves, and an admin
 * never another admin. Only the owner sees Make owner on an admin's row,
 * which hands ownership over, confirmed first; the owner becomes an admin
 * (the session's user follows, S15).
 * Then the invitations waiting, each with its role, who sent it and when it
 * expires (7 days, S9), and Resend and Revoke. Invite someone opens a page of
 * its own.
 * It loads with resource(), reading the organization you're in; each change
 * answers with the list as it now is. Refusals show as toasts (A4).
 */
import { computed, defineComponent, ref, resource, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import type { Invitation, Member, MemberList, Role } from "@/api/stub";
import { ROLES } from "@/shared/roles";
import { useConfirm } from "@/stores/confirm";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";
import { fullDate } from "@/utilities/format";

// The roles a member can be given; ownership is transferred instead.
const ROLE_OPTIONS: readonly Role[] = ["admin", "accountant", "viewer"];

export default defineComponent({
  name: "SettingsMembers",
  setup() {
    const sessionStore = useSession();
    const confirmStore = useConfirm();
    const toastStore = useToasts();

    const loaded = resource(() => sessionStore.organization?.id == null ? null : api.members());
    // The list as the last change answered it, else as loaded.
    const changed = ref<MemberList | null>(null);
    const list = computed(() => changed.value ?? loaded.data);
    const status = ref("");
    const busy = ref(false);

    watch(() => loaded.data, () => changed.value = null);

    const owner = computed(() => sessionStore.role == "owner");

    // Whether you can change or remove a member (S10).
    function manageable(member: Member) {
      return !member.you && member.role != "owner" && (owner.value || member.role != "admin");
    }

    function article(role: Role) {
      return role == "admin" || role == "accountant" || role == "owner" ? "an" : "a";
    }

    async function run(work: () => Promise<MemberList>, title: string, done: string) {
      if(busy.value)
        return false;

      busy.value = true;

      try {
        changed.value = await work();
        status.value = done;

        return true;
      } catch(error) {
        toastStore.error(title, error instanceof ApiError ? error.message : "Something went wrong. Try again.");

        return false;
      } finally {
        busy.value = false;
      }
    }

    // A role chosen in a member's select applies at once; a refusal puts the select back.
    async function changeRole(member: Member, event: Event) {
      const select = event.target;

      if(!(select instanceof HTMLSelectElement))
        return;

      const chosen = select.value;
      const role = ROLE_OPTIONS.find(option => option == chosen);

      if(!role || role == member.role)
        return;

      if(!await run(() => api.changeRole(member.email, role), "Couldn't change the role", `${member.name} is now ${article(role)} ${ROLES[role].label.toLowerCase()}.`))
        select.value = member.role;
    }

    async function remove(member: Member) {
      const yes = await confirmStore.ask({
        title: `Remove ${member.name}?`,
        text: `They lose access to ${sessionStore.organization?.name ?? "the organization"} at once. The entries they recorded stay, with their name on them.`,
        confirm: "Remove",
        danger: true,
      });

      if(yes)
        await run(() => api.removeMember(member.email), "Couldn't remove them", `${member.name} has been removed.`);
    }

    async function transfer(member: Member) {
      const yes = await confirmStore.ask({
        title: `Make ${member.name} the owner?`,
        text: "You'll become an admin. Only the owner can transfer ownership, and only to an admin.",
        confirm: "Transfer ownership",
      });

      if(!yes || busy.value)
        return;

      busy.value = true;

      try {
        sessionStore.update(await api.transferOwnership(member.email));
        status.value = `${member.name} is now the owner; you're an admin.`;
        loaded.reload();
      } catch(error) {
        toastStore.error("Couldn't transfer ownership", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    function resend(invitation: Invitation) {
      void run(() => api.resendInvitation(invitation.token), "Couldn't resend the invitation", `The invitation went to ${invitation.email} again.`);
    }

    function revoke(invitation: Invitation) {
      void run(() => api.revokeInvitation(invitation.token), "Couldn't revoke the invitation", `The invitation to ${invitation.email} is revoked.`);
    }

    return {
      ROLES,
      ROLE_OPTIONS,
      busy,
      changeRole,
      fullDate,
      list,
      loaded,
      manageable,
      owner,
      remove,
      resend,
      revoke,
      status,
      transfer,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>Members</h1>
  <div class="spacer"></div>
  <RouterLink class="btn primary" :to="{ name: 'settings.members.invite' }">Invite someone</RouterLink>
</div>

<p class="status-line" role="status">{{ status }}</p>

<div class="alert" role="alert" m-if="loaded.error && !list">
  We couldn't load the members.
  <button type="button" class="link-button" @click="loaded.reload()">Try again</button>.
</div>

<div class="card" aria-busy="true" aria-label="Loading the members" m-else-if="!list">
  <span class="skeleton" style="width:30%;height:14px"></span>
  <span class="skeleton" style="width:100%;height:140px;margin-top:12px"></span>
</div>

<Template m-else>
  <section class="card" aria-labelledby="members-title" :aria-busy="busy">
    <div class="card-head"><h2 id="members-title">Everyone in it</h2><span class="muted">{{ list.members.length }}</span></div>
    <div class="table-wrap">
      <table class="members">
        <thead>
          <tr><th scope="col">Name</th><th scope="col">Role</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr>
        </thead>
        <tbody>
          <tr m-for="member in list.members" :key="member.email">
            <td class="who">{{ member.name }}<span m-if="member.you"> (you)</span><small>{{ member.email }}</small></td>
            <td>
              <select :aria-label="'Role for ' + member.name" :value="member.role" :disabled="busy" m-if="manageable(member)" @change="changeRole(member, $event)">
                <option m-for="role in ROLE_OPTIONS" :value="role">{{ ROLES[role].label }}</option>
              </select>
              <span m-else>{{ ROLES[member.role].label }}</span>
            </td>
            <td class="actions">
              <button type="button" class="link-button" m-if="owner && member.role == 'admin'" :disabled="busy" @click="transfer(member)">Make owner</button>
              <button type="button" class="link-button danger" m-if="manageable(member)" :disabled="busy" @click="remove(member)">Remove</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="card" aria-labelledby="invitations-title">
    <div class="card-head"><h2 id="invitations-title">Invitations waiting</h2></div>
    <p class="empty" m-if="!list.invitations.length">None. Invite someone to share the books.</p>
    <table class="members" m-else>
      <tbody>
        <tr m-for="invitation in list.invitations" :key="invitation.token">
          <td class="who">{{ invitation.email }}<small>{{ ROLES[invitation.role].label }} · sent by {{ invitation.invitedBy }} on {{ fullDate(invitation.sentAt) }} · expires {{ fullDate(invitation.expiresAt) }}</small></td>
          <td class="actions">
            <button type="button" class="link-button" :disabled="busy" @click="resend(invitation)">Resend</button>
            <button type="button" class="link-button danger" :disabled="busy" @click="revoke(invitation)">Revoke</button>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</Template>
`,
});
