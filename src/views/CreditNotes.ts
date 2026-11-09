/*
 * Sales › Credit notes, at /sales/credit-notes ("sales.credit-notes.index"),
 * and Purchases › Credit notes — suppliers' — at /purchases/credit-notes
 * ("purchases.credit-notes.index"), the route's meta saying which, inside
 * AppLayout (I1, I11): tabs for all, those in the books and voided ones, each
 * with how many match; dates (from and to) and a search in the credit note's
 * number, its document's or the contact's name. Then the credit notes, newest
 * first, 25 to a page: number, the invoice (or bill) it credits, customer (or
 * supplier), date, total and status. A number opens the credit note, a
 * document's number the document. A credit note is made from its document,
 * so there's no New here.
 *
 * The tab, dates, search and page live in the URL's query, as the invoices
 * list's do (T6): a filter changing replaces the URL and goes back to the
 * first page; the search waits until typing pauses; turning a page pushes.
 * They load with resource(): a placeholder first, then the last page (dimmed)
 * while the next loads, and a message with Try again if they can't be
 * loaded. Every role sees them (I12).
 */
import { computed, defineComponent, onWatcherCleanup, ref, resource, useRoute, useRouter, watch } from "@ighx/mana";

import * as api from "@/api/stub";
import type { CreditNoteFilters, CreditNoteShow } from "@/api/stub";
import { CREDIT_NOTE_SHOWS, CREDIT_NOTE_STATUSES, DOCUMENT_TERMS, kindOf } from "@/shared/invoices";
import { fullDate, money } from "@/utilities/format";
import { dateParam, pageParam, queryOf, sameQuery } from "@/utilities/query";

// How long the search waits after the last key before it filters, in milliseconds.
const SEARCH_PAUSE = 300;

function isShow(value: string | undefined): value is CreditNoteShow {
  return CREDIT_NOTE_SHOWS.some(one => one.show == value);
}

// The filters the URL's query holds; anything malformed is left out.
function filtersOf(query: Readonly<Record<string, string>>): CreditNoteFilters {
  return {
    show: isShow(query.show) ? query.show : "all",
    from: dateParam(query.from),
    to: dateParam(query.to),
    search: query.search?.trim() ?? "",
    page: pageParam(query.page),
  };
}

// The query for some filters: only what's set, with All and the first page left out.
function creditNoteQuery(filters: CreditNoteFilters) {
  return queryOf({ show: filters.show == "all" ? null : filters.show, from: filters.from, to: filters.to, search: filters.search, page: filters.page });
}

