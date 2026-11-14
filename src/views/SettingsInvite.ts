/*
 * Invite someone (S9): /settings/members/invite ("settings.members.invite"),
 * for the organization's owner and admins (its route middleware, S11). A
 * page, as Ledger's forms are (G4): an email, and a role — admin, accountant
 * or viewer, each described (S5); ownership is transferred, not given.
 * Sending it goes back to Members, where it waits with its 7 days. The API's
 * answer about a field (someone already in, or invited already) shows on it,
 * anything else as a toast (A4). Leaving with an email typed and not sent
 * asks first (S4).
 */
import { defineComponent, reactive, ref, useRouter } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import type { InvitationInput, Role } from "@/api/stub";
import TextField from "@/components/TextField.mana";
import { useUnsavedChanges } from "@/composables/unsaved";
import { ROLES } from "@/shared/roles";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";

const ROLE_OPTIONS: readonly Role[] = ["admin", "accountant", "viewer"];

export default defineComponent({
  name: "SettingsInvite",
  components: {
    TextField,
  },
  setup() {
    const router = useRouter();
    const sessionStore = useSession();
    const toastStore = useToasts();

    const form = reactive<InvitationInput>({ email: "", role: "accountant" });
    const errors = reactive<{ email?: string; role?: string }>({});
    const sending = ref(false);
    const sent = ref(false);

    useUnsavedChanges(() => !sent.value && form.email.trim() != "");

    async function submit() {
      errors.email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim()) ? undefined : "Enter an email like name@company.com.";
      errors.role = undefined;

      if(errors.email || sending.value)
        return;

      sending.value = true;

      try {
        await api.invite({ email: form.email.trim(), role: form.role });
        sent.value = true;
        await router.push({ name: "settings.members" });
      } catch(error) {
        if(error instanceof ApiError && (error.field == "email" || error.field == "role"))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't send the invitation", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        sending.value = false;
      }
    }

    return {
      ROLES,
      ROLE_OPTIONS,
      errors,
      form,
      sending,
      sessionStore,
      submit,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="{ name: 'settings.members' }">← Members</RouterLink>
<div class="page-head"><h1>Invite someone</h1></div>

<form class="card form-narrow" novalidate :class="{ 'is-submitting': sending }" @submit.prevent="submit">
  <p class="lead">They'll get a link to join {{ sessionStore.organization?.name }}. It works for 7 days.</p>

  <TextField id="invite-email" type="email" label="Email" autocomplete="off" placeholder="name@company.com" :error="errors.email" m-model="form.email" />

  <fieldset class="roles" aria-describedby="invite-role-error">
    <legend>Role</legend>
    <label class="role-option" m-for="role in ROLE_OPTIONS">
      <input type="radio" name="invite-role" :value="role" m-model="form.role">
      <b>{{ ROLES[role].label }}</b>
      <span>{{ ROLES[role].description }}</span>
    </label>
    <p class="error" id="invite-role-error" m-if="errors.role">{{ errors.role }}</p>
  </fieldset>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="sending">{{ sending ? "Sending…" : "Send invitation" }}</button>
    <RouterLink class="btn" :to="{ name: 'settings.members' }">Cancel</RouterLink>
  </div>
</form>
`,
});
