/*
 * The balance sheet, at /reports/balance-sheet ("reports.balance-sheet"),
 * inside AppLayout (P1): as at a day (today unless chosen), assets,
 * liabilities and equity by sub-type and account (P5), with a month before
 * or a year before beside it (P4). Current year earnings — income less
 * expenses since the fiscal year started — is worked out, and earlier years'
 * profit folds into retained earnings, with no closing entries (P9); an
 * account in another currency is worth its balance at the rate on the day,
 * the difference in current year earnings (P10), so assets equal liabilities
 * and equity, which the report says. What it covers is the URL's query.
 * It loads as profit and loss does (P15).
 */
import { computed, defineComponent, resource, useRoute } from "@ighx/mana";

import * as api from "@/api/stub";
import { CURRENCIES } from "@/api/stub";
import ReportTable from "@/components/ReportTable.mana";
import ReportTools from "@/components/ReportTools.mana";
import { fileName } from "@/exports/sheet";
import { lineRow, reportQuery, sectionRows, statementSheet } from "@/shared/reports";
import { useSession } from "@/stores/session";
import { currencySymbol, money, rangeLabel } from "@/utilities/format";

export default defineComponent({
  name: "BalanceSheet",
  components: {
    ReportTable,
    ReportTools,
  },
  setup() {
    const route = useRoute();
    const sessionStore = useSession();

    const options = computed(() => reportQuery(route.query));
    const report = resource(() => {
      const { asAt, compare } = options.value;

      return api.balanceSheet({ asAt, compare });
    });

    const view = computed(() => {
      const data = report.data;

      if(!data)
        return null;

      const switches = { summary: options.value.summary, zeros: options.value.zeros };
      const day = data.columns[0]?.to ?? "";
      const assets = data.assets.totals[0] ?? 0;

      return {
        currency: data.currency,
        currencyName: `${CURRENCIES.find(({ code }) => code == data.currency)?.name ?? data.currency} (${currencySymbol(data.currency)})`,
        day,
        dayText: rangeLabel(null, day),
        columns: data.columns.map(column => rangeLabel(column.from, column.to)),
        recorded: data.recorded,
        balanced: assets == (data.liabilitiesAndEquity[0] ?? 0) ? `Assets equal liabilities and equity: ${money(assets, data.currency)}.` : null,
        rows: [
          ...sectionRows(data.assets, switches),
          ...sectionRows(data.liabilities, switches),
          ...sectionRows(data.equity, switches),
          lineRow("Total liabilities and equity", data.liabilitiesAndEquity, "grand"),
        ],
      };
    });

    // The report as it leaves (P7).
    const sheet = computed(() => {
      const current = view.value;

      return current && current.recorded
        ? statementSheet({ title: "Balance sheet", subtitle: `${sessionStore.organization?.name ?? ""} · as at ${current.dayText} · in ${current.currencyName}`, filename: fileName("balance sheet", current.day), currency: current.currency }, current.columns, current.rows)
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
<div class="page-head"><h1>Balance sheet</h1></div>

<ReportTools name="reports.balance-sheet" compare summary zeros :as-at="view?.day" :sheet="sheet" />

<div class="alert" role="alert" m-if="report.error">
  We couldn't load this report.
  <button type="button" class="link-button" @click="report.reload()">Try again</button>.
</div>

<div class="card report" aria-busy="true" aria-label="Loading the report" m-else-if="!view">
  <span class="skeleton" style="width: 35%; height: 18px"></span>
  <span class="skeleton table-skeleton"></span>
</div>

<section class="card report" aria-labelledby="report-title" m-else :class="{ stale: report.loading }" :aria-busy="report.loading ? 'true' : 'false'">
  <h2 class="report-title" id="report-title">Balance sheet</h2>
  <p class="report-sub">{{ sessionStore.organization?.name }} · as at {{ view.dayText }} · in {{ view.currencyName }}</p>
  <p class="empty" m-if="!view.recorded">Nothing was recorded by {{ view.dayText }}. Try a later day.</p>
  <Template m-else>
    <ReportTable :columns="view.columns" :rows="view.rows" :currency="view.currency" :to="view.day" />
    <p class="balanced" m-if="view.balanced">✓ {{ view.balanced }}</p>
  </Template>
</section>
`,
});
