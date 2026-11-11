/*
 * The frame of every signed-in page (D1): the top bar (logo, the organization
 * switcher (S12), the user's name, Sign out), the email confirmation banner when it applies
 * (A2), then the sidebar beside the page itself, shown through a nested
 * <RouterView> (C11): the signed-in pages are this route's children
 * (src/router/routes.ts), so the frame stays while they change.
 * The <RouterView> keeps the dashboard alive when you go elsewhere (C14), so
 * it's as you left it when you come back (the period you chose, the figures).
 * It's picked by route name: keep-alive="dashboard". It's keyed by the
 * organization you're working in (C19), so switching starts every page afresh
 * and drops the kept dashboard.
 * On a phone the sidebar is a drawer behind the Menu button; going to a page
 * closes it.
 * Settings' sections are sub-items of Settings (S1), unfolded while a
 * settings page shows: Profile for everyone, then the organization's
 * Organization, Books, Tax rates (I3) and Members for its owner and admins
 * (S11). The reports are sub-items of Reports the same way (P2), and the
 * invoices and credit notes of Sales, and the bills and credit notes of
 * Purchases (I11).
 */
import { computed, defineComponent, ref, useRoute, watch } from "@ighx/mana";

import AppLogo from "@/components/AppLogo.mana";
import OrganizationSwitcher from "@/components/OrganizationSwitcher";
import VerifyBanner from "@/components/VerifyBanner";
import { useSession } from "@/stores/session";

export default defineComponent({
  components: {
    AppLogo,
    OrganizationSwitcher,
    VerifyBanner,
  },
  setup() {
    const route = useRoute();
    const sessionStore = useSession();

    const menuOpen = ref(false);
    const inSettings = computed(() => route.name?.startsWith("settings") === true);
    const inReports = computed(() => route.name?.startsWith("reports") === true);
    const inSales = computed(() => route.name?.startsWith("sales") === true);
    const inPurchases = computed(() => route.name?.startsWith("purchases") === true);
    const manages = computed(() => sessionStore.role == "owner" || sessionStore.role == "admin");

    // Navigating closes the drawer.
    watch(() => route.path, () => menuOpen.value = false);

    return {
      inPurchases,
      inReports,
      inSales,
      inSettings,
      manages,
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
    <OrganizationSwitcher />
    <span class="user-name">{{ sessionStore.user?.name ?? sessionStore.user?.email }}</span>
    <button type="button" class="btn small" @click="sessionStore.signOut()">Sign out</button>
  </header>

  <VerifyBanner />

  <div class="body">
    <nav id="nav" class="nav" :class="{ open: menuOpen }" aria-label="Main">
      <ul>
        <li><RouterLink :to="{ name: 'dashboard' }">Dashboard</RouterLink></li>
        <li><RouterLink :to="{ name: 'accounts.index' }">Accounts</RouterLink></li>
        <li><RouterLink :to="{ name: 'transactions.index' }">Transactions</RouterLink></li>
        <li>
          <RouterLink :to="{ name: 'sales' }">Sales</RouterLink>
          <ul class="sub" aria-label="Sales" m-if="inSales">
            <li><RouterLink :to="{ name: 'sales.invoices.index' }">Invoices</RouterLink></li>
            <li><RouterLink :to="{ name: 'sales.credit-notes.index' }">Credit notes</RouterLink></li>
          </ul>
        </li>
        <li>
          <RouterLink :to="{ name: 'purchases' }">Purchases</RouterLink>
          <ul class="sub" aria-label="Purchases" m-if="inPurchases">
            <li><RouterLink :to="{ name: 'purchases.bills.index' }">Bills</RouterLink></li>
            <li><RouterLink :to="{ name: 'purchases.credit-notes.index' }">Credit notes</RouterLink></li>
          </ul>
        </li>
        <li><RouterLink :to="{ name: 'contacts.index' }">Contacts</RouterLink></li>
        <li>
          <RouterLink :to="{ name: 'reports' }">Reports</RouterLink>
          <ul class="sub" aria-label="Reports" m-if="inReports">
            <li><RouterLink :to="{ name: 'reports.profit-and-loss' }">Profit and loss</RouterLink></li>
            <li><RouterLink :to="{ name: 'reports.balance-sheet' }">Balance sheet</RouterLink></li>
            <li><RouterLink :to="{ name: 'reports.trial-balance' }">Trial balance</RouterLink></li>
            <li><RouterLink :to="{ name: 'reports.general-ledger' }">General ledger</RouterLink></li>
            <li><RouterLink :to="{ name: 'reports.cash-flow' }">Cash flow</RouterLink></li>
            <li><RouterLink :to="{ name: 'reports.vat' }">VAT summary</RouterLink></li>
            <li><RouterLink :to="{ name: 'reports.aged-receivables' }">Aged receivables</RouterLink></li>
            <li><RouterLink :to="{ name: 'reports.aged-payables' }">Aged payables</RouterLink></li>
          </ul>
        </li>
        <li>
          <RouterLink :to="{ name: 'settings' }">Settings</RouterLink>
          <ul class="sub" aria-label="Settings" m-if="inSettings">
            <li><RouterLink :to="{ name: 'settings.profile' }">Profile</RouterLink></li>
            <Template m-if="manages">
              <li class="group">{{ sessionStore.organization?.name }}</li>
              <li><RouterLink :to="{ name: 'settings.organization' }">Organization</RouterLink></li>
              <li><RouterLink :to="{ name: 'settings.books' }">Books</RouterLink></li>
              <li><RouterLink :to="{ name: 'settings.tax-rates' }">Tax rates</RouterLink></li>
              <li><RouterLink :to="{ name: 'settings.members' }">Members</RouterLink></li>
            </Template>
          </ul>
        </li>
      </ul>
    </nav>

    <div class="content">
      <RouterView keep-alive="dashboard" :key="sessionStore.organization?.id" />
    </div>
  </div>
</div>
`,
});
