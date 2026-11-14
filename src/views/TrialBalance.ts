/*
 * The trial balance, at /reports/trial-balance ("reports.trial-balance"),
 * inside AppLayout (P1): as at a day (today unless chosen), every account's
 * balance as a debit or a credit, in code order, and their totals, which
 * agree — which the report says. Income and expenses are since the fiscal
 * year started; earlier years' earnings and the year's unrealised exchange
 * gain or loss are worked out (P9, P10). A month or a year before can sit
 * beside it (P4). Summary shows each sub-type's net balance instead of its
 * accounts, and accounts with nothing are left out unless Show zero
 * balances is on (P5). An account's amount opens its entries to that day
 * (P6). What it covers is the URL's query; it loads as the other reports do
 * (P15).
 */
import { computed, defineComponent, resource, useRoute } from "@ighx/mana";

import * as api from "@/api/stub";
import { CURRENCIES } from "@/api/stub";
import type { TrialRow } from "@/api/stub";
import ReportTools from "@/components/ReportTools.mana";
import { fileName } from "@/exports/sheet";
import type { ReportSheet, SheetRow } from "@/exports/sheet";
import { ACCOUNT_TYPE_ORDER } from "@/shared/accounts";
import { reportQuery } from "@/shared/reports";
import { useSession } from "@/stores/session";
import { currencySymbol, rangeLabel, reportAmount } from "@/utilities/format";

