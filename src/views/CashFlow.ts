/*
 * The cash flow statement, at /reports/cash-flow ("reports.cash-flow"),
 * inside AppLayout (P1, P11): for a period, the direct method — cash and
 * bank at the start; what each account on the other side of the cash lines
 * brought in or paid out, by its class (operating, investing, financing:
 * its sub-type's, or what its form chose), with each class's net; the net
 * change; what exchange rates did to cash in another currency (worked out);
 * and cash and bank at the end. Moves between cash accounts, and the opening
 * entry, aren't cash flowing. The period before or the same period last
 * year can sit beside it (P4); Summary shows each class's net alone (P5).
 * An account's amount opens its entries for the period (P6). What it covers
 * is the URL's query; it loads as the other reports do (P15).
 */
import { computed, defineComponent, resource, useRoute } from "@ighx/mana";

import * as api from "@/api/stub";
import { CURRENCIES } from "@/api/stub";
import type { CashFlowSection } from "@/api/stub";
import ReportTable from "@/components/ReportTable.mana";
import ReportTools from "@/components/ReportTools.mana";
import { fileName } from "@/exports/sheet";
import { lineRow, reportQuery, statementSheet } from "@/shared/reports";
import type { ReportRow } from "@/shared/reports";
import { useSession } from "@/stores/session";
import { currencySymbol, rangeLabel } from "@/utilities/format";

export default defineComponent({
  name: "CashFlow",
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

      return api.cashFlow({ period, from, to, compare });
    });

    const view = computed(() => {
      const data = report.data;
      const first = data?.columns[0];

      if(!data || !first)
        return null;

      // A class's heading, its accounts (unless Summary) and its net.
      const section = (label: string, part: CashFlowSection): ReportRow[] => [
        { key: `${label}/heading`, kind: "type", label: `${label} activities`, code: null, accountId: null, amounts: [] },
        ...options.value.summary ? [] : part.rows.map((row): ReportRow => ({ key: `${label}/${row.accountId}`, kind: "account", label: row.name, code: row.code, accountId: row.accountId, amounts: row.amounts })),
        lineRow(`Net cash from ${label.toLowerCase()} activities`, part.totals, "total"),
      ];
      const period = rangeLabel(first.from, first.to);

      return {
        currency: data.currency,
        currencyName: `${CURRENCIES.find(({ code }) => code == data.currency)?.name ?? data.currency} (${currencySymbol(data.currency)})`,
        period,
        from: first.from ?? undefined,
        to: first.to,
        columns: data.columns.map(column => rangeLabel(column.from, column.to)),
        recorded: data.recorded,
        rows: [
          lineRow("Cash and bank at the start", data.start, "subtotal"),
          ...section("Operating", data.operating),
          ...section("Investing", data.investing),
          ...section("Financing", data.financing),
          lineRow("Net change in cash and bank", data.netChange, "total"),
          ...data.exchange.some(Boolean) ? [{ key: "exchange", kind: "account", label: "Effect of exchange rates on cash", code: null, accountId: null, amounts: data.exchange } satisfies ReportRow] : [],
          lineRow("Cash and bank at the end", data.end, "grand"),
        ],
      };
    });

    // The report as it leaves (P7).
    const sheet = computed(() => {
      const current = view.value;

      return current && current.recorded
        ? statementSheet({ title: "Cash flow", subtitle: `${sessionStore.organization?.name ?? ""} · ${current.period} · in ${current.currencyName}`, filename: fileName("cash flow", current.from ?? "", "to", current.to), currency: current.currency }, current.columns, current.rows, "Cash paid to or received from")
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
<div class="page-head"><h1>Cash flow</h1></div>

<ReportTools name="reports.cash-flow" range compare summary :from="view?.from" :to="view?.to" :sheet="sheet" />

<div class="alert" role="alert" m-if="report.error">
  We couldn't load this report.
  <button type="button" class="link-button" @click="report.reload()">Try again</button>.
</div>

<div class="card report" aria-busy="true" aria-label="Loading the report" m-else-if="!view">
  <span class="skeleton" style="width: 35%; height: 18px"></span>
  <span class="skeleton table-skeleton"></span>
</div>

<section class="card report" aria-labelledby="report-title" m-else :class="{ stale: report.loading }" :aria-busy="report.loading ? 'true' : 'false'">
  <h2 class="report-title" id="report-title">Cash flow</h2>
  <p class="report-sub">{{ sessionStore.organization?.name }} · {{ view.period }} · in {{ view.currencyName }}</p>
  <p class="empty" m-if="!view.recorded">Nothing was recorded in {{ view.period }}. Try another period.</p>
  <Template m-else>
    <ReportTable heading="Cash paid to or received from" :columns="view.columns" :rows="view.rows" :currency="view.currency" :from="view.from" :to="view.to" />
    <p class="hint report-hint">Moves between cash and bank accounts, and the opening balances, aren't cash flowing, so they're left out.</p>
  </Template>
</section>
`,
});
