/*
 * The chart of accounts, at /accounts (named "accounts.index"), inside
 * AppLayout. Accounts are grouped by type, with each type's total, and
 * ordered by sub-type, then code (G1, G2, G8); each balance is positive on its
 * type's normal side, and an account in another currency shows its own
 * balance with the base currency's under it (G7). The system's own accounts
 * are tagged (G5). A search box filters by name or code, and Show archived
 * brings archived accounts back into the list, each with Restore (G5, G8).
 * An account's name opens its page (G9). New account opens the New account
 * page (G4).
 * Until the chart (started from a template) has been reviewed, a banner says
 * so, with Done reviewing, which ticks off the dashboard checklist's step
 * (D9, G10).
 * A viewer sees the chart only (S11): no New account, Restore or banner.
 * The chart comes from the accounts store, shared with the dialog.
 * The accounts load with resource(): placeholders first, a message with Try
 * again if they can't be loaded (as the dashboard does, D10).
 */
import { computed, defineComponent, ref } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import { ACCOUNT_TYPE_ORDER, ACCOUNT_TYPES } from "@/shared/accounts";
import { useAccounts } from "@/stores/accounts";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";
import { money } from "@/utilities/format";

export default defineComponent({
  name: "Accounts",
  setup() {
    const accountsStore = useAccounts();
    const sessionStore = useSession();
    const toastStore = useToasts();
    const { chart } = accountsStore;
    const restoring = ref<number | null>(null);
    const markingReviewed = ref(false);
    const query = ref("");
    const showArchived = ref(false);

    // The accounts shown, by type: those the search and Show archived let through, ordered by sub-type,
    // then code, with each balance written out and the type's total (archived accounts left out of it).
    const groups = computed(() => {
      const data = chart.data;

      if(!data)
        return [];

      const search = query.value.trim().toLowerCase();

      return ACCOUNT_TYPE_ORDER.map(type => {
        const { label, subTypes } = ACCOUNT_TYPES[type];
        const accounts = data.accounts
          .filter(account => account.type == type && (showArchived.value || !account.archived))
          .filter(account => !search || account.name.toLowerCase().includes(search) || (account.code ?? "").includes(search))
          .sort((a, b) => subTypes.indexOf(a.subType) - subTypes.indexOf(b.subType) || (a.code ?? "").localeCompare(b.code ?? ""));
        const total = accounts.filter(account => !account.archived).reduce((sum, account) => sum + account.baseBalance, 0);

        return {
          type,
          label,
          total: money(total, data.currency),
          rows: accounts.map(account => ({
            ...account,
            shown: money(account.balance, account.currency),
            base: account.currency == data.currency ? null : money(account.baseBalance, data.currency),
          })),
        };
      }).filter(group => group.rows.length);
    });

    async function restore(id: number) {
      restoring.value = id;

      try {
        await accountsStore.restore(id);
      } catch(error) {
        toastStore.error("Couldn't restore the account", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        restoring.value = null;
      }
    }

    async function markReviewed() {
      markingReviewed.value = true;

      try {
        await accountsStore.markReviewed();
      } catch(error) {
        toastStore.error("Couldn't save that", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        markingReviewed.value = false;
      }
    }

    return {
      markReviewed,
      markingReviewed,
      chart,
      groups,
      restore,
      restoring,
      query,
      sessionStore,
      showArchived,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>Accounts</h1>
  <div class="spacer"></div>
  <input class="search" type="search" placeholder="Search by name or code" aria-label="Search accounts" m-model="query">
  <RouterLink class="btn primary" :to="{ name: 'accounts.create' }" m-if="sessionStore.canRecord">New account</RouterLink>
</div>

<div class="list-tools">
  <label class="check"><input type="checkbox" m-model="showArchived"> Show archived</label>
</div>

<div class="alert" role="alert" m-if="chart.error">
  We couldn't load your accounts.
  <button type="button" class="link-button" @click="chart.reload()">Try again</button>.
</div>

<div class="stack" m-else-if="chart.data">
  <div class="banner review-banner" role="status" m-if="!chart.data.reviewed && sessionStore.canRecord">
    <p>Ledger started you off with a chart of accounts for a small business. Look through it: rename or add what you need, and archive what you won't use.</p>
    <button type="button" class="btn small" :disabled="markingReviewed" @click="markReviewed()">{{ markingReviewed ? "Saving…" : "Done reviewing" }}</button>
  </div>

  <section class="card" m-for="group in groups" :aria-labelledby="'type-' + group.type">
    <div class="card-head">
      <h2 :id="'type-' + group.type">{{ group.label }}</h2>
      <span class="total">{{ group.total }}</span>
    </div>
    <div class="table-wrap">
      <table class="accounts">
        <thead>
          <tr>
            <th scope="col" class="c-code">Code</th>
            <th scope="col">Name</th>
            <th scope="col" class="c-sub">Sub-type</th>
            <th scope="col" class="num c-balance">Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr m-for="account in group.rows" :class="{ archived: account.archived }">
            <td class="nowrap">{{ account.code }}</td>
            <td>
              <RouterLink :to="{ name: 'accounts.show', params: { id: account.id } }">{{ account.name }}</RouterLink>
              <span class="tag" m-if="account.system">System</span>
              <span class="tag" m-if="account.archived">Archived</span>
              <button type="button" class="link-button restore" m-if="account.archived && sessionStore.canRecord" :disabled="restoring == account.id" @click="restore(account.id)">{{ restoring == account.id ? "Restoring…" : "Restore" }}</button>
            </td>
            <td>{{ account.subType }}</td>
            <td class="num">
              {{ account.shown }}
              <span class="base" m-if="account.base">{{ account.base }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <div class="card empty" m-if="!groups.length">No accounts match “{{ query }}”.</div>
</div>

<div class="stack" aria-busy="true" aria-label="Loading the accounts" m-else>
  <div class="card"><span class="skeleton" style="width: 30%; height: 14px"></span><span class="skeleton table-skeleton"></span></div>
  <div class="card"><span class="skeleton" style="width: 25%; height: 14px"></span><span class="skeleton table-skeleton"></span></div>
</div>
`,
});
