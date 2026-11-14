/*
 * The dashboard, at / (named "dashboard"), inside AppLayout. It shows the
 * organization's key figures for a period (D4) — this month, quarter or year,
 * following the fiscal year (D2) — each against the period before, in the
 * base currency (D5); income and expenses over the last six months, as bars
 * drawn in SVG by BarChart (D6, R13, C12); what's owed to and by the
 * organization (D7); and the five latest journal entries, each opening its
 * entry (D8). A new organization, with nothing recorded yet but perhaps its
 * opening balances, sees a checklist instead (D9): confirm the email, review
 * the chart of accounts (started from a template), enter the opening
 * balances (T9), record the first transaction. It lists only the steps the
 * user's role can take (S11): a viewer only confirms their email, and is
 * told the figures come once someone records them.
 * AppLayout's <RouterView> keeps the page alive across navigation (C14),
 * picking it by its route name: coming back shows it as it was, and
 * refreshes the figures in the background (dimmed until they arrive), since
 * entries may have been recorded meanwhile.
 * Everything loads with resource(): placeholders the
 * first time, the last figures (dimmed) while a new period loads, and a
 * message with Try again if they can't be loaded (D10).
 * New journal entry is the one quick action (D3), for every role but viewer.
 */
import { computed, defineComponent, onActivated, ref, resource } from "@ighx/mana";

import * as api from "@/api/stub";
import type { Period } from "@/api/stub";
import BarChart from "@/components/BarChart.mana";
import { useSession } from "@/stores/session";
import { change, money, monthName, shortDate } from "@/utilities/format";

const PERIODS: readonly { value: Period; label: string; previous: string }[] = [
  { value: "month", label: "This month", previous: "last month" },
  { value: "quarter", label: "This quarter", previous: "last quarter" },
  { value: "year", label: "This year", previous: "last year" },
];

