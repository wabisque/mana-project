/*
 * Profit and loss, at /reports/profit-and-loss ("reports.profit-and-loss"),
 * inside AppLayout (P1): for a period — a preset following the fiscal year,
 * or a custom one — income, cost of sales and gross profit, expenses, and net
 * profit, by sub-type and account (P5), with the period before or the same
 * period last year beside it (P4). An unrealised exchange gain or loss on
 * the accounts in another currency is worked out under other income or
 * expenses (P10). What it covers is the URL's query (ReportTools).
 * It loads with resource() as the query changes: a placeholder the first
 * time, the last figures dimmed while new ones load, a message with Try
 * again, and "Nothing was recorded" for an empty period (P15).
 */
import { computed, defineComponent, resource, useRoute } from "@ighx/mana";

import * as api from "@/api/stub";
import { CURRENCIES } from "@/api/stub";
import ReportTable from "@/components/ReportTable.mana";
import ReportTools from "@/components/ReportTools.mana";
import { fileName } from "@/exports/sheet";
import { lineRow, reportQuery, sectionRows, statementSheet } from "@/shared/reports";
import { useSession } from "@/stores/session";
import { currencySymbol, rangeLabel } from "@/utilities/format";

export default defineComponent({
  name: "ProfitAndLoss",
  components: {
    ReportTable,
    ReportTools,
  },
  setup() {
    const route = useRoute();
    const sessionStore = useSession();

    const options = computed(() => reportQuery(route.query));
    const report = resource(() => {
      const { period, from, to, compare } = options.value;

      return api.profitAndLoss({ period, from, to, compare });
    });

    const view = computed(() => {
      const data = report.data;

      if(!data)
        return null;

      const switches = { summary: options.value.summary, zeros: options.value.zeros };
      const first = data.columns[0];

      return {
        currency: data.currency,
        currencyName: `${CURRENCIES.find(({ code }) => code == data.currency)?.name ?? data.currency} (${currencySymbol(data.currency)})`,
        period: first ? rangeLabel(first.from, first.to) : "",
        from: first?.from ?? undefined,
        to: first?.to,
        columns: data.columns.map(column => rangeLabel(column.from, column.to)),
        recorded: data.recorded,
        rows: [
          ...sectionRows(data.income, switches),
          ...sectionRows(data.costOfSales, switches),
          lineRow("Gross profit", data.grossProfit, "total"),
          ...sectionRows(data.expenses, switches),
          lineRow("Net profit", data.netProfit, "grand"),
        ],
      };
    });

    // The report as it leaves (P7).
    const sheet = computed(() => {
      const current = view.value;

      return current && current.recorded
        ? statementSheet({ title: "Profit and loss", subtitle: `${sessionStore.organization?.name ?? ""} · ${current.period} · in ${current.currencyName}`, filename: fileName("profit and loss", current.from ?? "", "to", current.to ?? ""), currency: current.currency }, current.columns, current.rows)
        : undefined;
    });

    return {
      report,
      sessionStore,
      sheet,
      view,
    };
  },
  template: /* HTML */ `
<div class="page-head"><h1>Profit and loss</h1></div>

<ReportTools name="reports.profit-and-loss" range compare summary zeros :from="view?.from" :to="view?.to" :sheet="sheet" />

<div class="alert" role="alert" m-if="report.error">
  We couldn't load this report.
  <button type="button" class="link-button" @click="report.reload()">Try again</button>.
</div>

<div class="card report" aria-busy="true" aria-label="Loading the report" m-else-if="!view">
  <span class="skeleton" style="width: 35%; height: 18px"></span>
  <span class="skeleton table-skeleton"></span>
</div>

<section class="card report" aria-labelledby="report-title" m-else :class="{ stale: report.loading }" :aria-busy="report.loading ? 'true' : 'false'">
  <h2 class="report-title" id="report-title">Profit and loss</h2>
  <p class="report-sub">{{ sessionStore.organization?.name }} · {{ view.period }} · in {{ view.currencyName }}</p>
  <p class="empty" m-if="!view.recorded">Nothing was recorded in {{ view.period }}. Try another period.</p>
  <ReportTable m-else :columns="view.columns" :rows="view.rows" :currency="view.currency" :from="view.from" :to="view.to" />
</section>
`,
});
