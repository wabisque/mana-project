/*
 * The dashboard, at / (named "dashboard"), inside AppLayout. It shows the
 * organization's key figures for a period (D4) — this month, quarter or year,
 * following the fiscal year (D2) — each against the period before, in the
 * base currency (D5). The figures load with resource(): placeholders the
 * first time, the last figures (dimmed) while a new period loads, and a
 * message with Try again if they can't be loaded (D10).
 * New journal entry is the one quick action (D3).
 */
import { computed, defineComponent, ref, resource } from "@ighx/mana";

import * as api from "@/api";
import type { Period } from "@/api";
import { change, money } from "@/format";

const PERIODS: readonly { value: Period; label: string; previous: string }[] = [
  { value: "month", label: "This month", previous: "last month" },
  { value: "quarter", label: "This quarter", previous: "last quarter" },
  { value: "year", label: "This year", previous: "last year" },
];

export default defineComponent({
  setup() {
    const period = ref<Period>("month");
    const dashboard = resource(() => api.dashboard(period.value));

    // The four cards, written out for the template.
    const cards = computed(() => {
      const data = dashboard.data;
      const previous = PERIODS.find(option => option.value == period.value)?.previous ?? "the period before";

      if(!data)
        return [];

      return [
        { title: "Cash and bank", figure: data.figures.cash },
        { title: "Income", figure: data.figures.income },
        { title: "Expenses", figure: data.figures.expenses },
        { title: "Net profit", figure: data.figures.profit },
      ].map(({ title, figure }) => ({
        title,
        value: money(figure.amount, data.currency),
        change: change(figure.change, previous),
      }));
    });

    return {
      PERIODS,
      cards,
      dashboard,
      period,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>Dashboard</h1>
  <div class="spacer"></div>
  <div class="seg" role="radiogroup" aria-label="Period">
    <label class="opt" m-for="option in PERIODS">
      <input type="radio" name="period" :value="option.value" m-model="period">
      <span>{{ option.label }}</span>
    </label>
  </div>
  <RouterLink class="btn primary" :to="{ name: 'transactions.create' }">New journal entry</RouterLink>
</div>

<div class="alert" role="alert" m-if="dashboard.error">
  We couldn't load your figures.
  <button type="button" class="link-button" @click="dashboard.reload()">Try again</button>.
</div>

<div m-else-if="dashboard.data" :class="{ stale: dashboard.loading }" :aria-busy="dashboard.loading ? 'true' : 'false'">
  <section class="kpis" aria-label="Key figures">
    <div class="card" m-for="card in cards">
      <h2>{{ card.title }}</h2>
      <div class="kpi-value">{{ card.value }}</div>
      <p class="kpi-change">{{ card.change }}</p>
    </div>
  </section>
</div>

<div aria-busy="true" aria-label="Loading the dashboard" m-else>
  <div class="kpis">
    <div class="card" m-for="width in [60, 50, 55, 45]">
      <span class="skeleton" :style="{ width: width + '%', height: '12px' }"></span>
      <span class="skeleton" :style="{ width: width + 20 + '%', height: '24px', marginTop: '10px' }"></span>
    </div>
  </div>
</div>
`,
});
