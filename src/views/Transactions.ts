/*
 * The list of entries, at /transactions ("transactions.index"), inside
 * AppLayout (T6): newest first, 25 to a page, each with the accounts it
 * touches and its total. Filters for a date range, an account (the account
 * picker, C16) and a search in the description or reference.
 *
 * The filters and the page live in the URL's query
 * (`?from=2026-10-01&to=2026-10-31&account=12&search=rent&page=2`), so a
 * filtered list can be bookmarked, and back and forward restore it. A filter
 * changing replaces the URL (one history step per filter would be noise) and
 * goes back to the first page; the search waits until typing pauses. Turning
 * a page pushes, so back returns to the page before.
 *
 * The entries load with resource(): a placeholder first, then the last page
 * (dimmed) while the next one loads, and a message with Try again if they
 * can't be loaded. An organization with nothing recorded is offered its first
 * entry and its opening balances (T9). A viewer isn't offered anything to
 * record (S11).
 */
import { computed, defineComponent, onWatcherCleanup, ref, resource, useRoute, useRouter, watch } from "@ighx/mana";

import * as api from "@/api/stub";
import type { EntryFilters } from "@/api/stub";
import AccountPicker from "@/components/AccountPicker.mana";
import { useSession } from "@/stores/session";
import { fullDate, money } from "@/utilities/format";
import { dateParam, pageParam, queryOf, sameQuery } from "@/utilities/query";

// How long the search waits after the last key before it filters, in milliseconds.
const SEARCH_PAUSE = 300;

// The filters the URL's query holds; anything malformed is left out.
function filtersOf(query: Readonly<Record<string, string>>): EntryFilters {
  const account = Number(query.account);

  return {
    from: dateParam(query.from),
    to: dateParam(query.to),
    accountId: Number.isInteger(account) && account > 0 ? account : null,
    search: query.search?.trim() ?? "",
    page: pageParam(query.page),
  };
}

// The query for some filters: only what's set, and the first page left out.
function entryQuery(filters: EntryFilters) {
  return queryOf({ from: filters.from, to: filters.to, account: filters.accountId, search: filters.search, page: filters.page });
}

