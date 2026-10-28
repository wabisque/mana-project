/*
 * The create-account page, at /register. A placeholder for now: what it
 * collects waits on A1 (does registering create an organization?), A6
 * (password confirmation, and who enforces the rules) and A7 (terms and
 * privacy consent).
 */
import { defineComponent } from "@ighx/mana";

import AppLogo from "@/components/AppLogo";

export default defineComponent({
  components: {
    AppLogo,
  },
  template: /* HTML */ `
<div class="auth">
  <AppLogo />

  <h1>Create your Ledger account</h1>

  <p class="switch">
    Already have an account?
    <RouterLink to="/login">Sign in</RouterLink>
  </p>
</div>
`,
});
