/*
 * Sales › Invoices, at /sales/invoices ("sales.invoices.index"), and
 * Purchases › Bills, at /purchases/bills ("purchases.bills.index"), the
 * route's meta saying which (I1), inside AppLayout (I11): what's owed on them
 * (to the organization, or by it), and of it what's overdue; tabs for all,
 * drafts, those awaiting payment, overdue, paid (or credited in full) and
 * voided ones, each with how many match; dates (from and to) and a search in
 * the number (a bill's, the supplier's) or the contact's name. Then they're listed, newest first,
 * 25 to a page: number, customer or supplier, the date and when it's due,
 * total, what's owed, and the status with a word on it (due in so many days,
 * how much is paid, how late). A number (or Draft) opens it. New invoice (or
 * New bill) opens the form, for anyone who records.
 *
 * The tab, dates, search and page live in the URL's query
 * (`?show=overdue&from=2026-10-01&search=kumasi&page=2`), as Transactions'
 * filters do (T6): a filter changing replaces the URL and goes back to the
 * first page; the search waits until typing pauses; turning a page pushes.
 * They load with resource(): a placeholder first, then the last page
 * (dimmed) while the next loads, and a message with Try again if they can't
 * be loaded. Every role sees them (I12).
 */
import { computed, defineComponent, onWatcherCleanup, ref, resource, useRoute, useRouter, watch } from "@ighx/mana";

import * as api from "@/api/stub";
import type { Invoice, InvoiceFilters, InvoiceShow } from "@/api/stub";
import { DOCUMENT_TERMS, INVOICE_SHOWS, INVOICE_STATUSES, kindOf } from "@/shared/invoices";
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
      return invoice.kind == "bill" ? "Not entered" : "Not issued";
    case "paid":
    case "credited":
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

    const kind = computed(() => kindOf(route.meta));
    const terms = computed(() => DOCUMENT_TERMS[kind.value]);
    const filters = computed(() => filtersOf(route.query));
    const list = resource(() => kind.value == "bill" ? api.bills(filters.value) : api.invoices(filters.value));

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
        void router.replace({ name: terms.value.routes.index, query });
    }

    watch([from, to], ([from, to]) => apply({ from: from || null, to: to || null }));

    watch(search, value => {
      const timer = setTimeout(() => apply({ search: value.trim() }), SEARCH_PAUSE);

      onWatcherCleanup(() => clearTimeout(timer));
    });

    function clearFilters() {
      void router.replace({ name: terms.value.routes.index });
    }

    function turnTo(page: number) {
      void router.push({ name: terms.value.routes.index, query: invoiceQuery({ ...filters.value, page }) });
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
        owed: invoice.status != "draft" && invoice.status != "void" ? money(invoice.owed, data.currency) : "—",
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
      kind,
      list,
      owedLine,
      pages,
      range,
      rows,
      search,
      sessionStore,
      tabs,
      terms,
      to,
      turnTo,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>{{ terms.Nouns }}</h1>
  <div class="spacer"></div>
  <RouterLink class="btn primary" :to="{ name: terms.routes.create }" m-if="sessionStore.canRecord">New {{ terms.noun }}</RouterLink>
</div>

<Template m-if="list.data?.recorded !== 0">
  <div class="tabs" role="group" aria-label="Show">
    <button type="button" class="tab" m-for="tab in tabs" :key="tab.show" :aria-pressed="tab.current ? 'true' : 'false'" @click="apply({ show: tab.show })">
      {{ tab.label }} <b m-if="tab.count !== null">{{ tab.count }}</b>
    </button>
  </div>

  <form class="filters" role="search" :aria-label="'Filter ' + terms.nouns" @submit.prevent>
    <div class="field f-search">
      <label for="invoice-search">Search</label>
      <input type="search" id="invoice-search" :placeholder="kind == 'bill' ? 'Supplier or their number' : 'Number or customer'" autocomplete="off" m-model="search">
    </div>
    <div class="field f-date">
      <label for="invoice-from">{{ terms.dateLabel }} from</label>
      <input type="date" id="invoice-from" m-model="from">
    </div>
    <div class="field f-date">
      <label for="invoice-to">To</label>
      <input type="date" id="invoice-to" m-model="to">
    </div>
    <button type="button" class="link-button clear-filters" m-if="hasFilters" @click="clearFilters()">Clear filters</button>
  </form>

  <p class="owed-line" m-if="owedLine">
    {{ terms.owedLabel }} <b>{{ owedLine.owed }}</b><Template m-if="owedLine.overdue">, of which <b>{{ owedLine.overdue }}</b> overdue</Template>.
  </p>
</Template>

<div class="alert" role="alert" m-if="list.error">
  We couldn't load your {{ terms.nouns }}.
  <button type="button" class="link-button" @click="list.reload()">Try again</button>.
</div>

<div class="card empty none-yet" m-else-if="list.data?.recorded === 0">
  <p>No {{ terms.nouns }} yet.</p>
  <p class="hint" m-if="kind == 'bill'">A bill records what a supplier charges you: once it's entered it's in the books, and paying it settles it.</p>
  <p class="hint" m-else>An invoice charges a customer: once it's issued it's in the books, and their payments settle it.</p>
  <RouterLink class="btn primary" :to="{ name: terms.routes.create }" m-if="sessionStore.canRecord">{{ kind == 'bill' ? "Enter your first bill" : "Create your first invoice" }}</RouterLink>
</div>

<div class="card empty" m-else-if="list.data && !list.data.total">
  No {{ terms.nouns }} match these filters. <button type="button" class="link-button" @click="clearFilters()">Clear filters</button>
</div>

<div class="card" m-else-if="list.data" :class="{ stale: list.loading }" :aria-busy="list.loading ? 'true' : 'false'">
  <div class="table-wrap">
    <table class="invoices">
      <thead>
        <tr>
          <th scope="col" class="c-number">{{ terms.numberLabel }}</th>
          <th scope="col">{{ terms.Party }}</th>
          <th scope="col" class="c-date">{{ terms.dateLabel }}</th>
          <th scope="col" class="c-date">Due</th>
          <th scope="col" class="num c-amount">Total</th>
          <th scope="col" class="num c-amount">Owed</th>
          <th scope="col" class="c-status">Status</th>
        </tr>
      </thead>
      <tbody>
        <tr m-for="row in rows" :key="row.id">
          <td class="nowrap"><RouterLink :to="{ name: terms.routes.show, params: { id: row.id } }"><Template m-if="row.number">{{ row.number }}</Template><i m-else>Draft</i></RouterLink></td>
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

<div class="card" aria-busy="true" :aria-label="'Loading the ' + terms.nouns" m-else>
  <span class="skeleton table-skeleton"></span>
</div>
`,
});
