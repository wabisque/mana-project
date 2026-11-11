/*
 * Accepting an invitation (S9): /invite?token=… ("invitation"), the link in
 * the invitation's email, open to anyone (no middleware), on its own like the
 * sign-in pages.
 *
 * It reads the invitation by its token, then says, by who's looking:
 *   signed in with the invited email — join it (Accept, which adds the
 *     organization to the account and opens its dashboard, S6) or Decline;
 *   signed out — sign in to accept (coming back here), or create an account
 *     with that email, which joins it at once;
 *   signed in as someone else — whom it's for, with signing out to use that
 *     account (and coming back here);
 *   after 7 days — that it has expired, and whom to ask for a new one.
 * A token that isn't (or is no longer) an invitation says so. Refusals show
 * as toasts (A4).
 */
import { computed, defineComponent, ref, resource, useRoute, useRouter } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import AppLogo from "@/components/AppLogo.mana";
import { ROLES } from "@/shared/roles";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";

export default defineComponent({
  name: "Invite",
  components: {
    AppLogo,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const sessionStore = useSession();
    const toastStore = useToasts();

    const token = computed(() => route.query.token ?? "");
    const details = resource(() => token.value ? api.invitation(token.value) : null);
    const busy = ref(false);

    // What the page shows, by the invitation and who's looking.
    const state = computed(() => {
      const data = details.data;

      if(!token.value)
        return "missing";

      if(details.error)
        return "invalid";

      if(!data)
        return "loading";

      if(data.expired)
        return "expired";

      if(!sessionStore.user)
        return "signed-out";

      return sessionStore.user.email == data.email ? "invited" : "someone-else";
    });

    // "an accountant", "a viewer".
    const roleText = computed(() => {
      const role = details.data?.role;

      return role ? `${role == "viewer" ? "a" : "an"} ${ROLES[role].label.toLowerCase()}` : "";
    });

    const back = computed(() => ({ name: "login", query: { redirect: route.fullPath } }));

    async function accept() {
      busy.value = true;

      try {
        sessionStore.update(await api.acceptInvitation(token.value));
        await router.replace({ name: "dashboard" });
      } catch(error) {
        toastStore.error("Couldn't accept the invitation", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    async function decline() {
      busy.value = true;

      try {
        await api.declineInvitation(token.value);
        await router.replace({ name: "dashboard" });
      } catch(error) {
        toastStore.error("Couldn't decline the invitation", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    // Signs out, then signs in again (with the invited account), coming back here.
    function useOtherAccount() {
      sessionStore.signOut();
      void router.replace(back.value);
    }

    return {
      accept,
      back,
      busy,
      decline,
      details,
      roleText,
      sessionStore,
      state,
      token,
      useOtherAccount,
    };
  },
  template: /* HTML */ `
<div class="auth invite">
  <AppLogo />

  <p class="lead" role="status" m-if="state == 'loading'">
    <span class="spin dark" aria-hidden="true"></span>Opening the invitation…
  </p>

  <Template m-else-if="state == 'invited'">
    <h1>Join {{ details.data.organization }}</h1>
    <p class="lead">{{ details.data.invitedBy }} invited you to join {{ details.data.organization }} as {{ roleText }}.</p>
    <div class="actions-stack">
      <button type="button" class="btn primary" :disabled="busy" @click="accept()">Accept and open {{ details.data.organization }}</button>
      <button type="button" class="btn" :disabled="busy" @click="decline()">Decline</button>
    </div>
    <p class="hint">You keep your other organizations; switch between them from the top bar.</p>
  </Template>

  <Template m-else-if="state == 'signed-out'">
    <h1>Join {{ details.data.organization }}</h1>
    <p class="lead">{{ details.data.invitedBy }} invited <b>{{ details.data.email }}</b> to join {{ details.data.organization }} as {{ roleText }}.</p>
    <div class="actions-stack">
      <RouterLink class="btn primary" :to="back">Sign in to accept</RouterLink>
      <RouterLink class="btn" :to="{ name: 'register', query: { invite: token } }">Create an account</RouterLink>
    </div>
    <p class="hint">Creating an account uses this email; you join {{ details.data.organization }} as soon as it's made.</p>
  </Template>

  <Template m-else-if="state == 'someone-else'">
    <h1>This invitation is for someone else</h1>
    <p class="lead">It was sent to <b>{{ details.data.email }}</b>, and you're signed in as {{ sessionStore.user?.email }}.</p>
    <div class="actions-stack">
      <button type="button" class="btn primary" @click="useOtherAccount()">Sign out and use that account</button>
      <RouterLink class="btn" :to="{ name: 'dashboard' }">Go to your dashboard</RouterLink>
    </div>
  </Template>

  <Template m-else-if="state == 'expired'">
    <h1>This invitation has expired</h1>
    <p class="lead">Invitations work for 7 days. Ask {{ details.data.invitedBy }} to send you a new one.</p>
    <RouterLink class="btn" to="/">Go to Ledger</RouterLink>
  </Template>

  <Template m-else>
    <h1>This invitation isn't valid</h1>
    <div class="alert" role="alert">{{ state == "missing" ? "This page needs the link from your invitation email." : "It may have been revoked, or used already. Ask whoever invited you to send a new one." }}</div>
    <RouterLink class="btn" to="/">Go to Ledger</RouterLink>
  </Template>
</div>
`,
});
