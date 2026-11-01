/*
 * The frame of every signed-in page: the top bar (logo, the user's name and
 * organization, Sign out), the email confirmation banner when it applies
 * (A2), then the page itself, through a nested <RouterView> (C11): the
 * signed-in pages are this route's children (src/router/routes.ts), so the
 * frame stays while they change.
 */
import { defineComponent } from "@ighx/mana";

import AppLogo from "@/components/AppLogo";
import VerifyBanner from "@/components/VerifyBanner";
import { useSession } from "@/stores/session";

export default defineComponent({
  components: {
    AppLogo,
    VerifyBanner,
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

  <VerifyBanner />

  <RouterView />
</div>
`,
});
