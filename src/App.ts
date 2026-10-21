/*
 * Root component: the sign-in page (/login in the wireframe).
 * The other auth screens wait until routing becomes the focus (C5).
 *
 * Components used: AppLogo, TextField, Button.
 * How App finds them is C1's open half.
 *
 * Bindings this template expects from setup() (R3 pending):
 *   email, password   string, bound with m-model
 *   errors            { email?: string; password?: string }
 *   serverError       string | null   (wrong credentials)
 *   submitting        boolean
 *   submit()          validate, then sign in
 */
export default {
  template: /* HTML */ `
<div class="auth">
  <AppLogo />
  <h1>Sign in to Ledger</h1>

  <div class="alert" m-if role="alert" m-if="serverError">{{ serverError }}</div>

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
};
