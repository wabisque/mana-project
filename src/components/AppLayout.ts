/*
 * The frame of every signed-in page (D1): the top bar (logo, the user's name
 * and organization, Sign out), the email confirmation banner when it applies
 * (A2), then the sidebar beside the page itself, shown through a nested
 * <RouterView> (C11): the signed-in pages are this route's children
 * (src/router/routes.ts), so the frame stays while they change.
 * The <RouterView> keeps the dashboard alive when you go elsewhere (C14), so
 * it's as you left it when you come back (the period you chose, the figures).
 * It's picked by route name: keep-alive="dashboard".
 * On a phone the sidebar is a drawer behind the Menu button; going to a page
 * closes it.
 */
import { defineComponent, ref, useRoute, watch } from "@ighx/mana";

import AppLogo from "@/components/AppLogo";
import VerifyBanner from "@/components/VerifyBanner";
import { useSession } from "@/stores/session";

export default defineComponent({
  components: {
    AppLogo,
    VerifyBanner,
  },
  setup() {
    const route = useRoute();
    const sessionStore = useSession();

    const menuOpen = ref(false);

    // Navigating closes the drawer.
    watch(() => route.path, () => menuOpen.value = false);

    return {
      menuOpen,
      sessionStore,
    };
  },
  template: /* HTML */ `
<div class="app">
  <header class="topbar">
    <button type="button" class="btn small menu" aria-controls="nav" :aria-expanded="menuOpen ? 'true' : 'false'" @click="menuOpen = !menuOpen">Menu</button>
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

  <div class="body">
    <nav id="nav" class="nav" :class="{ open: menuOpen }" aria-label="Main">
      <ul>
        <li><RouterLink :to="{ name: 'dashboard' }">Dashboard</RouterLink></li>
        <li><RouterLink :to="{ name: 'accounts.index' }">Accounts</RouterLink></li>
        <li><RouterLink :to="{ name: 'transactions.index' }">Transactions</RouterLink></li>
        <li><RouterLink :to="{ name: 'reports.index' }">Reports</RouterLink></li>
        <li><RouterLink :to="{ name: 'settings' }">Settings</RouterLink></li>
      </ul>
    </nav>

    <div class="content">
      <RouterView keep-alive="dashboard" />
    </div>
  </div>
</div>
`,
});