export default defineComponent({
  name: "CreditNotes",
  setup() {
    const route = useRoute();
    const router = useRouter();

    const filters = computed(() => filtersOf(route.query));
    const kind = computed(() => kindOf(route.meta));
    const terms = computed(() => DOCUMENT_TERMS[kind.value]);
    const list = resource(() => kind.value == "bill" ? api.supplierCreditNotes(filters.value) : api.creditNotes(filters.value));

    // The fields, as typed; they follow the URL when it changes another way (back, forward, a link).
    const from = ref(filters.value.from ?? "");
    const to = ref(filters.value.to ?? "");
    const search = ref(filters.value.search);

    const hasFilters = computed(() => {
      const { show, from, to, search } = filters.value;

      return show != "all" || from != null || to != null || search != "";
    });

    watch(filters, current => {
      from.value = current.from ?? "";
      to.value = current.to ?? "";

      if(search.value.trim() != current.search)
        search.value = current.search;
    });

    // A filter changing: the URL follows, on the first page. Nothing happens if it already says that.
    function apply(changes: Partial<CreditNoteFilters>) {
      const query = creditNoteQuery({ ...filters.value, ...changes, page: 1 });

      if(!sameQuery(query, creditNoteQuery(filters.value)))
        void router.replace({ name: terms.value.routes.creditNotes, query });
    }

    watch([from, to], ([from, to]) => apply({ from: from || null, to: to || null }));

    watch(search, value => {
      const timer = setTimeout(() => apply({ search: value.trim() }), SEARCH_PAUSE);

      onWatcherCleanup(() => clearTimeout(timer));
    });

    function clearFilters() {
      void router.replace({ name: terms.value.routes.creditNotes });
    }

    function turnTo(page: number) {
      void router.push({ name: terms.value.routes.creditNotes, query: creditNoteQuery({ ...filters.value, page }) });
    }

    const tabs = computed(() => CREDIT_NOTE_SHOWS.map(({ show, label }) => ({ show, label, count: list.data?.counts[show] ?? null, current: filters.value.show == show })));

    // The page's rows, written out.
    const rows = computed(() => {
      const data = list.data;

      return data ? data.rows.map(note => ({
        id: note.id,
        number: note.number,
        invoiceId: note.invoiceId,
        invoiceNumber: note.invoiceNumber,
        customer: note.contactName,
        date: fullDate(note.date),
        total: money(note.total, data.currency),
        status: note.status,
        statusLabel: CREDIT_NOTE_STATUSES[note.status],
      })) : [];
    });

    const pages = computed(() => list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1);

    // Where the page's rows sit in all the matches ("26–50 of 60").
    const range = computed(() => {
      const data = list.data;

      if(!data)
        return "";

      const first = (data.page - 1) * data.pageSize + 1;

      return `${first}–${first + data.rows.length - 1} of ${data.total}`;
    });

    return {
      apply,
      clearFilters,
      from,
      hasFilters,
      list,
      pages,
      range,
      rows,
      search,
      tabs,
      terms,
      to,
      turnTo,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>Credit notes</h1>
</div>

<Template m-if="list.data?.recorded !== 0">
  <div class="tabs" role="group" aria-label="Show">
    <button type="button" class="tab" m-for="tab in tabs" :key="tab.show" :aria-pressed="tab.current ? 'true' : 'false'" @click="apply({ show: tab.show })">
      {{ tab.label }} <b m-if="tab.count !== null">{{ tab.count }}</b>
    </button>
  </div>

  <form class="filters" role="search" aria-label="Filter credit notes" @submit.prevent>
    <div class="field f-search">
      <label for="credit-search">Search</label>
      <input type="search" id="credit-search" :placeholder="'Number, ' + terms.noun + ' or ' + terms.party" autocomplete="off" m-model="search">
    </div>
    <div class="field f-date">
      <label for="credit-from">From</label>
      <input type="date" id="credit-from" m-model="from">
    </div>
    <div class="field f-date">
      <label for="credit-to">To</label>
      <input type="date" id="credit-to" m-model="to">
    </div>
    <button type="button" class="link-button clear-filters" m-if="hasFilters" @click="clearFilters()">Clear filters</button>
  </form>
</Template>

<div class="alert" role="alert" m-if="list.error">
  We couldn't load your credit notes.
  <button type="button" class="link-button" @click="list.reload()">Try again</button>.
</div>

<div class="card empty none-yet" m-else-if="list.data?.recorded === 0">
  <p>No credit notes yet.</p>
  <p class="hint">A credit note is made from {{ terms.noun == 'invoice' ? 'an invoice' : 'a bill' }}: open the {{ terms.noun }} and choose Credit this {{ terms.noun }}. It reduces what's owed on it.</p>
  <RouterLink class="btn" :to="{ name: terms.routes.index }">See your {{ terms.nouns }}</RouterLink>
</div>

<div class="card empty" m-else-if="list.data && !list.data.total">
  No credit notes match these filters. <button type="button" class="link-button" @click="clearFilters()">Clear filters</button>
</div>

<div class="card" m-else-if="list.data" :class="{ stale: list.loading }" :aria-busy="list.loading ? 'true' : 'false'">
  <div class="table-wrap">
    <table class="credit-notes">
      <thead>
        <tr>
          <th scope="col" class="c-number">Number</th>
          <th scope="col" class="c-number">{{ terms.Noun }}</th>
          <th scope="col">{{ terms.Party }}</th>
          <th scope="col" class="c-date">Date</th>
          <th scope="col" class="num c-amount">Total</th>
          <th scope="col" class="c-status">Status</th>
        </tr>
      </thead>
      <tbody>
        <tr m-for="row in rows" :key="row.id">
          <td class="nowrap"><RouterLink :to="{ name: terms.routes.creditNote, params: { id: row.id } }">{{ row.number }}</RouterLink></td>
          <td class="nowrap"><RouterLink :to="{ name: terms.routes.show, params: { id: row.invoiceId } }">{{ row.invoiceNumber }}</RouterLink></td>
          <td>{{ row.customer }}</td>
          <td class="nowrap">{{ row.date }}</td>
          <td class="num">{{ row.total }}</td>
          <td><span class="tag status" :class="row.status">{{ row.statusLabel }}</span></td>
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

<div class="card" aria-busy="true" aria-label="Loading the credit notes" m-else>
  <span class="skeleton table-skeleton"></span>
</div>
`,
});
