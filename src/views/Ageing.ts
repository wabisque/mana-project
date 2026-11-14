/*
 * Aged receivables and aged payables, at /reports/aged-receivables
 * ("reports.aged-receivables") and /reports/aged-payables
 * ("reports.aged-payables"), inside AppLayout (P1, P13); the route's meta
 * says which side. As at a day (today unless chosen): each customer (or
 * supplier) with something owed, in name order, by how overdue — not yet
 * due, 1–30, 31–60, 61–90 and over 90 days — their payments settling their
 * oldest charges first (K, P13); the totals; and whether they agree with
 * Accounts receivable's (or payable's) balance on the day, which they do when
 * every line names its contact (K4). A name opens the contact's page. What
 * it covers is the URL's query; it loads as the other reports do (P15).
 */
import { computed, defineComponent, resource, useRoute } from "@ighx/mana";

import * as api from "@/api/stub";
import { CURRENCIES } from "@/api/stub";
import type { Ageing } from "@/api/stub";
import ReportTools from "@/components/ReportTools.mana";
import { fileName } from "@/exports/sheet";
import type { ReportSheet, SheetRow } from "@/exports/sheet";
import { reportQuery } from "@/shared/reports";
import { useSession } from "@/stores/session";
import { currencySymbol, money, rangeLabel, reportAmount } from "@/utilities/format";

// The brackets, in order (P13).
const BRACKETS: readonly { part: keyof Ageing; label: string }[] = [
  { part: "notDue", label: "Not yet due" },
  { part: "upTo30", label: "1–30 days" },
  { part: "upTo60", label: "31–60 days" },
  { part: "upTo90", label: "61–90 days" },
  { part: "over90", label: "Over 90 days" },
];

export default defineComponent({
  name: "Ageing",
  components: {
    ReportTools,
  },
  setup() {
    const route = useRoute();
    const sessionStore = useSession();

    const side = computed(() => route.meta.side == "Payables" ? "Payables" : "Receivables");
    const options = computed(() => reportQuery(route.query));
    const report = resource(() => api.ageing({ side: side.value, asAt: options.value.asAt }));

    const title = computed(() => side.value == "Payables" ? "Aged payables" : "Aged receivables");

    const view = computed(() => {
      const data = report.data;

      if(!data || data.side != side.value)
        return null;

      const amount = (value: number) => value ? reportAmount(value, data.currency) : "";
      const cells = (ageing: Ageing) => BRACKETS.map(({ part }) => ({ key: part, text: amount(ageing[part]) }));
      const account = data.side == "Payables" ? "Accounts payable" : "Accounts receivable";

      return {
        currencyName: `${CURRENCIES.find(({ code }) => code == data.currency)?.name ?? data.currency} (${currencySymbol(data.currency)})`,
        asAt: data.asAt,
        dayText: rangeLabel(null, data.asAt),
        who: data.side == "Payables" ? "Supplier" : "Customer",
        recorded: data.recorded,
        rows: data.rows.map(row => ({ ...row, cells: cells(row.ageing), total: reportAmount(row.ageing.total, data.currency) })),
        totals: { cells: BRACKETS.map(({ part }) => ({ key: part, text: reportAmount(data.totals[part], data.currency) })), total: reportAmount(data.totals.total, data.currency) },
        agrees: data.totals.total == data.balance
          ? `Agrees with ${account}'s balance on ${rangeLabel(null, data.asAt)}.`
          : null,
        differs: data.totals.total == data.balance ? null : `${account}'s balance is ${money(data.balance, data.currency)}: some of its lines name no contact.`,
        none: data.side == "Payables" ? "Nothing is owed to suppliers" : "Nobody owes anything",
      };
    });

    // The report as it leaves (P7).
    const sheet = computed((): ReportSheet | undefined => {
      const data = report.data;
      const current = view.value;

      if(!data || !current || !current.recorded || !data.rows.length)
        return undefined;

      const amounts = (ageing: Ageing) => [...BRACKETS.map(({ part }) => ageing[part]), ageing.total];
      const rows: SheetRow[] = data.rows.map(row => ({ kind: "row", cells: [row.name, ...amounts(row.ageing)] }));

      rows.push({ kind: "total", cells: ["Totals", ...amounts(data.totals)] });

      return {
        title: title.value,
        subtitle: `${sessionStore.organization?.name ?? ""} · as at ${current.dayText} · in ${current.currencyName}`,
        filename: fileName(title.value, data.asAt),
        currency: data.currency,
        columns: [current.who, ...BRACKETS.map(({ label }) => label), "Total"],
        rows,
      };
    });

    return {
      BRACKETS,
      report,
      sessionStore,
      sheet,
      title,
      view,
    };
  },
  template: /* HTML */ `
<div class="page-head"><h1>{{ title }}</h1></div>

<ReportTools :name="title == 'Aged payables' ? 'reports.aged-payables' : 'reports.aged-receivables'" :as-at="view?.asAt" :sheet="sheet" />

<div class="alert" role="alert" m-if="report.error">
  We couldn't load this report.
  <button type="button" class="link-button" @click="report.reload()">Try again</button>.
</div>

<div class="card report" aria-busy="true" aria-label="Loading the report" m-else-if="!view">
  <span class="skeleton" style="width: 35%; height: 18px"></span>
  <span class="skeleton table-skeleton"></span>
</div>

<section class="card report" aria-labelledby="report-title" m-else :class="{ stale: report.loading }" :aria-busy="report.loading ? 'true' : 'false'">
  <h2 class="report-title" id="report-title">{{ title }}</h2>
  <p class="report-sub">{{ sessionStore.organization?.name }} · as at {{ view.dayText }} · in {{ view.currencyName }}</p>
  <p class="empty" m-if="!view.recorded">Nothing was recorded by {{ view.dayText }}. Try a later day.</p>
  <p class="empty" m-else-if="!view.rows.length">{{ view.none }} on {{ view.dayText }}.</p>
  <Template m-else>
    <div class="table-wrap">
      <table class="statement ageing">
        <thead>
          <tr>
            <th scope="col">{{ view.who }}</th>
            <th scope="col" class="num" m-for="bracket in BRACKETS">{{ bracket.label }}</th>
            <th scope="col" class="num">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr class="account" m-for="row in view.rows" :key="row.contactId">
            <td><RouterLink :to="{ name: 'contacts.show', params: { id: row.contactId } }">{{ row.name }}</RouterLink> <span class="tag" m-if="row.archived">Archived</span></td>
            <td class="num" m-for="cell in row.cells" :key="cell.key">{{ cell.text }}</td>
            <td class="num"><b>{{ row.total }}</b></td>
          </tr>
          <tr class="grand">
            <td>Totals</td>
            <td class="num" m-for="cell in view.totals.cells" :key="cell.key">{{ cell.text }}</td>
            <td class="num">{{ view.totals.total }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="balanced" m-if="view.agrees">✓ {{ view.agrees }}</p>
    <p class="notice" role="note" m-else>{{ view.differs }}</p>
  </Template>
</section>
`,
});
