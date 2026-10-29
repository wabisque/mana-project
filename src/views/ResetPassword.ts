/*
 * The reset-password page, at /reset-password?token=… (A5), where the link in
 * the email leads: a new password and its confirmation (A6). Without a token,
 * or with an expired one, it points back to /forgot-password.
 *
 * Components used: AppLogo, TextField, Button.
 */
import {
  computed,
  defineComponent,
  reactive,
  ref,
  useRoute,
} from "@ighx/mana";

import * as api from "@/api";
import { ApiError } from "@/api";
import AppLogo from "@/components/AppLogo";
import Button from "@/components/Button";
import TextField from "@/components/TextField";

export default defineComponent({
  components: {
    AppLogo,
    Button,
    TextField,
  },
  setup() {
    const route = useRoute();
    const token = computed(() => route.query.token ?? "");
    const form = reactive({ password: "", confirm: "" });
    const errors = reactive<{ password?: string; confirm?: string }>({});
    const serverError = ref<string | null>(null);
    const done = ref(false);
    const submitting = ref(false);

    async function submit() {
      errors.password = form.password.length >= 8 ? undefined : "Use at least 8 characters.";
      errors.confirm = !form.confirm ? "Enter your new password again."
        : form.confirm != form.password ? "The passwords don't match."
        : undefined;

      if(errors.password || errors.confirm)
        return;

      submitting.value = true;
      serverError.value = null;

      try {
        await api.resetPassword(token.value, form.password);
        done.value = true;
      } catch(error) {
        if(error instanceof ApiError && error.field == "password")
          errors.password = error.message;
        else
          serverError.value = error instanceof ApiError ? error.message : "Something went wrong. Try again.";
      } finally {
        submitting.value = false;
      }
    }

    return {
      token,
      form,
      errors,
      serverError,
      done,
      submitting,
      submit,
    };
  },
  template: /* HTML */ `
<div class="auth">
  <AppLogo />

  <h1>Set a new password</h1>

  <Template m-if="!token">
    <div class="alert" role="alert">
      This page needs the link from your reset email.
      <RouterLink to="/forgot-password">Ask for a new link</RouterLink>.
    </div>
  </Template>

  <Template m-else-if="done">
    <div class="notice" role="status">Your password has been changed.</div>

    <p class="switch">
      <RouterLink to="/login">Sign in with your new password</RouterLink>
    </p>
  </Template>

  <Template m-else>
    <div class="alert" role="alert" m-if="serverError">
      {{ serverError }}
      <RouterLink to="/forgot-password">Ask for a new link</RouterLink>.
    </div>

    <form novalidate :class="{ 'is-submitting': submitting }" :aria-busy="submitting" @submit.prevent="submit">
      <TextField id="reset-password" name="password" label="New password" type="password" autocomplete="new-password" hint="At least 8 characters." :error="errors.password" m-model="form.password" />

      <TextField id="reset-confirm" name="confirm" label="Confirm new password" type="password" autocomplete="new-password" :error="errors.confirm" m-model="form.confirm" />

      <div class="submit">
        <Button type="submit" :label="submitting ? 'Saving…' : 'Set password'" :disabled="submitting" />
      </div>
    </form>
  </Template>
</div>
`,
});
