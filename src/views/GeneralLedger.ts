/*
 * The general ledger, at /reports/general-ledger ("reports.general-ledger"),
 * inside AppLayout (P1): for a period, each account with a balance or lines
 * in it, in code order — or just the one Account picks — its balance before
 * the period, every line in it (oldest first, each opening its entry, with
 * the balance after it), its totals and its balance at the end, in the
 * account's own currency and on its type's normal side (G8). Income and
 * expenses start from the fiscal year's start. An account's name opens its
 * page with its entries for the period (P6). What it covers is the URL's
 * query; it loads as the other reports do (P15).
 */
import { computed, defineComponent, resource, useRoute } from "@ighx/mana";

import * as api from "@/api/stub";
import { CURRENCIES } from "@/api/stub";
import ReportTools from "@/components/ReportTools.mana";
import { fileName } from "@/exports/sheet";
import type { ReportSheet, SheetRow } from "@/exports/sheet";
import { reportQuery } from "@/shared/reports";
import { useSession } from "@/stores/session";
import { currencySymbol, fullDate, rangeLabel, reportAmount } from "@/utilities/format";

export default defineComponent({
  name: "GeneralLedger",
  components: {
    ReportTools,
  },
  setup() {
    const route = useRoute();
    const sessionStore = useSession();

    const options = computed(() => reportQuery(route.query));
    const report = resource(() => {
      const { period, from, to, account } = options.value;

      return api.generalLedger({ period, from, to, compare: "none", accountId: account });
    });

    const view = computed(() => {
      const data = report.data;
      const range = data?.columns[0];

      if(!data || !range)
        return null;

      const label = rangeLabel(range.from, range.to);

      return {
        currencyName: `${CURRENCIES.find(({ code }) => code == data.currency)?.name ?? data.currency} (${currencySymbol(data.currency)})`,
        period: label,
        from: range.from ?? undefined,
        to: range.to,
        recorded: data.recorded || data.accounts.length > 0,
        opening: range.from ? `Opening balance, ${fullDate(range.from)}` : "Opening balance",
        closing: `Closing balance, ${fullDate(range.to)}`,
        accounts: data.accounts.map(account => {
          const amount = (value: number) => reportAmount(value, account.currency);

          return {
            ...account,
            title: `${account.code ? account.code + " · " : ""}${account.name}${account.currency != data.currency ? ` (in ${account.currency})` : ""}`,
            target: { name: "accounts.show", params: { id: account.accountId }, query: { ...range.from ? { from: range.from } : {}, to: range.to } },
            openingText: amount(account.opening),
            closingText: amount(account.closing),
            debitText: amount(account.debit),
            creditText: amount(account.credit),
            rows: account.lines.map((line, index) => ({
              ...line,
              key: index,
              when: fullDate(line.date),
              debitText: line.debit ? amount(line.debit) : "",
              creditText: line.credit ? amount(line.credit) : "",
              balanceText: amount(line.balance),
            })),
          };
        }),
      };
    });

    // The report as it leaves (P7): a heading per account, its opening balance, its lines and its closing
    // balance, each account's amounts in its own currency.
    const sheet = computed((): ReportSheet | undefined => {
      const data = report.data;
      const current = view.value;

      if(!data || !current || !current.recorded)
        return undefined;

      const rows: SheetRow[] = data.accounts.flatMap((account): SheetRow[] => [
        { kind: "heading", cells: [account.code ?? "", `${account.name}${account.currency != data.currency ? ` (in ${account.currency})` : ""}`] },
        { kind: "row", cells: ["", "", "", "", current.opening, "", null, null, account.opening] },
        ...account.lines.map((line): SheetRow => ({ kind: "row", cells: ["", "", line.date, line.reference, line.description, line.memo, line.debit || null, line.credit || null, line.balance] })),
        { kind: "total", cells: ["", "", "", "", current.closing, "", account.debit, account.credit, account.closing] },
      ]);

      return {
        title: "General ledger",
        subtitle: `${sessionStore.organization?.name ?? ""} · ${current.period} · each account in its own currency`,
        filename: fileName("general ledger", current.from ?? "", "to", current.to),
        currency: data.currency,
        columns: ["Code", "Account", "Date", "Reference", "Description", "Memo", "Debit", "Credit", "Balance"],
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
<div class="page-head"><h1>General ledger</h1></div>

<ReportTools name="reports.general-ledger" range account :from="view?.from" :to="view?.to" :sheet="sheet" />

<div class="alert" role="alert" m-if="report.error">
  We couldn't load this report.
  <button type="button" class="link-button" @click="report.reload()">Try again</button>.
</div>

<div class="card report" aria-busy="true" aria-label="Loading the report" m-else-if="!view">
  <span class="skeleton" style="width: 35%; height: 18px"></span>
  <span class="skeleton table-skeleton"></span>
</div>

<section class="card report" aria-labelledby="report-title" m-else :class="{ stale: report.loading }" :aria-busy="report.loading ? 'true' : 'false'">
  <h2 class="report-title" id="report-title">General ledger</h2>
  <p class="report-sub">{{ sessionStore.organization?.name }} · {{ view.period }} · each account in its own currency</p>
  <p class="empty" m-if="!view.recorded">Nothing was recorded in {{ view.period }}. Try another period.</p>
  <Template m-else>
  <div class="ledger-account" m-for="account in view.accounts" :key="account.accountId">
    <h3><RouterLink :to="account.target">{{ account.title }}</RouterLink></h3>
    <div class="table-wrap">
      <table class="ledger">
        <thead>
          <tr>
            <th scope="col" class="c-date">Date</th>
            <th scope="col">Description</th>
            <th scope="col" class="num">Debit</th>
            <th scope="col" class="num">Credit</th>
            <th scope="col" class="num">Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr class="ends">
            <td></td>
            <td>{{ view.opening }}</td>
            <td class="num"></td>
            <td class="num"></td>
            <td class="num">{{ account.openingText }}</td>
          </tr>
          <tr m-for="line in account.rows" :key="line.key">
            <td class="nowrap">{{ line.when }}</td>
            <td><RouterLink :to="{ name: 'transactions.show', params: { id: line.entryId } }">{{ line.description }}</RouterLink> <span class="muted nowrap">{{ line.reference }}</span><span class="memo" m-if="line.memo"> · {{ line.memo }}</span></td>
            <td class="num">{{ line.debitText }}</td>
            <td class="num">{{ line.creditText }}</td>
            <td class="num">{{ line.balanceText }}</td>
          </tr>
          <tr class="ends total">
            <td></td>
            <td>{{ view.closing }}</td>
            <td class="num">{{ account.debitText }}</td>
            <td class="num">{{ account.creditText }}</td>
            <td class="num">{{ account.closingText }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  </Template>
</section>
`,
});