export default defineComponent({
  name: "Dashboard",
  components: {
    BarChart,
  },
  setup() {
    const period = ref<Period>("month");
    const dashboard = resource(() => api.dashboard(period.value));
    const sessionStore = useSession();

    // Shown again after a visit elsewhere (not the first time): refresh the figures.
    let returning = false;

    onActivated(() => {
      if(returning)
        dashboard.reload();

      returning = true;
    });

    // Nothing recorded yet: the checklist takes the figures' place (D9).
    const isNew = computed(() => dashboard.data?.entryCount === 0);

    // The steps the user's role can take (S11): every one but confirming the email records something.
    const steps = computed(() => [
      { label: "Confirm your email", note: "", done: sessionStore.user?.verified === true, action: "", to: null, records: false },
      { label: "Review your chart of accounts", note: "started from a small-business template", done: dashboard.data?.chartReviewed === true, action: "Review", to: { name: "accounts.index" }, records: true },
      { label: "Enter your opening balances", note: "if you're not starting from zero", done: dashboard.data?.openingEntered === true, action: "Enter", to: { name: "transactions.opening" }, records: true },
      { label: "Record your first transaction", note: "", done: (dashboard.data?.entryCount ?? 0) > 0, action: "Record", to: { name: "transactions.create" }, records: true },
    ].filter(step => sessionStore.canRecord || !step.records).map((step, index) => ({ ...step, number: index + 1 })));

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

    // Income and expenses by month, for the bar chart (BarChart).
    const chart = computed(() => {
      const data = dashboard.data;

      if(!data)
        return null;

      const { currency, months } = data;

      return {
        currency,
        categories: months.map(totals => monthName(totals.month)),
        series: [
          { name: "Income", tone: "income", values: months.map(totals => totals.income) },
          { name: "Expenses", tone: "expense", values: months.map(totals => totals.expenses) },
        ],
      };
    });

    const owed = computed(() => {
      const data = dashboard.data;

      return data && {
        receivable: money(data.owed.receivable, data.currency),
        payable: money(data.owed.payable, data.currency),
      };
    });

    const recent = computed(() => {
      const data = dashboard.data;

      if(!data)
        return [];

      return data.recent.map(entry => ({
        ...entry,
        day: shortDate(entry.date),
        money: money(entry.amount, data.currency),
      }));
    });

    return {
      PERIODS,
      cards,
      chart,
      isNew,
      owed,
      recent,
      sessionStore,
      steps,
      dashboard,
      period,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>Dashboard</h1>
  <div class="spacer"></div>
  <div class="seg" role="radiogroup" aria-label="Period" m-if="!isNew">
    <label class="opt" m-for="option in PERIODS">
      <input type="radio" name="period" :value="option.value" m-model="period">
      <span>{{ option.label }}</span>
    </label>
  </div>
  <RouterLink class="btn primary" :to="{ name: 'transactions.create' }" m-if="sessionStore.canRecord">New journal entry</RouterLink>
</div>

<div class="alert" role="alert" m-if="dashboard.error">
  We couldn't load your figures.
  <button type="button" class="link-button" @click="dashboard.reload()">Try again</button>.
</div>

<section class="card setup" aria-labelledby="setup-title" m-else-if="isNew">
  <div class="card-head">
    <h2 id="setup-title">Get Ledger ready for {{ sessionStore.organization?.name ?? "your organization" }}</h2>
  </div>
  <p class="muted" m-if="sessionStore.canRecord">Your figures will show here once there's something to count.</p>
  <p class="muted" m-else>You're a viewer here: the figures will show once the owner, an admin or an accountant records something.</p>
  <ol>
    <li m-for="step in steps" :class="{ done: step.done }">
      <span class="tick" aria-hidden="true">{{ step.done ? "✓" : step.number }}</span>
      <span class="step">
        {{ step.label }}
        <span class="muted" m-if="step.note">({{ step.note }})</span>
        <span class="sr-only">{{ step.done ? "(done)" : "(to do)" }}</span>
      </span>
      <RouterLink class="btn small" :to="step.to" m-if="step.to && !step.done">{{ step.action }}</RouterLink>
    </li>
  </ol>
</section>

<div m-else-if="dashboard.data" :class="{ stale: dashboard.loading }" :aria-busy="dashboard.loading ? 'true' : 'false'">
  <section class="kpis" aria-label="Key figures">
    <div class="card" m-for="card in cards">
      <h2>{{ card.title }}</h2>
      <div class="kpi-value">{{ card.value }}</div>
      <p class="kpi-change">{{ card.change }}</p>
    </div>
  </section>

  <div class="grid-2">
    <section class="card chart" aria-labelledby="chart-title" m-if="chart">
      <div class="card-head">
        <h2 id="chart-title">Income and expenses</h2>
        <span class="muted">Last 6 months</span>
      </div>
      <BarChart :categories="chart.categories" :series="chart.series" :currency="chart.currency" label="Income and expenses by month, last 6 months" />
    </section>

    <section class="card owed" aria-labelledby="owed-title" m-if="owed">
      <div class="card-head">
        <h2 id="owed-title">Owed</h2>
      </div>
      <dl>
        <div>
          <dt>Accounts receivable</dt>
          <dd>{{ owed.receivable }}</dd>
        </div>
        <div>
          <dt>Accounts payable</dt>
          <dd>{{ owed.payable }}</dd>
        </div>
      </dl>
    </section>
  </div>

  <section class="card recent" aria-labelledby="recent-title">
    <div class="card-head">
      <h2 id="recent-title">Recent transactions</h2>
      <RouterLink :to="{ name: 'transactions.index' }">View all</RouterLink>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Reference</th>
            <th scope="col">Description</th>
            <th scope="col">Account</th>
            <th scope="col" class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr m-for="entry in recent">
            <td class="nowrap"><time :datetime="entry.date">{{ entry.day }}</time></td>
            <td class="nowrap">{{ entry.reference }}</td>
            <td><RouterLink :to="{ name: 'transactions.show', params: { id: entry.id } }">{{ entry.description }}</RouterLink></td>
            <td>{{ entry.account }}</td>
            <td class="num">{{ entry.money }}</td>
          </tr>
        </tbody>
      </table>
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
  <div class="grid-2">
    <div class="card"><span class="skeleton chart-skeleton"></span></div>
    <div class="card"><span class="skeleton chart-skeleton"></span></div>
  </div>
  <div class="card"><span class="skeleton table-skeleton"></span></div>
</div>
`,
});
