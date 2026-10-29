/*
 * The landing page after sign-in, at /: the top bar with the signed-in user
 * and Sign out, over a placeholder until the dashboard is designed.
 *
 * The top bar shows the user's name and organization (A1). Open: the
 * verification banner (A2).
 */
import { defineComponent } from "@ighx/mana";

import AppLogo from "@/components/AppLogo";
import { useSession } from "@/stores/session";

export default defineComponent({
  components: {
    AppLogo,
  },
  setup() {
    const sessionStore = useSession();

    return {
      sessionStore,
    };
  },
  template: /* HTML */ `
<div class="app">
  <header class="topbar">
    <AppLogo class="sm" />
    <span class="brand">Ledger</span>
    <div class="spacer"></div>
    <div class="user">
      <span>{{ sessionStore.user?.name ?? sessionStore.user?.email }}</span>
      <span class="muted" m-if="sessionStore.user?.organization">{{ sessionStore.user?.organization }}</span>
    </div>
    <button type="button" class="btn small" @click="sessionStore.signOut()">Sign out</button>
  </header>

  <div class="content">
    <div class="placeholder">
      <h1>Dashboard: not designed yet</h1>
    </div>
  </div>
</div>
`,
});
