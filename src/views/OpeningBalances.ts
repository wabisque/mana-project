/*
 * Opening balances, at /transactions/opening ("transactions.opening"),
 * inside AppLayout (T9): what each balance-sheet account held on the day the
 * books start in Ledger, for an organization that isn't starting from zero.
 * Reached from the dashboard checklist, from an empty Transactions list, and
 * from the opening entry's Edit.
 *
 * The day the books start, then the asset, liability and equity accounts by
 * type, a balance each (blank is none), read leniently like the journal
 * form's amounts (T3) and tidied when the field is left. Whatever doesn't balance goes to Opening balance
 * equity, shown as you type. An account in another currency takes its
 * balance in that currency, with a rate (T4). Saving keeps them as one
 * opening entry, replacing the one there was, and opens it; coming back here
 * corrects it. The books can't start after the first entry (T10), nor on or
 * before the lock date (S7), which a note says at once; opening balances
 * already in the locked period can't be changed, which the page says, with
 * Save off. Leaving with unsaved changes asks first (S4).
 */
import { computed, defineComponent, reactive, ref, resource, useRouter, watch } from "@ighx/mana";

import { ACCOUNT_TYPES } from "@/accounts";
import * as api from "@/api";
import type { AccountType } from "@/api";
import ApiError from "@/ApiError";
import { amountText, currencySymbol, fullDate, money, parseAmount } from "@/format";
import { useAccounts } from "@/stores/accounts";
import { useToasts } from "@/stores/toasts";
import { useUnsavedChanges } from "@/unsaved";

const SECTIONS: readonly AccountType[] = ["asset", "liability", "equity"];

type OpeningField = "date" | "amounts" | "rate";

function isOpeningField(field: string | null): field is OpeningField {
  return field == "date" || field == "amounts" || field == "rate";
}

