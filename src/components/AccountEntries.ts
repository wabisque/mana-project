/*
 * An account's entries (T8), on its page: `<AccountEntries :account-id="id" />`.
 * Newest first, 25 to a page, each with its debit or credit in the account's
 * own currency and the account's balance after it (on its type's normal
 * side, G8). A date range narrows them, and the dates and the page live in
 * the URL's query, as on the list (T6): a date changing replaces the URL and
 * goes back to the first page, turning a page pushes. A description opens
 * its entry.
 * The entries load with resource(): a placeholder, the last page dimmed while
 * the next loads, a message with Try again if they can't be loaded; nothing
 * recorded on the account, or nothing in the dates, says so.
 */
import { computed, defineComponent, ref, resource, useRoute, useRouter, watch } from "@ighx/mana";

import * as api from "@/api/stub";
import { fullDate, money } from "@/utilities/format";
import { dateParam, pageParam, queryOf, sameQuery } from "@/utilities/query";

export default defineComponent({
  name: "AccountEntries",
  props: {
    accountId: { type: Number, required: true },
  },
  setup(props) {
    const route = useRoute();
    const router = useRouter();

    const filters = computed(() => ({ from: dateParam(route.query.from), to: dateParam(route.query.to), page: pageParam(route.query.page) }));
    const list = resource(() => api.accountEntries(props.accountId, filters.value));

    const from = ref(filters.value.from ?? "");
    const to = ref(filters.value.to ?? "");
    const dated = computed(() => filters.value.from != null || filters.value.to != null);

    watch(filters, current => {
      from.value = current.from ?? "";
      to.value = current.to ?? "";
    });

    function show(query: Record<string, string>, replace: boolean) {
      const target = { name: "accounts.show", params: { id: props.accountId }, query };

      void (replace ? router.replace(target) : router.push(target));
    }

    watch([from, to], ([from, to]) => {
      const query = queryOf({ from: from || null, to: to || null });

      if(!sameQuery(query, queryOf({ ...filters.value })))
        show(query, true);
    });

    function clearDates() {
      show({}, true);
    }

    function turnTo(page: number) {
      show(queryOf({ ...filters.value, page }), false);
    }

    const rows = computed(() => {
      const data = list.data;

      return data
        ? data.rows.map(row => ({
          ...row,
          day: fullDate(row.date),
          debitText: row.debit ? money(row.debit, data.currency) : "",
          creditText: row.credit ? money(row.credit, data.currency) : "",
          balanceText: money(row.balance, data.currency),
        }))
        : [];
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
      clearDates,
      dated,
      from,
      list,
      pages,
      range,
      rows,
      to,
      turnTo,
    };
  },
  template: /* HTML */ `
<section class="card account-entries" aria-labelledby="entries-title">
  <div class="card-head"><h2 id="entries-title">Entries</h2></div>

  <form class="filters" aria-label="Filter this account's entries" m-if="list.data?.recorded !== 0" @submit.prevent>
    <div class="field f-date">
      <label for="account-entries-from">From</label>
      <input type="date" id="account-entries-from" m-model="from">
    </div>
    <div class="field f-date">
      <label for="account-entries-to">To</label>
      <input type="date" id="account-entries-to" m-model="to">
    </div>
    <button type="button" class="link-button clear-filters" m-if="dated" @click="clearDates()">Clear dates</button>
  </form>

  <div class="alert" role="alert" m-if="list.error">
    We couldn't load this account's entries.
    <button type="button" class="link-button" @click="list.reload()">Try again</button>.
  </div>

  <p class="empty" m-else-if="list.data?.recorded === 0">Nothing has been recorded on this account yet.</p>

  <p class="empty" m-else-if="list.data && !list.data.total">No entries in these dates. <button type="button" class="link-button" @click="clearDates()">Clear dates</button></p>

  <div m-else-if="list.data" :class="{ stale: list.loading }" :aria-busy="list.loading ? 'true' : 'false'">
    <div class="table-wrap">
      <table class="entries">
        <thead>
          <tr>
            <th scope="col" class="c-date">Date</th>
            <th scope="col" class="c-ref">Reference</th>
            <th scope="col">Description</th>
            <th scope="col" class="num c-amount">Debit</th>
            <th scope="col" class="num c-amount">Credit</th>
            <th scope="col" class="num c-amount">Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr m-for="row in rows" :key="row.id">
            <td class="nowrap"><time :datetime="row.date">{{ row.day }}</time></td>
            <td class="nowrap">{{ row.reference }}</td>
            <td><RouterLink :to="{ name: 'transactions.show', params: { id: row.id } }">{{ row.description }}</RouterLink></td>
            <td class="num">{{ row.debitText }}</td>
            <td class="num">{{ row.creditText }}</td>
            <td class="num">{{ row.balanceText }}</td>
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

  <span class="skeleton table-skeleton" aria-busy="true" aria-label="Loading the entries" m-else></span>
</section>
`,
});
