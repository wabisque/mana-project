/*
 * The VAT summary, at /reports/vat ("reports.vat"), inside AppLayout (P1,
 * P12): for a period, each account under the Tax sub-type — what it
 * collected (its credits) and paid (its debits: input tax, and payments to
 * the tax office), each less its credit notes' (ours off collected,
 * suppliers' off paid), and the net to pay — with the totals: to pay, or, when
 * the net is negative, to reclaim. The period before or the same period
 * last year can sit beside it, as its net (P4). An amount opens the
 * account's entries for the period (P6). What it covers is the URL's query;
 * it loads as the other reports do (P15).
 */
import { computed, defineComponent, resource, useRoute } from "@ighx/mana";

import * as api from "@/api/stub";
import { CURRENCIES } from "@/api/stub";
import ReportTools from "@/components/ReportTools.mana";
import { fileName } from "@/exports/sheet";
import type { ReportSheet, SheetRow } from "@/exports/sheet";
import { reportQuery } from "@/shared/reports";
import { useSession } from "@/stores/session";
import { currencySymbol, rangeLabel, reportAmount } from "@/utilities/format";

export default defineComponent({
  name: "VatSummary",
  components: {
    ReportTools,
  },
  setup() {
    const route = useRoute();
    const sessionStore = useSession();

    const options = computed(() => reportQuery(route.query));
    const report = resource(() => {
      const { period, from, to, compare } = options.value;

      return api.vatSummary({ period, from, to, compare });
    });

    const view = computed(() => {
      const data = report.data;
      const first = data?.columns[0];

      if(!data || !first)
        return null;

      const amount = (value: number | undefined) => reportAmount(value ?? 0, data.currency);
      const target = (accountId: number) => ({ name: "accounts.show", params: { id: accountId }, query: { ...first.from ? { from: first.from } : {}, to: first.to } });
      const period = rangeLabel(first.from, first.to);
      const net = data.totals.net[0] ?? 0;

      return {
        currencyName: `${CURRENCIES.find(({ code }) => code == data.currency)?.name ?? data.currency} (${currencySymbol(data.currency)})`,
        period,
        from: first.from ?? undefined,
        to: first.to,
        compared: data.columns.slice(1).map(column => rangeLabel(column.from, column.to)),
        recorded: data.recorded,
        rows: data.rows.map(row => ({
          ...row,
          target: target(row.accountId),
          collectedText: amount(row.collected[0]),
          paidText: amount(row.paid[0]),
          netText: amount(row.net[0]),
          others: row.net.slice(1).map((value, index) => ({ key: index, text: amount(value) })),
        })),
        totalLabel: net < 0 ? "To reclaim" : "To pay",
        totals: {
          collected: amount(data.totals.collected[0]),
          paid: amount(data.totals.paid[0]),
          net: amount(Math.abs(net)),
          others: data.totals.net.slice(1).map((value, index) => ({ key: index, text: amount(value) })),
        },
      };
    });

    // The report as it leaves (P7).
    const sheet = computed((): ReportSheet | undefined => {
      const data = report.data;
      const current = view.value;

      if(!data || !current || !current.recorded || !data.rows.length)
        return undefined;

      const rows: SheetRow[] = data.rows.map(row => ({ kind: "row", cells: [row.code ?? "", row.name, row.collected[0] ?? 0, row.paid[0] ?? 0, ...row.net] }));

      rows.push({ kind: "total", cells: ["", current.totalLabel, data.totals.collected[0] ?? 0, data.totals.paid[0] ?? 0, ...data.totals.net] });

      return {
        title: "VAT summary",
        subtitle: `${sessionStore.organization?.name ?? ""} · ${current.period} · in ${current.currencyName}`,
        filename: fileName("vat summary", current.from ?? "", "to", current.to),
        currency: data.currency,
        columns: ["Code", "Tax account", "Collected", "Paid", "Net", ...current.compared.map(label => `Net, ${label}`)],
        rows,
      };
    });

    return {
      report,
      sessionStore,
      sheet,
      view,
    };
  },
  template: /* HTML */ `
<div class="page-head"><h1>VAT summary</h1></div>

<ReportTools name="reports.vat" range compare :from="view?.from" :to="view?.to" :sheet="sheet" />

<div class="alert" role="alert" m-if="report.error">
  We couldn't load this report.
  <button type="button" class="link-button" @click="report.reload()">Try again</button>.
</div>

<div class="card report" aria-busy="true" aria-label="Loading the report" m-else-if="!view">
  <span class="skeleton" style="width: 35%; height: 18px"></span>
  <span class="skeleton table-skeleton"></span>
</div>

<section class="card report" aria-labelledby="report-title" m-else :class="{ stale: report.loading }" :aria-busy="report.loading ? 'true' : 'false'">
  <h2 class="report-title" id="report-title">VAT summary</h2>
  <p class="report-sub">{{ sessionStore.organization?.name }} · {{ view.period }} · in {{ view.currencyName }}</p>
  <p class="empty" m-if="!view.recorded">Nothing was recorded in {{ view.period }}. Try another period.</p>
  <Template m-else>
    <p class="empty" m-if="!view.rows.length">There are no Tax accounts. Add one under Liabilities › Tax to see what's collected and paid.</p>
    <div class="table-wrap" m-else>
      <table class="statement vat">
        <thead>
          <tr>
            <th scope="col">Tax account</th>
            <th scope="col" class="num">Collected</th>
            <th scope="col" class="num">Paid</th>
            <th scope="col" class="num">Net</th>
            <th scope="col" class="num" m-for="label in view.compared">Net, {{ label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr class="account" m-for="row in view.rows" :key="row.accountId">
            <td><span class="code" m-if="row.code">{{ row.code }}</span> {{ row.name }}</td>
            <td class="num"><RouterLink :to="row.target">{{ row.collectedText }}</RouterLink></td>
            <td class="num"><RouterLink :to="row.target">{{ row.paidText }}</RouterLink></td>
            <td class="num">{{ row.netText }}</td>
            <td class="num" m-for="cell in row.others" :key="cell.key">{{ cell.text }}</td>
          </tr>
          <tr class="grand">
            <td>{{ view.totalLabel }}</td>
            <td class="num">{{ view.totals.collected }}</td>
            <td class="num">{{ view.totals.paid }}</td>
            <td class="num">{{ view.totals.net }}</td>
            <td class="num" m-for="cell in view.totals.others" :key="cell.key">{{ cell.text }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="hint report-hint">Collected is what each Tax account was credited in the period, less your credit notes' tax; paid, what it was debited (input tax, and payments to the tax office), less suppliers' credit notes' tax. A negative net is to reclaim.</p>
  </Template>
</section>
`,
});
