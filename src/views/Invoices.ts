/*
 * Sales › Invoices, at /sales/invoices ("sales.invoices.index"), inside
 * AppLayout (I11): what's owed on them, and of it what's overdue; tabs for
 * all, drafts, those awaiting payment, overdue, paid and voided ones, each with how
 * many match; dates (issued from and to) and a search in the number or the
 * customer's name. Then the invoices, newest first, 25 to a page: number,
 * customer, the date issued and due, total, what's owed, and the status with
 * a word on it (due in so many days, how much is paid, how late). A number
 * (or Draft) opens the invoice. New invoice opens the form, for anyone who
 * records.
 *
 * The tab, dates, search and page live in the URL's query
 * (`?show=overdue&from=2026-10-01&search=kumasi&page=2`), as Transactions'
 * filters do (T6): a filter changing replaces the URL and goes back to the
 * first page; the search waits until typing pauses; turning a page pushes.
 * The invoices load with resource(): a placeholder first, then the last page
 * (dimmed) while the next loads, and a message with Try again if they can't
 * be loaded. Every role sees them (I12).
 */
import { computed, defineComponent, onWatcherCleanup, ref, resource, useRoute, useRouter, watch } from "@ighx/mana";

import * as api from "@/api/stub";
import type { Invoice, InvoiceFilters, InvoiceShow } from "@/api/stub";
import { INVOICE_SHOWS, INVOICE_STATUSES } from "@/shared/invoices";
import { useSession } from "@/stores/session";
import { fullDate, money } from "@/utilities/format";
import { dateParam, pageParam, queryOf, sameQuery } from "@/utilities/query";

// How long the search waits after the last key before it filters, in milliseconds.
const SEARCH_PAUSE = 300;

const DAY = 24 * 60 * 60 * 1000;

function isShow(value: string | undefined): value is InvoiceShow {
  return INVOICE_SHOWS.some(one => one.show == value);
}

// The filters the URL's query holds; anything malformed is left out.
function filtersOf(query: Readonly<Record<string, string>>): InvoiceFilters {
  return {
    show: isShow(query.show) ? query.show : "all",
    from: dateParam(query.from),
    to: dateParam(query.to),
    search: query.search?.trim() ?? "",
    page: pageParam(query.page),
  };
}

// The query for some filters: only what's set, with All and the first page left out.
function invoiceQuery(filters: InvoiceFilters) {
  return queryOf({ show: filters.show == "all" ? null : filters.show, from: filters.from, to: filters.to, search: filters.search, page: filters.page });
}

// Days from one date to another ("2026-11-02" to "2026-11-05" is 3).
function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

// A word on an invoice's status, under it: when it's due, what's paid, how late, when it was voided.
function statusNote(invoice: Invoice, today: string, currency: string) {
  const days = daysBetween(today, invoice.dueDate);

  switch(invoice.status) {
    case "draft":
      return "Not issued";
    case "paid":
      return "Nothing owed";
    case "overdue":
      return `${-days} ${days == -1 ? "day" : "days"} overdue`;
    case "partPaid":
      return `${money(invoice.total - invoice.owed, currency)} paid`;
    case "issued":
      return days == 0 ? "Due today" : `Due in ${days} ${days == 1 ? "day" : "days"}`;
    case "void":
      return invoice.voidedAt ? `Voided ${fullDate(invoice.voidedAt.slice(0, 10))}` : "Voided";
  }
}

