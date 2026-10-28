/*
 * The landing page after sign-in, at /: the top bar with the signed-in user
 * and Sign out, over a placeholder until the dashboard is designed.
 *
 * Open: the verification banner (A2) and the user's organization (A1).
 */
import { defineComponent, useRouter } from "@ighx/mana";

import AppLogo from "@/components/AppLogo";
import { useSession } from "@/stores/session";

export default defineComponent({
  components: {
    AppLogo,
  },
  setup() {
    const router = useRouter();
    const sessionStore = useSession();

    function signOut() {
      sessionStore.signOut();
      void router.replace("/login");
    }

    return {
      sessionStore,
      signOut,
    };
  },
  template: /* HTML */ `
<div class="app">
  <header class="topbar">
    <AppLogo class="sm" />
    <span class="brand">Ledger</span>
    <div class="spacer"></div>
    <div class="user">
      <span>{{ sessionStore.user?.email }}</span>
    </div>
    <button type="button" class="btn small" @click="signOut">Sign out</button>
  </header>

  <div class="content">
    <div class="placeholder">
      <h1>Dashboard: not designed yet</h1>
    </div>
  </div>
</div>
`,
});
