/*
 * The forgot-password page, at /forgot-password (A5): asks for an email and
 * says a link is on its way. It says the same whether or not the email has
 * an account, so the page can't be used to find out who has one. The link
 * leads to /reset-password.
 *
 * Components used: AppLogo, TextField, Button.
 */
import { defineComponent, ref } from "@ighx/mana";

import * as api from "@/api/stub";
import AppLogo from "@/components/AppLogo.mana";
import Button from "@/components/Button.mana";
import TextField from "@/components/TextField.mana";
import { useToasts } from "@/stores/toasts";

export default defineComponent({
  components: {
    AppLogo,
    Button,
    TextField,
  },
  setup() {
    const toastStore = useToasts();
    
    const email = ref("");
    const error = ref<string | null>(null);
    const sentTo = ref<string | null>(null);
    const submitting = ref(false);

    async function submit() {
      error.value = email.value ? null : "Enter your email.";

      if(error.value)
        return;

      submitting.value = true;
      toastStore.clear();

      try {
        await api.requestReset(email.value);
        sentTo.value = email.value;
      } catch {
        toastStore.error("Couldn't send the link", "Something went wrong. Try again.");
      } finally {
        submitting.value = false;
      }
    }

    return {
      email,
      error,
      sentTo,
      submitting,
      submit,
    };
  },
  template: /* HTML */ `
<div class="auth">
  <AppLogo />

  <h1>Reset your password</h1>

  <Template m-if="sentTo">
    <div class="notice" role="status">
      If an account exists for <strong>{{ sentTo }}</strong>, we've sent it a link to set a new password.
    </div>

    <p class="switch">
      <RouterLink to="/login">Back to sign in</RouterLink>
    </p>
  </Template>

  <Template m-else>
    <p class="lead">Enter your account's email and we'll send you a link to set a new password.</p>

    <form novalidate :class="{ 'is-submitting': submitting }" :aria-busy="submitting" @submit.prevent="submit">
      <TextField id="forgot-email" name="email" label="Email" type="email" autocomplete="email" placeholder="name@company.com" :error="error" m-model="email" />

      <div class="submit">
        <Button type="submit" :label="submitting ? 'Sending…' : 'Send link'" :disabled="submitting" />
      </div>
    </form>

    <p class="switch">
      Remembered it?
      <RouterLink to="/login">Sign in</RouterLink>
    </p>
  </Template>
</div>
`,
});