export default defineComponent({
  name: "Invoices",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const sessionStore = useSession();

    const filters = computed(() => filtersOf(route.query));
    const list = resource(() => api.invoices(filters.value));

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
    function apply(changes: Partial<InvoiceFilters>) {
      const query = invoiceQuery({ ...filters.value, ...changes, page: 1 });

      if(!sameQuery(query, invoiceQuery(filters.value)))
        void router.replace({ name: "sales.invoices.index", query });
    }

    watch([from, to], ([from, to]) => apply({ from: from || null, to: to || null }));

    watch(search, value => {
      const timer = setTimeout(() => apply({ search: value.trim() }), SEARCH_PAUSE);

      onWatcherCleanup(() => clearTimeout(timer));
    });

    function clearFilters() {
      void router.replace({ name: "sales.invoices.index" });
    }

    function turnTo(page: number) {
      void router.push({ name: "sales.invoices.index", query: invoiceQuery({ ...filters.value, page }) });
    }

    const tabs = computed(() => INVOICE_SHOWS.map(({ show, label }) => ({ show, label, count: list.data?.counts[show] ?? null, current: filters.value.show == show })));

    // What's owed, and of it what's overdue.
    const owedLine = computed(() => {
      const data = list.data;

      return data ? { owed: money(data.owed, data.currency), overdue: data.overdue ? money(data.overdue, data.currency) : null } : null;
    });

    // The page's rows, written out.
    const rows = computed(() => {
      const data = list.data;

      return data ? data.rows.map(invoice => ({
        id: invoice.id,
        number: invoice.number,
        customer: invoice.contactName,
        issued: invoice.number ? fullDate(invoice.date) : "—",
        due: invoice.number ? fullDate(invoice.dueDate) : "—",
        total: money(invoice.total, data.currency),
        owed: invoice.number && invoice.status != "void" ? money(invoice.owed, data.currency) : "—",
        status: invoice.status,
        statusLabel: INVOICE_STATUSES[invoice.status],
        note: statusNote(invoice, data.today, data.currency),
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
      owedLine,
      pages,
      range,
      rows,
      search,
      sessionStore,
      tabs,
      to,
      turnTo,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>Invoices</h1>
  <div class="spacer"></div>
  <RouterLink class="btn primary" :to="{ name: 'sales.invoices.create' }" m-if="sessionStore.canRecord">New invoice</RouterLink>
</div>

<Template m-if="list.data?.recorded !== 0">
  <div class="tabs" role="group" aria-label="Show">
    <button type="button" class="tab" m-for="tab in tabs" :key="tab.show" :aria-pressed="tab.current ? 'true' : 'false'" @click="apply({ show: tab.show })">
      {{ tab.label }} <b m-if="tab.count !== null">{{ tab.count }}</b>
    </button>
  </div>

  <form class="filters" role="search" aria-label="Filter invoices" @submit.prevent>
    <div class="field f-search">
      <label for="invoice-search">Search</label>
      <input type="search" id="invoice-search" placeholder="Number or customer" autocomplete="off" m-model="search">
    </div>
    <div class="field f-date">
      <label for="invoice-from">Issued from</label>
      <input type="date" id="invoice-from" m-model="from">
    </div>
    <div class="field f-date">
      <label for="invoice-to">To</label>
      <input type="date" id="invoice-to" m-model="to">
    </div>
    <button type="button" class="link-button clear-filters" m-if="hasFilters" @click="clearFilters()">Clear filters</button>
  </form>

  <p class="owed-line" m-if="owedLine">
    Owed to you <b>{{ owedLine.owed }}</b><Template m-if="owedLine.overdue">, of which <b>{{ owedLine.overdue }}</b> overdue</Template>.
  </p>
</Template>

<div class="alert" role="alert" m-if="list.error">
  We couldn't load your invoices.
  <button type="button" class="link-button" @click="list.reload()">Try again</button>.
</div>

<div class="card empty none-yet" m-else-if="list.data?.recorded === 0">
  <p>No invoices yet.</p>
  <p class="hint">An invoice charges a customer: once it's issued it's in the books, and their payments settle it.</p>
  <RouterLink class="btn primary" :to="{ name: 'sales.invoices.create' }" m-if="sessionStore.canRecord">Create your first invoice</RouterLink>
</div>

<div class="card empty" m-else-if="list.data && !list.data.total">
  No invoices match these filters. <button type="button" class="link-button" @click="clearFilters()">Clear filters</button>
</div>

<div class="card" m-else-if="list.data" :class="{ stale: list.loading }" :aria-busy="list.loading ? 'true' : 'false'">
  <div class="table-wrap">
    <table class="invoices">
      <thead>
        <tr>
          <th scope="col" class="c-number">Number</th>
          <th scope="col">Customer</th>
          <th scope="col" class="c-date">Issued</th>
          <th scope="col" class="c-date">Due</th>
          <th scope="col" class="num c-amount">Total</th>
          <th scope="col" class="num c-amount">Owed</th>
          <th scope="col" class="c-status">Status</th>
        </tr>
      </thead>
      <tbody>
        <tr m-for="row in rows" :key="row.id">
          <td class="nowrap"><RouterLink :to="{ name: 'sales.invoices.show', params: { id: row.id } }"><Template m-if="row.number">{{ row.number }}</Template><i m-else>Draft</i></RouterLink></td>
          <td>{{ row.customer }}</td>
          <td class="nowrap">{{ row.issued }}</td>
          <td class="nowrap">{{ row.due }}</td>
          <td class="num">{{ row.total }}</td>
          <td class="num">{{ row.owed }}</td>
          <td><span class="tag status" :class="row.status">{{ row.statusLabel }}</span> <span class="touched">{{ row.note }}</span></td>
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

<div class="card" aria-busy="true" aria-label="Loading the invoices" m-else>
  <span class="skeleton table-skeleton"></span>
</div>
`,
});