export default defineComponent({
  name: "Transactions",
  components: {
    AccountPicker,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const sessionStore = useSession();

    const filters = computed(() => filtersOf(route.query));
    const list = resource(() => api.entries(filters.value));

    // The fields, as typed; they follow the URL when it changes another way (back, forward, a link).
    const from = ref(filters.value.from ?? "");
    const to = ref(filters.value.to ?? "");
    const account = ref<number | undefined>(filters.value.accountId ?? undefined);
    const search = ref(filters.value.search);

    const hasFilters = computed(() => {
      const { from, to, accountId, search } = filters.value;

      return from != null || to != null || accountId != null || search != "";
    });

    watch(filters, current => {
      from.value = current.from ?? "";
      to.value = current.to ?? "";
      account.value = current.accountId ?? undefined;

      if(search.value.trim() != current.search)
        search.value = current.search;
    });

    // A filter changing: the URL follows, on the first page. Nothing happens if it already says that.
    function apply(changes: Partial<EntryFilters>) {
      const query = entryQuery({ ...filters.value, ...changes, page: 1 });

      if(!sameQuery(query, entryQuery(filters.value)))
        void router.replace({ name: "transactions.index", query });
    }

    watch([from, to, account], ([from, to, account]) => apply({ from: from || null, to: to || null, accountId: account ?? null }));

    watch(search, value => {
      const timer = setTimeout(() => apply({ search: value.trim() }), SEARCH_PAUSE);

      onWatcherCleanup(() => clearTimeout(timer));
    });

    function clearFilters() {
      void router.replace({ name: "transactions.index" });
    }

    function turnTo(page: number) {
      void router.push({ name: "transactions.index", query: entryQuery({ ...filters.value, page }) });
    }

    // The page's rows, written out, and where they sit in all the matches ("26–50 of 265").
    const rows = computed(() => {
      const data = list.data;

      return data ? data.rows.map(row => ({ ...row, day: fullDate(row.date), total: money(row.amount, data.currency), touched: row.accounts.join(" · ") })) : [];
    });

    const pages = computed(() => list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1);

    const range = computed(() => {
      const data = list.data;

      if(!data)
        return "";

      const first = (data.page - 1) * data.pageSize + 1;

      return `${first}–${first + data.rows.length - 1} of ${data.total}`;
    });

    return {
      account,
      clearFilters,
      from,
      hasFilters,
      list,
      pages,
      range,
      rows,
      search,
      sessionStore,
      to,
      turnTo,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>Transactions</h1>
  <div class="spacer"></div>
  <RouterLink class="btn primary" :to="{ name: 'transactions.create' }" m-if="sessionStore.canRecord">New journal entry</RouterLink>
</div>

<form class="filters" role="search" aria-label="Filter transactions" m-if="list.data?.recorded !== 0" @submit.prevent>
  <div class="field f-date">
    <label for="filter-from">From</label>
    <input type="date" id="filter-from" m-model="from">
  </div>
  <div class="field f-date">
    <label for="filter-to">To</label>
    <input type="date" id="filter-to" m-model="to">
  </div>
  <div class="field f-account">
    <label for="filter-account">Account</label>
    <AccountPicker id="filter-account" placeholder="Any account" clearable m-model="account" />
  </div>
  <div class="field f-search">
    <label for="filter-search">Search</label>
    <input type="search" id="filter-search" placeholder="Description or reference" autocomplete="off" m-model="search">
  </div>
  <button type="button" class="link-button clear-filters" m-if="hasFilters" @click="clearFilters()">Clear filters</button>
</form>

<div class="alert" role="alert" m-if="list.error">
  We couldn't load your entries.
  <button type="button" class="link-button" @click="list.reload()">Try again</button>.
</div>

<div class="card empty none-yet" m-else-if="list.data?.recorded === 0">
  <p>Nothing recorded yet.</p>
  <Template m-if="sessionStore.canRecord">
    <RouterLink class="btn primary" :to="{ name: 'transactions.create' }">Record your first entry</RouterLink>
    <RouterLink class="btn" :to="{ name: 'transactions.opening' }">Enter opening balances</RouterLink>
  </Template>
</div>

<div class="card empty" m-else-if="list.data && !list.data.total">
  No entries match these filters. <button type="button" class="link-button" @click="clearFilters()">Clear filters</button>
</div>

<div class="card" m-else-if="list.data" :class="{ stale: list.loading }" :aria-busy="list.loading ? 'true' : 'false'">
  <div class="table-wrap">
    <table class="entries">
      <thead>
        <tr>
          <th scope="col" class="c-date">Date</th>
          <th scope="col" class="c-ref">Reference</th>
          <th scope="col">Description</th>
          <th scope="col" class="num c-amount">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr m-for="row in rows" :key="row.id">
          <td class="nowrap"><time :datetime="row.date">{{ row.day }}</time></td>
          <td class="nowrap">{{ row.reference }}</td>
          <td>
            <RouterLink :to="{ name: 'transactions.show', params: { id: row.id } }">{{ row.description }}</RouterLink>
            <span class="touched">{{ row.touched }}</span>
          </td>
          <td class="num">{{ row.total }}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <div class="pager">
    <span class="muted">{{ range }}</span>
    <div class="pager-buttons">
      <button type="button" class="btn small" :disabled="list.data.page <= 1" @click="turnTo(list.data.page - 1)">‹ Previous</button>
      <button type="button" class="btn small" :disabled="list.data.page >= pages" @click="turnTo(list.data.page + 1)">Next ›</button>
    </div>
  </div>
</div>

<div class="card" aria-busy="true" aria-label="Loading the entries" m-else>
  <span class="skeleton table-skeleton"></span>
</div>
`,
});
