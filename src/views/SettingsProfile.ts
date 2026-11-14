/*
 * Settings › Profile (S13): /settings/profile ("settings.profile"), for
 * everyone.
 *
 * Your details: your name, and your email, which changes only once a link
 * sent to the new address is opened (S3); until then the old one signs in,
 * and the page says what's waiting, with Resend and Cancel the change. Save
 * changes is on once something changed; what the API answers replaces the
 * session's user (S15), so the top bar follows, and "Saved." shows (toasts are
 * for errors, A4).
 * Password: the current one, a new one and its confirmation, checked as on
 * sign-up (A6), the API having the last word.
 * Your organizations, with your role in each and Leave for those you don't
 * own (S10), confirmed first; leaving the one you're in moves you to another
 * (C19 starts its pages afresh).
 * Leaving the page with something typed and not saved asks first (S4).
 */
import { computed, defineComponent, reactive, ref, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import type { Membership } from "@/api/stub";
import TextField from "@/components/TextField.mana";
import { useUnsavedChanges } from "@/composables/unsaved";
import { ROLES } from "@/shared/roles";
import { useConfirm } from "@/stores/confirm";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";

export default defineComponent({
  name: "SettingsProfile",
  components: {
    TextField,
  },
  setup() {
    const sessionStore = useSession();
    const confirmStore = useConfirm();
    const toastStore = useToasts();

    const details = reactive({ name: "", email: "" });
    const detailErrors = reactive<{ name?: string; email?: string }>({});
    const savingDetails = ref(false);
    const detailsSaved = ref(false);
    const emailSent = ref<string | null>(null);

    const password = reactive({ current: "", password: "", confirm: "" });
    const passwordErrors = reactive<{ current?: string; password?: string; confirm?: string }>({});
    const savingPassword = ref(false);
    const passwordSaved = ref(false);

    // The form starts from the user, and again when they change (saved, or confirmed elsewhere).
    watch(() => sessionStore.user, user => {
      details.name = user?.name ?? "";
      details.email = user?.email ?? "";
    }, { immediate: true });

    const detailsChanged = computed(() => details.name != (sessionStore.user?.name ?? "") || details.email.trim().toLowerCase() != (sessionStore.user?.email ?? ""));
    const passwordTyped = computed(() => !!(password.current || password.password || password.confirm));

    useUnsavedChanges(() => detailsChanged.value || passwordTyped.value);

    // A new change hides "Saved.".
    watch(() => [details.name, details.email], () => detailsSaved.value = false);
    watch(passwordTyped, typed => {
      if(typed)
        passwordSaved.value = false;
    });

    function failed(title: string, error: unknown) {
      toastStore.error(title, error instanceof ApiError ? error.message : "Something went wrong. Try again.");
    }

    async function saveDetails() {
      detailErrors.name = details.name.trim() ? undefined : "Enter your name.";
      detailErrors.email = details.email.trim() ? undefined : "Enter your email.";

      if(detailErrors.name || detailErrors.email || savingDetails.value)
        return;

      const email = details.email.trim().toLowerCase();
      const newEmail = email != sessionStore.user?.email;

      savingDetails.value = true;

      try {
        sessionStore.update(await api.updateProfile({ name: details.name, email }));
        emailSent.value = newEmail ? email : null;
        detailsSaved.value = true;
      } catch(error) {
        if(error instanceof ApiError && (error.field == "name" || error.field == "email"))
          detailErrors[error.field] = error.message;
        else
          failed("Couldn't save your details", error);
      } finally {
        savingDetails.value = false;
      }
    }

    async function resend() {
      try {
        await api.resendEmailChange();
        emailSent.value = sessionStore.user?.pendingEmail ?? null;
      } catch(error) {
        failed("Couldn't send the link", error);
      }
    }

    async function cancelChange() {
      try {
        sessionStore.update(await api.cancelEmailChange());
        emailSent.value = null;
      } catch(error) {
        failed("Couldn't cancel the change", error);
      }
    }

    async function savePassword() {
      passwordErrors.current = password.current ? undefined : "Enter your current password.";
      passwordErrors.password = password.password.length >= 8 ? undefined : "Use at least 8 characters.";
      passwordErrors.confirm = password.confirm == password.password ? undefined : "The passwords don't match.";

      if(passwordErrors.current || passwordErrors.password || passwordErrors.confirm || savingPassword.value)
        return;

      savingPassword.value = true;

      try {
        await api.changePassword({ current: password.current, password: password.password });
        password.current = password.password = password.confirm = "";
        passwordSaved.value = true;
      } catch(error) {
        if(error instanceof ApiError && (error.field == "current" || error.field == "password"))
          passwordErrors[error.field] = error.message;
        else
          failed("Couldn't change your password", error);
      } finally {
        savingPassword.value = false;
      }
    }

    async function leave(organization: Membership) {
      const yes = await confirmStore.ask({
        title: `Leave ${organization.name}?`,
        text: "You lose access to it at once. To come back, you'd need a new invitation.",
        confirm: "Leave",
        danger: true,
      });

      if(!yes)
        return;

      try {
        sessionStore.update(await api.leaveOrganization(organization.id));
      } catch(error) {
        failed(`Couldn't leave ${organization.name}`, error);
      }
    }

    return {
      ROLES,
      cancelChange,
      detailErrors,
      details,
      detailsChanged,
      detailsSaved,
      emailSent,
      leave,
      password,
      passwordErrors,
      passwordSaved,
      passwordTyped,
      resend,
      saveDetails,
      savePassword,
      savingDetails,
      savingPassword,
      sessionStore,
    };
  },
  template: /* HTML */ `
<div class="page-head"><h1>Profile</h1></div>

<form class="card form-narrow" novalidate aria-labelledby="details-title" :class="{ 'is-submitting': savingDetails }" @submit.prevent="saveDetails">
  <div class="card-head"><h2 id="details-title">Your details</h2></div>
  <TextField id="profile-name" label="Name" autocomplete="name" :error="detailErrors.name" m-model="details.name" />
  <TextField id="profile-email" type="email" label="Email" autocomplete="email" hint="Changing it sends a link to the new address; it changes once you open it." :error="detailErrors.email" m-model="details.email" />

  <div class="pending" role="status" m-if="sessionStore.user?.pendingEmail">
    <p m-if="emailSent">We sent a link to <b>{{ emailSent }}</b>. Your email changes once you open it; until then you sign in with {{ sessionStore.user?.email }}.</p>
    <p m-else>Waiting for you to confirm <b>{{ sessionStore.user?.pendingEmail }}</b>. Until you open the link we sent there, you sign in with {{ sessionStore.user?.email }}.</p>
    <span class="inline-actions">
      <button type="button" class="link-button" @click="resend()">Resend the link</button>
      <button type="button" class="link-button" @click="cancelChange()">Cancel the change</button>
    </span>
  </div>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="!detailsChanged || savingDetails">{{ savingDetails ? "Saving…" : "Save changes" }}</button>
    <span class="saved" role="status" m-if="detailsSaved && !detailsChanged">Saved.</span>
  </div>
</form>

<form class="card form-narrow" novalidate aria-labelledby="password-title" :class="{ 'is-submitting': savingPassword }" @submit.prevent="savePassword">
  <div class="card-head"><h2 id="password-title">Password</h2></div>
  <TextField id="profile-current" type="password" label="Current password" autocomplete="current-password" :error="passwordErrors.current" m-model="password.current" />
  <TextField id="profile-password" type="password" label="New password" autocomplete="new-password" hint="At least 8 characters." :error="passwordErrors.password" m-model="password.password" />
  <TextField id="profile-confirm" type="password" label="Confirm the new password" autocomplete="new-password" :error="passwordErrors.confirm" m-model="password.confirm" />
  <div class="form-foot">
    <button type="submit" class="btn" :disabled="!passwordTyped || savingPassword">{{ savingPassword ? "Changing…" : "Change password" }}</button>
    <span class="saved" role="status" m-if="passwordSaved && !passwordTyped">Password changed.</span>
  </div>
</form>

<section class="card form-narrow" aria-labelledby="organizations-title">
  <div class="card-head"><h2 id="organizations-title">Your organizations</h2></div>
  <table class="organizations">
    <tbody>
      <tr m-for="organization in sessionStore.user?.organizations ?? []" :key="organization.id">
        <td>{{ organization.name }}<span class="tag" m-if="organization.id == sessionStore.organization?.id">Current</span></td>
        <td>{{ ROLES[organization.role].label }}</td>
        <td class="actions">
          <span class="muted" m-if="organization.role == 'owner'">You own it</span>
          <button type="button" class="link-button danger" m-else @click="leave(organization)">Leave</button>
        </td>
      </tr>
    </tbody>
  </table>
</section>
`,
});
