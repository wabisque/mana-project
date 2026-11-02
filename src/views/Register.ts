/*
 * The create-account page, at /register. Registering creates the user's
 * organization, which they own (A1), signs them in, and goes to /.
 *
 * The organization's base currency (D5) is chosen here, cedis by default:
 * every amount in Ledger is shown in it, and it can't change once there are
 * transactions.
 *
 * The page checks what it can before sending (every field filled, an email
 * that looks like one, at least 8 characters, the two passwords matching,
 * the terms accepted; A6, A7); the server has the final say, and its answer
 * shows on the field it's about, or as a toast (A4).
 *
 * Components used: AppLogo, TextField, Button.
 */
import {
  defineComponent,
  reactive,
  ref,
  useRouter,
} from "@ighx/mana";

import { CURRENCIES } from "@/api";
import ApiError from "@/ApiError";
import AppLogo from "@/components/AppLogo";
import Button from "@/components/Button";
import TextField from "@/components/TextField";
import { currencySymbol } from "@/format";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";

type RegisterField = "name" | "email" | "organization" | "currency" | "password" | "confirm" | "terms";

const CURRENCY_OPTIONS = CURRENCIES.map(({ code, name }) => ({ code, label: `${name} (${currencySymbol(code)})` }));

export default defineComponent({
  components: {
    AppLogo,
    Button,
    TextField,
  },
  setup() {
    const router = useRouter();
    const sessionStore = useSession();
    const toastStore = useToasts();
    const form = reactive({
      name: "",
      email: "",
      organization: "",
      currency: "GHS",
      password: "",
      confirm: "",
      terms: false,
    });
    const errors = reactive<Partial<Record<RegisterField, string>>>({});
    const submitting = ref(false);

    function validate() {
      errors.name = form.name.trim() ? undefined : "Enter your full name.";
      errors.email = !form.email ? "Enter your email."
        : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email) ? "Enter an email like name@company.com."
        : undefined;
      errors.organization = form.organization.trim() ? undefined : "Enter your organization's name.";
      errors.currency = CURRENCIES.some(currency => currency.code == form.currency) ? undefined : "Choose your organization's currency.";
      errors.password = form.password.length >= 8 ? undefined : "Use at least 8 characters.";
      errors.confirm = !form.confirm ? "Enter your password again."
        : form.confirm != form.password ? "The passwords don't match."
        : undefined;
      errors.terms = form.terms ? undefined : "Accept the terms to create an account.";

      return Object.values(errors).every(error => !error);
    }

    async function submit() {
      if(!validate())
        return;

      submitting.value = true;
      toastStore.clear();

      try {
        await sessionStore.register({
          name: form.name.trim(),
          email: form.email,
          organization: form.organization.trim(),
          currency: form.currency,
          password: form.password,
        });
      } catch(error) {
        if(error instanceof ApiError && error.field == "email")
          errors.email = error.message;
        else if(error instanceof ApiError && error.field == "password")
          errors.password = error.message;
        else if(error instanceof ApiError && error.field == "currency")
          errors.currency = error.message;
        else
          toastStore.error("Couldn't create your account", error instanceof ApiError ? error.message : "Something went wrong. Try again.");

        return;
      } finally {
        submitting.value = false;
      }

      await router.replace({ name: "dashboard" });
    }

    return {
      CURRENCY_OPTIONS,
      form,
      errors,
      submitting,
      submit,
    };
  },
  template: /* HTML */ `
<div class="auth">
  <AppLogo />

  <h1>Create your account</h1>

  <form novalidate :class="{ 'is-submitting': submitting }" :aria-busy="submitting" @submit.prevent="submit">
    <TextField id="register-name" name="name" label="Full name" autocomplete="name" :error="errors.name" m-model="form.name" />

    <TextField id="register-email" name="email" label="Email" type="email" autocomplete="email" placeholder="name@company.com" :error="errors.email" m-model="form.email" />

    <TextField id="register-organization" name="organization" label="Organization name" autocomplete="organization" :error="errors.organization" m-model="form.organization" />

    <div class="field">
      <label for="register-currency">Currency</label>
      <select id="register-currency" name="currency" aria-describedby="register-currency-hint register-currency-error" :aria-invalid="!!errors.currency" m-model="form.currency">
        <option m-for="option in CURRENCY_OPTIONS" :value="option.code">{{ option.label }}</option>
      </select>
      <p class="hint" id="register-currency-hint">Every amount in Ledger is shown in this currency. It can't change once you've recorded a transaction.</p>
      <p class="error" id="register-currency-error" m-if="errors.currency">{{ errors.currency }}</p>
    </div>

    <TextField id="register-password" name="password" label="Password" type="password" autocomplete="new-password" hint="At least 8 characters." :error="errors.password" m-model="form.password" />

    <TextField id="register-confirm" name="confirm" label="Confirm password" type="password" autocomplete="new-password" :error="errors.confirm" m-model="form.confirm" />

    <div class="field">
      <label class="check">
        <input type="checkbox" name="terms" aria-describedby="register-terms-error" :aria-invalid="!!errors.terms" m-model="form.terms">
        <span>
          I agree to the
          <RouterLink to="/terms" target="_blank">Terms of Service</RouterLink>
          and the
          <RouterLink to="/privacy" target="_blank">Privacy Policy</RouterLink>
        </span>
      </label>
      <p class="error" id="register-terms-error" m-if="errors.terms">{{ errors.terms }}</p>
    </div>

    <div class="submit">
      <Button type="submit" :label="submitting ? 'Creating account…' : 'Create account'" :disabled="submitting" />
    </div>
  </form>

  <p class="switch">
    Already have an account?
    <RouterLink to="/login">Sign in</RouterLink>
  </p>
</div>
`,
});
