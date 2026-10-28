/*
 * The sign-in page, at /login. Signing in goes to where the guard sent the
 * user from (?redirect), or to /.
 *
 * Components used: AppLogo, TextField, Button, registered locally below (C1).
 *
 * setup() hands the template:
 *   email, password   string refs, bound with m-model
 *   errors            reactive { email?: string; password?: string }
 *   serverError       string | null ref (wrong credentials)
 *   submitting        boolean ref
 *   submit()          validates, then signs in through the session
 */
import {
  defineComponent,
  reactive,
  ref,
  useRoute,
  useRouter,
} from "@ighx/mana";

import AppLogo from "@/components/AppLogo";
import Button from "@/components/Button";
import TextField from "@/components/TextField";
import { useSession } from "@/stores/session";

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
        await sessionStore.signIn(email.value, password.value);
      } catch {
        serverError.value = "Wrong email or password.";

        return;
      } finally {
        submitting.value = false;
      }

      await router.replace(route.query.redirect ?? "/");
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

    <TextField id="login-password" name="password" label="Password" type="password" autocomplete="current-password" :error="errors.password" m-model="password">
      <!-- A5: is password reset part of the first version? -->
      <template #action>
        <a href="#" class="link">Forgot password?</a>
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