export default defineComponent({
  name: "OpeningBalances",
  setup() {
    const router = useRouter();
    const accountsStore = useAccounts();
    const toastStore = useToasts();

    const opening = resource(() => api.openingBalances());
    const form = reactive<{ date: string; amounts: Record<number, string>; rates: Record<string, string> }>({ date: "", amounts: {}, rates: {} });
    const errors = reactive<Partial<Record<OpeningField, string>>>({});
    const saving = ref(false);
    // The form as it was filled in, and whether it's been saved since: unsaved changes ask before leaving.
    const baseline = ref<string | null>(null);
    const saved = ref(false);

    useUnsavedChanges(() => !saved.value && baseline.value != null && JSON.stringify(form) != baseline.value);

    // Once they're in: the day the books start, the balances there are, and the rates.
    watch(() => opening.data != null, ready => {
      const data = opening.data;

      if(!ready || !data)
        return;

      form.date = data.booksStart;
      form.amounts = Object.fromEntries(data.accounts.map(account => [account.id, account.amount ? amountText(account.amount, account.currency) : ""]));
      form.rates = Object.fromEntries(Object.entries(data.rates).map(([currency, rate]) => [currency, String(rate)]));
      baseline.value = JSON.stringify(form);
    }, { immediate: true });

    const base = computed(() => opening.data?.currency ?? "GHS");

    // Each account's balance read (null if it can't be), and the currency of any that's in another.
    const read = computed(() => (opening.data?.accounts ?? []).map(account => {
      const text = form.amounts[account.id] ?? "";
      const amount = text.trim() ? parseAmount(text, account.currency) : 0;

      return { account, amount, invalid: amount === null };
    }));

    const other = computed(() => read.value.find(({ account, amount }) => account.currency != base.value && amount)?.account.currency ?? null);
    const rate = computed(() => {
      const text = other.value ? form.rates[other.value] ?? "" : "";
      const value = Number(text.replace(/[\s,]/g, ""));

      return text.trim() && Number.isFinite(value) && value > 0 ? value : null;
    });

    // The balances by type, each row with its field's id and what's wrong with it.
    const sections = computed(() => SECTIONS.map(type => ({
      type,
      label: ACCOUNT_TYPES[type].label,
      rows: read.value.filter(({ account }) => account.type == type).map(({ account, invalid }) => ({
        ...account,
        field: `opening-${account.id}`,
        symbol: account.currency == base.value ? null : currencySymbol(account.currency),
        invalid,
      })),
    })).filter(section => section.rows.length));

    // Assets less liabilities and equity, in the base currency: what Opening balance equity takes.
    const difference = computed(() => read.value.reduce((sum, { account, amount }) => {
      const value = amount ?? 0;
      const inBase = account.currency == base.value ? value : rate.value ? Math.round(value * rate.value) : 0;

      return sum + (account.type == "asset" ? inBase : -inBase);
    }, 0));

    const equity = computed(() => money(difference.value, base.value));
    const firstEntry = computed(() => opening.data?.earliestEntry ? fullDate(opening.data.earliestEntry) : null);
    // The lock date (S7), written out; whether the day chosen is in the locked period, and whether the
    // opening entry there is already is.
    const lockDate = computed(() => opening.data?.lockDate ?? null);
    const lock = computed(() => lockDate.value ? fullDate(lockDate.value) : "");
    const dateLocked = computed(() => lockDate.value != null && form.date != "" && form.date <= lockDate.value);
    const locked = computed(() => lockDate.value != null && opening.data?.entryId != null && opening.data.booksStart <= lockDate.value);

    // Leaving a balance: written out tidily, if it can be read.
    function tidy(id: number, currency: string) {
      const text = form.amounts[id] ?? "";
      const amount = text.trim() ? parseAmount(text, currency) : null;

      if(amount !== null)
        form.amounts[id] = amountText(amount, currency);
    }

    async function submit() {
      errors.date = form.date ? undefined : "Enter the day your books start.";
      errors.amounts = read.value.some(({ invalid }) => invalid) ? "Enter each balance like 1,250.50." : undefined;
      errors.rate = other.value && rate.value == null ? `Enter the rate for ${other.value}.` : undefined;

      if(!errors.date && dateLocked.value)
        errors.date = `The books are locked up to ${lock.value}: choose a later day.`;

      if(locked.value || errors.date || errors.amounts || errors.rate)
        return;

      saving.value = true;

      try {
        const entry = await api.saveOpeningBalances({
          date: form.date,
          amounts: read.value.map(({ account, amount }) => ({ accountId: account.id, amount: amount ?? 0 })),
          rates: other.value && rate.value ? { [other.value]: rate.value } : {},
        });

        saved.value = true;
        accountsStore.chart.reload();
        void router.push(entry ? { name: "transactions.show", params: { id: entry.id } } : { name: "transactions.index" });
      } catch(error) {
        if(error instanceof ApiError && isOpeningField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't save the opening balances", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    return {
      dateLocked,
      equity,
      errors,
      firstEntry,
      form,
      lock,
      locked,
      opening,
      other,
      saving,
      sections,
      submit,
      tidy,
      baseSymbol: computed(() => currencySymbol(base.value)),
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="{ name: 'transactions.index' }">← Transactions</RouterLink>
<div class="page-head"><h1>Opening balances</h1></div>
<p class="lead-text">What each account held on the day your books start in Ledger. They're kept as one opening entry; whatever doesn't balance goes to Opening balance equity. You can come back and correct them.</p>

<div class="alert" role="alert" m-if="opening.error">
  We couldn't load your opening balances.
  <button type="button" class="link-button" @click="opening.reload()">Try again</button>.
</div>

<form class="card opening-form" novalidate m-else-if="opening.data" :class="{ 'is-submitting': saving }" @submit.prevent="submit">
  <p class="notice locked" role="note" m-if="locked">The books are locked up to {{ lock }}, so the opening balances can't be changed. The owner or an admin can move the lock date in Settings › Books.</p>

  <div class="field books-start">
    <label for="opening-date">Books start on</label>
    <input type="date" id="opening-date" aria-describedby="opening-date-hint opening-date-error" :aria-invalid="!!errors.date || dateLocked" m-model="form.date">
    <p class="hint lock-note" id="opening-date-hint" m-if="dateLocked && !locked">Locked: the books are locked up to {{ lock }}. Choose a later day.</p>
    <p class="hint" id="opening-date-hint" m-else-if="firstEntry">Your first entry is dated {{ firstEntry }}; the books can't start after it.</p>
    <p class="error" id="opening-date-error" m-if="errors.date">{{ errors.date }}</p>
  </div>

  <div class="table-wrap">
    <table class="opening">
      <thead>
        <tr>
          <th scope="col" class="c-code">Code</th>
          <th scope="col">Account</th>
          <th scope="col" class="num">Balance</th>
        </tr>
      </thead>
      <tbody m-for="section in sections" :key="section.type">
        <tr class="group-row"><th scope="rowgroup" colspan="3">{{ section.label }}</th></tr>
        <tr m-for="row in section.rows" :key="row.id">
          <td class="nowrap">{{ row.code }}</td>
          <td><label :for="row.field">{{ row.name }}</label></td>
          <td class="num">
            <span class="symbol" m-if="row.symbol">{{ row.symbol }}</span>
            <input type="text" class="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" :id="row.field" :aria-invalid="row.invalid" m-model="form.amounts[row.id]" @blur="tidy(row.id, row.currency)">
          </td>
        </tr>
      </tbody>
      <tfoot>
        <tr class="totals">
          <td></td>
          <th scope="row">Opening balance equity <span class="optional">(the difference)</span></th>
          <td class="num">{{ equity }}</td>
        </tr>
      </tfoot>
    </table>
  </div>
  <p class="error" m-if="errors.amounts">{{ errors.amounts }}</p>

  <div class="rate" m-if="other">
    <label for="opening-rate">Rate</label>
    <span>1 {{ other }} =</span>
    <input type="text" id="opening-rate" inputmode="decimal" autocomplete="off" aria-describedby="opening-rate-error" :aria-invalid="!!errors.rate" m-model="form.rates[other]">
    <span>{{ baseSymbol }}</span>
    <p class="error" id="opening-rate-error" m-if="errors.rate">{{ errors.rate }}</p>
  </div>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="saving || locked">{{ saving ? "Saving…" : "Save opening balances" }}</button>
    <RouterLink class="btn" :to="{ name: 'transactions.index' }">Cancel</RouterLink>
  </div>
</form>

<div class="card" aria-busy="true" aria-label="Loading the opening balances" m-else>
  <span class="skeleton table-skeleton"></span>
</div>
`,
});
