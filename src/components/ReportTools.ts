/*
 * What a report covers, above it (P3–P5): for a period, a preset (following
 * the fiscal year) or Custom… with From and To; for a day, As at; Compare
 * with; and Summary and Show zero balances. They're the URL's query
 * (src/shared/reports.ts): each change replaces the URL (a step per change
 * would be noise), and the report, which reads the query, follows. Choosing Custom…
 * starts from the dates the report showed. The general ledger adds Account,
 * the account picker (C16), clearable for all of them.
 *
 * At the end, the Export menu (P7), given the report's sheet.
 *
 * Props: name (the report's route), range (a period, not a day), compare,
 * summary, zeros and account (whether it offers them), from, to and asAt
 * (the dates the report shows now), and sheet (the report as it leaves,
 * once it's loaded).
 */
import { computed, defineComponent, ref, useRoute, useRouter, watch } from "@ighx/mana";

import AccountPicker from "@/components/AccountPicker";
import ExportMenu from "@/components/ExportMenu";
import { isReportSheet } from "@/exports/sheet";
import { REPORT_COMPARES, REPORT_PERIODS, reportQuery, reportQueryOf } from "@/shared/reports";
import type { ReportQuery } from "@/shared/reports";

export default defineComponent({
  name: "ReportTools",
  components: {
    AccountPicker,
    ExportMenu,
  },
  props: {
    name: { type: String, required: true },
    range: { type: Boolean },
    compare: { type: Boolean },
    summary: { type: Boolean },
    zeros: { type: Boolean },
    account: { type: Boolean },
    from: { type: String },
    to: { type: String },
    asAt: { type: String },
    sheet: { type: Object, validator: isReportSheet },
  },
  setup(props) {
    const route = useRoute();
    const router = useRouter();

    const current = computed(() => reportQuery(route.query));
    // The account picked, following the URL, and the URL following it.
    const accountId = ref<number | undefined>(current.value.account ?? undefined);

    watch(() => current.value.account, account => accountId.value = account ?? undefined);
    watch(accountId, account => {
      if((account ?? null) != current.value.account)
        set({ account: account ?? null });
    });

    function set(changes: Partial<ReportQuery>) {
      const next = { ...current.value, ...changes };

      if(changes.period == "custom")
        Object.assign(next, { from: next.from ?? props.from ?? null, to: next.to ?? props.to ?? null });

      void router.replace({ name: props.name, query: reportQueryOf(next) });
    }

    function choosePeriod(value: string) {
      const period = REPORT_PERIODS.find(option => option.value == value)?.value;

      if(period)
        set({ period });
    }

    function chooseCompare(value: string) {
      const compare = REPORT_COMPARES.find(option => option.value == value)?.value;

      if(compare)
        set({ compare });
    }

    // A date field: a day, or nothing when it's cleared.
    function day(value: string) {
      return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
    }

    return {
      REPORT_COMPARES,
      REPORT_PERIODS,
      accountId,
      chooseCompare,
      choosePeriod,
      current,
      day,
      set,
    };
  },
  template: /* HTML */ `
<form class="report-tools" role="search" aria-label="What the report covers" @submit.prevent>
  <div class="field" m-if="range">
    <label for="report-period">Period</label>
    <select id="report-period" :value="current.period" @change="choosePeriod($event.target.value)">
      <option m-for="option in REPORT_PERIODS" :value="option.value">{{ option.label }}</option>
    </select>
  </div>
  <Template m-if="range && current.period == 'custom'">
    <div class="field">
      <label for="report-from">From</label>
      <input type="date" id="report-from" :value="current.from ?? from ?? ''" @change="set({ from: day($event.target.value) })">
    </div>
    <div class="field">
      <label for="report-to">To</label>
      <input type="date" id="report-to" :value="current.to ?? to ?? ''" @change="set({ to: day($event.target.value) })">
    </div>
  </Template>
  <div class="field" m-if="!range">
    <label for="report-as-at">As at</label>
    <input type="date" id="report-as-at" :value="current.asAt ?? asAt ?? ''" @change="set({ asAt: day($event.target.value) })">
  </div>
  <div class="field f-account" m-if="account">
    <label for="report-account">Account</label>
    <AccountPicker id="report-account" placeholder="All accounts" clearable m-model="accountId" />
  </div>
  <div class="field" m-if="compare">
    <label for="report-compare">Compare with</label>
    <select id="report-compare" :value="current.compare" @change="chooseCompare($event.target.value)">
      <option m-for="option in REPORT_COMPARES" :value="option.value">{{ option.label }}</option>
    </select>
  </div>
  <div class="switches" m-if="summary || zeros">
    <label class="check" m-if="summary"><input type="checkbox" :checked="current.summary" @change="set({ summary: $event.target.checked })"> Summary</label>
    <label class="check" m-if="zeros"><input type="checkbox" :checked="current.zeros" @change="set({ zeros: $event.target.checked })"> Show zero balances</label>
  </div>
  <ExportMenu :sheet="sheet" />
</form>
`,
});
