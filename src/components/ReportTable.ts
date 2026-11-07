/*
 * A report's table (P5, P6): a column per period (or day) it covers, and,
 * when there are two, the change from the second; rows from
 * src/shared/reports.ts — headings across the table, accounts indented under
 * their sub-type, subtotals, totals and grand totals. Amounts are written without the
 * currency's symbol, a negative one in brackets. An account's amount opens
 * the account's page with its entries for the report's dates (P6, T8:
 * `from` and `to` in its query); a worked-out amount (current year earnings,
 * an unrealised exchange gain) says so and opens nothing.
 *
 * Props: columns (their labels), rows, currency, from and to (the first
 * column's dates, for the drill-down), and heading (the first column's,
 * "Account" unless said).
 */
import { computed, defineComponent } from "@ighx/mana";

import { isText } from "@/shared/chart";
import { isReportRow } from "@/shared/reports";
import { percentChange, reportAmount } from "@/utilities/format";

export default defineComponent({
  name: "ReportTable",
  props: {
    columns: { type: Array, items: isText, required: true },
    rows: { type: Array, items: isReportRow, required: true },
    currency: { type: String, required: true },
    from: { type: String },
    to: { type: String },
    heading: { type: String, default: "Account" },
  },
  setup(props) {
    const compared = computed(() => props.columns.length > 1);
    const span = computed(() => props.columns.length + (compared.value ? 2 : 1));

    const shown = computed(() => props.rows.map(row => ({
      ...row,
      heading: row.kind == "type" || row.kind == "subtype",
      worked: row.kind == "account" && row.accountId === null,
      texts: row.amounts.map((amount, index) => ({ key: index, text: reportAmount(amount, props.currency) })),
      change: percentChange(row.amounts[0] ?? 0, row.amounts[1] ?? 0),
      target: row.accountId === null ? null : { name: "accounts.show", params: { id: row.accountId }, query: { ...props.from ? { from: props.from } : {}, ...props.to ? { to: props.to } : {} } },
    })));

    return {
      compared,
      shown,
      span,
    };
  },
  template: /* HTML */ `
<div class="table-wrap">
  <table class="statement">
    <thead>
      <tr>
        <th scope="col">{{ heading }}</th>
        <th scope="col" class="num" m-for="label in columns">{{ label }}</th>
        <th scope="col" class="num" m-if="compared">Change</th>
      </tr>
    </thead>
    <tbody>
      <tr m-for="row in shown" :key="row.key" :class="row.kind">
        <td :colspan="span" m-if="row.heading">{{ row.label }}</td>
        <Template m-else>
          <td>
            <span class="code" m-if="row.code">{{ row.code }}</span>
            {{ row.label }}
            <span class="worked" m-if="row.worked">(worked out)</span>
          </td>
          <td class="num" m-for="cell in row.texts" :key="cell.key">
            <RouterLink m-if="cell.key == 0 && row.target" :to="row.target">{{ cell.text }}</RouterLink>
            <Template m-else>{{ cell.text }}</Template>
          </td>
          <td class="num" m-if="compared">{{ row.change }}</td>
        </Template>
      </tr>
    </tbody>
  </table>
</div>
`,
});