export default defineComponent({
  name: "TrialBalance",
  components: {
    ReportTools,
  },
  setup() {
    const route = useRoute();
    const sessionStore = useSession();

    const options = computed(() => reportQuery(route.query));
    const report = resource(() => {
      const { asAt, compare } = options.value;

      return api.trialBalance({ asAt, compare });
    });

    const view = computed(() => {
      const data = report.data;

      if(!data)
        return null;

      const day = data.columns[0]?.to ?? "";
      const width = data.columns.length;
      const amount = (value: number | undefined) => value ? reportAmount(value, data.currency) : "";
      const shown = data.rows.filter(row => options.value.zeros || [...row.debit, ...row.credit].some(Boolean));
      // With Summary, each sub-type's accounts netted into one balance, as a debit or a credit.
      const rows: (Omit<TrialRow, "type"> & { key: string })[] = options.value.summary
        ? ACCOUNT_TYPE_ORDER.flatMap(type => [...new Set(shown.filter(row => row.type == type).map(row => row.subType))].map(subType => {
          const net = Array.from({ length: width }, (_, column) => shown.filter(row => row.type == type && row.subType == subType).reduce((sum, row) => sum + (row.debit[column] ?? 0) - (row.credit[column] ?? 0), 0));

          return { key: `${type}/${subType}`, accountId: null, code: null, name: subType, subType, debit: net.map(value => Math.max(value, 0)), credit: net.map(value => Math.max(-value, 0)) };
        }))
        : shown.map(row => ({ ...row, key: `${row.accountId ?? row.name}` }));

      return {
        currency: data.currency,
        currencyName: `${CURRENCIES.find(({ code }) => code == data.currency)?.name ?? data.currency} (${currencySymbol(data.currency)})`,
        day,
        dayText: rangeLabel(null, day),
        compared: data.columns.slice(1).map(column => rangeLabel(column.from, column.to)),
        recorded: data.recorded,
        balanced: data.totals.debit[0] == data.totals.credit[0],
        summary: options.value.summary,
        rows: rows.map(row => ({
          ...row,
          worked: !options.value.summary && row.accountId === null,
          cells: Array.from({ length: width }, (_, column) => ({ key: column, debit: amount(row.debit[column]), credit: amount(row.credit[column]) })),
          target: row.accountId === null ? null : { name: "accounts.show", params: { id: row.accountId }, query: { to: day } },
        })),
        totals: Array.from({ length: width }, (_, column) => ({ key: column, debit: reportAmount(data.totals.debit[column] ?? 0, data.currency), credit: reportAmount(data.totals.credit[column] ?? 0, data.currency) })),
      };
    });

    // The report as it leaves (P7): Code, Account, then Debit and Credit for each day.
    const sheet = computed((): ReportSheet | undefined => {
      const data = report.data;
      const current = view.value;

      if(!data || !current || !current.recorded)
        return undefined;

      const labels = data.columns.map((column, index) => index ? ` ${rangeLabel(column.from, column.to)}` : "");
      const rows: SheetRow[] = current.rows.map(row => ({ kind: "row", cells: [row.code ?? "", row.name, ...row.debit.flatMap((debit, column) => [debit || null, row.credit[column] || null])] }));

      rows.push({ kind: "total", cells: ["", "Totals", ...data.totals.debit.flatMap((debit, column) => [debit, data.totals.credit[column] ?? 0])] });

      return {
        title: "Trial balance",
        subtitle: `${sessionStore.organization?.name ?? ""} · as at ${current.dayText} · in ${current.currencyName}`,
        filename: fileName("trial balance", current.day),
        currency: data.currency,
        columns: [current.summary ? "" : "Code", current.summary ? "Sub-type" : "Account", ...labels.flatMap(label => [`Debit${label ? "," + label : ""}`, `Credit${label ? "," + label : ""}`])],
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
<div class="page-head"><h1>Trial balance</h1></div>

<ReportTools name="reports.trial-balance" compare summary zeros :as-at="view?.day" :sheet="sheet" />

<div class="alert" role="alert" m-if="report.error">
  We couldn't load this report.
  <button type="button" class="link-button" @click="report.reload()">Try again</button>.
</div>

<div class="card report" aria-busy="true" aria-label="Loading the report" m-else-if="!view">
  <span class="skeleton" style="width: 35%; height: 18px"></span>
  <span class="skeleton table-skeleton"></span>
</div>

<section class="card report" aria-labelledby="report-title" m-else :class="{ stale: report.loading }" :aria-busy="report.loading ? 'true' : 'false'">
  <h2 class="report-title" id="report-title">Trial balance</h2>
  <p class="report-sub">{{ sessionStore.organization?.name }} · as at {{ view.dayText }} · in {{ view.currencyName }}</p>
  <p class="empty" m-if="!view.recorded">Nothing was recorded by {{ view.dayText }}. Try a later day.</p>
  <Template m-else>
    <div class="table-wrap">
      <table class="statement trial">
        <thead>
          <tr>
            <th scope="col">{{ view.summary ? "Sub-type" : "Account" }}</th>
            <th scope="col" class="num">Debit</th>
            <th scope="col" class="num">Credit</th>
            <Template m-for="label in view.compared">
              <th scope="col" class="num">Debit, {{ label }}</th>
              <th scope="col" class="num">Credit, {{ label }}</th>
            </Template>
          </tr>
        </thead>
        <tbody>
          <tr class="account" m-for="row in view.rows" :key="row.key">
            <td>
              <span class="code" m-if="row.code">{{ row.code }}</span>
              {{ row.name }}
              <span class="worked" m-if="row.worked">(worked out)</span>
            </td>
            <Template m-for="cell in row.cells" :key="cell.key">
              <td class="num">
                <RouterLink m-if="cell.key == 0 && row.target && cell.debit" :to="row.target">{{ cell.debit }}</RouterLink>
                <Template m-else>{{ cell.debit }}</Template>
              </td>
              <td class="num">
                <RouterLink m-if="cell.key == 0 && row.target && cell.credit" :to="row.target">{{ cell.credit }}</RouterLink>
                <Template m-else>{{ cell.credit }}</Template>
              </td>
            </Template>
          </tr>
          <tr class="grand">
            <td>Totals</td>
            <Template m-for="cell in view.totals" :key="cell.key">
              <td class="num">{{ cell.debit }}</td>
              <td class="num">{{ cell.credit }}</td>
            </Template>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="balanced" m-if="view.balanced">✓ Debits equal credits.</p>
  </Template>
</section>
`,
});
