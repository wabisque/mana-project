/*
 * The sign-in page, at /login. Signing in goes to where the auth middleware
 * sent the user from (?redirect), or to the dashboard.
 *
 * Components used: AppLogo, TextField, Button, registered locally below (C1).
 *
 * setup() hands the template:
 *   email, password   string refs, bound with m-model
 *   errors            reactive { email?: string; password?: string }
 *   submitting        boolean ref
 *   submit()          validates, then signs in through the session; wrong
 *                     credentials show as a toast (A4)
 */
import {
  defineComponent,
  reactive,
  ref,
  useRoute,
  useRouter,
} from "@ighx/mana";

import AppLogo from "@/components/AppLogo.mana";
import Button from "@/components/Button.mana";
import TextField from "@/components/TextField.mana";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";

export default defineComponent({
  components: {
    AppLogo,
    Button,
    TextField,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const sessionStore = useSession();
    const toastStore = useToasts();
    const email = ref("");
    const password = ref("");
    const errors = reactive<{ email?: string; password?: string }>({});
    const submitting = ref(false);

    async function submit() {
      errors.email = email.value ? undefined : "Enter your email.";
      errors.password = password.value ? undefined : "Enter your password.";

      if(errors.email || errors.password)
        return;

      submitting.value = true;
      toastStore.clear();

      try {
        await sessionStore.signIn(email.value, password.value);
      } catch {
        toastStore.error("Couldn't sign you in", "Wrong email or password.");

        return;
      } finally {
        submitting.value = false;
      }

      await router.replace(route.query.redirect ?? { name: "dashboard" });
    }

    return {
      email,
      password,
      errors,
      submitting,
      submit,
    };
  },
  template: /* HTML */ `
<div class="auth">
  <AppLogo />

  <h1>Sign in to Ledger</h1>

  <form novalidate :class="{ 'is-submitting': submitting }" :aria-busy="submitting" @submit.prevent="submit">
    <TextField id="login-email" name="email" label="Email" type="email" autocomplete="email" placeholder="name@company.com" :error="errors.email" m-model="email" />

    <TextField id="login-password" name="password" label="Password" type="password" autocomplete="current-password" :error="errors.password" m-model="password">
      <template #action>
        <RouterLink to="/forgot-password" class="link">Forgot password?</RouterLink>
      </template>
    </TextField>

    <div class="submit">
      <Button type="submit" :label="submitting ? 'Signing in…' : 'Sign in'" :disabled="submitting" />
    </div>
  </form>

  <p class="switch">
    No account yet?
    <RouterLink to="/register">Create account</RouterLink>
  </p>
</div>
`,
});
