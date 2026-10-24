/*
 * Root component: the sign-in page (/login in the wireframe).
 * The other auth screens wait until routing becomes the focus (C5).
 *
 * Components used: AppLogo, TextField, Button, registered locally below (C1).
 *
 * setup() hands the template:
 *   email, password   string refs, bound with m-model
 *   errors            reactive { email?: string; password?: string }
 *   serverError       string | null ref (wrong credentials)
 *   submitting        boolean ref
 *   submit()          validates, then signs in
 */
import { defineComponent, reactive, ref } from "@ighx/mana";

import AppLogo from "@/components/AppLogo";
import Button from "@/components/Button";
import TextField from "@/components/TextField";

// Stands in for Ledger's API until it exists: after a short wait, only the password "password" works.
function signIn(_email: string, password: string) {
  return new Promise<void>((resolve, reject) => {
    setTimeout(() => password == "password" ? resolve() : reject(new Error("Wrong credentials.")), 600);
  });
}

export default defineComponent({
  components: {
    AppLogo,
    Button,
    TextField,
  },
  setup() {
    const email = ref("");
    const password = ref("");
    const errors = reactive<{ email?: string; password?: string }>({});
    const serverError = ref<string | null>(null);
    const submitting = ref(false);

    async function submit() {
      errors.email = email.value ? undefined : "Enter your email.";
      errors.password = password.value ? undefined : "Enter your password.";

      if(errors.email || errors.password)
        return;

      submitting.value = true;
      serverError.value = null;

      try {
        await signIn(email.value, password.value);
      } catch {
        serverError.value = "Wrong email or password.";
      } finally {
        submitting.value = false;
      }
    }

    return {
      email,
      password,
      errors,
      serverError,
      submitting,
      submit,
    };
  },
  template: /* HTML */ `
<div class="auth">
  <AppLogo />
  <h1>Sign in to Ledger</h1>

  <div class="alert" role="alert" m-if="serverError">{{ serverError }}</div>

  <form novalidate :class="{ 'is-submitting': submitting }" :aria-busy="submitting" @submit.prevent="submit">
    <TextField id="login-email" name="email" label="Email" type="email" autocomplete="email" placeholder="name@company.com" :error="errors.email" m-model="email" />

    <TextField id="login-password" name="password" label="Password" type="password" autocomplete="current-password" :error="errors.password" m-model="password" />

    <!-- Belongs in the password field's label row, which needs a way to pass markup into a component (C9). -->
    <!-- A5: is password reset part of the first version? -->
    <p class="forgot"><a href="#" class="link">Forgot password?</a></p>

    <div class="submit">
      <Button type="submit" :label="submitting ? 'Signing in…' : 'Sign in'" :disabled="submitting" />
    </div>
  </form>

  <!-- Leads to Create account once routing exists (C5). -->
  <p class="switch">No account yet? <a href="#">Create account</a></p>
</div>
`,
});
