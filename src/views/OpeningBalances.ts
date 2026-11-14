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
 *
 * A Receivables or Payables account's balance is split by contact (K6): a
 * row each of customer (or supplier), amount and due date (the books' start
 * plus the contact's terms until it's changed), with + Add; the account's
 * balance is their sum. The opening entry gets a line per contact, so ageing
 * (P13) covers everyone from the start.
 */
import { computed, defineComponent, reactive, ref, resource, useRouter, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import type { AccountType } from "@/api/stub";
import ContactPicker from "@/components/ContactPicker.mana";
import { useUnsavedChanges } from "@/composables/unsaved";
import { ACCOUNT_TYPES } from "@/shared/accounts";
import { useAccounts } from "@/stores/accounts";
import { useContacts } from "@/stores/contacts";
import { useToasts } from "@/stores/toasts";
import { addDays, amountText, currencySymbol, fullDate, money, parseAmount } from "@/utilities/format";

const SECTIONS: readonly AccountType[] = ["asset", "liability", "equity"];

type OpeningField = "date" | "amounts" | "rate";

// One contact's part of a Receivables or Payables account's balance (K6), as typed; `due` is "" until
// it's changed from the contact's terms.
interface PartyRow {
  key: number;
  contactId: number | undefined;
  amount: string;
  due: string;
}

function isOpeningField(field: string | null): field is OpeningField {
  return field == "date" || field == "amounts" || field == "rate";
}

export default defineComponent({
  name: "OpeningBalances",
  components: {
    ContactPicker,
  },
  setup() {
    const router = useRouter();
    const accountsStore = useAccounts();
    const contactsStore = useContacts();
    const toastStore = useToasts();

    const opening = resource(() => api.openingBalances());
    const form = reactive<{ date: string; amounts: Record<number, string>; parties: Record<number, PartyRow[]>; rates: Record<string, string> }>({ date: "", amounts: {}, parties: {}, rates: {} });
    let nextKey = 1;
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
      form.parties = Object.fromEntries(data.accounts.filter(account => account.party).map(account => [account.id, account.parties.map(party => ({ key: nextKey++, contactId: party.contactId, amount: amountText(party.amount, account.currency), due: party.dueDate }))]));
      form.rates = Object.fromEntries(Object.entries(data.rates).map(([currency, rate]) => [currency, String(rate)]));
      baseline.value = JSON.stringify(form);
    }, { immediate: true });

    const base = computed(() => opening.data?.currency ?? "GHS");

    // Each account's balance read (null if it can't be), and the currency of any that's in another. A
    // Receivables or Payables account's is the sum of its contacts' parts (K6), each read with its contact,
    // amount and due date (typed, or from the contact's terms); empty rows are left out.
    const read = computed(() => (opening.data?.accounts ?? []).map(account => {
      const parts = (form.parties[account.id] ?? []).map(row => {
        const contact = contactsStore.find(row.contactId ?? null);
        const amount = row.amount.trim() ? parseAmount(row.amount, account.currency) : 0;

        return { row, amount, due: row.due || (contact && form.date ? addDays(form.date, contact.terms) : form.date), empty: row.contactId == null && !row.amount.trim() };
      }).filter(part => !part.empty);
      const text = form.amounts[account.id] ?? "";
      const amount = account.party
        ? parts.some(part => part.amount === null) ? null : parts.reduce((sum, part) => sum + (part.amount ?? 0), 0)
        : text.trim() ? parseAmount(text, account.currency) : 0;

      return { account, amount, parts, invalid: amount === null };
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
      rows: read.value.filter(({ account }) => account.type == type).map(({ account, amount, parts, invalid }) => ({
        ...account,
        field: `opening-${account.id}`,
        symbol: account.currency == base.value ? null : currencySymbol(account.currency),
        invalid,
        kind: account.type == "asset" ? "customer" : "supplier",
        total: amount === null ? "—" : amountText(amount, account.currency),
        dues: Object.fromEntries(parts.map(part => [part.row.key, part.due])),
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

    // Leaving a contact's amount: written out tidily, if it can be read.
    function tidyParty(row: PartyRow, currency: string) {
      const amount = row.amount.trim() ? parseAmount(row.amount, currency) : null;

      if(amount !== null)
        row.amount = amountText(amount, currency);
    }

    function addParty(accountId: number) {
      form.parties[accountId] = [...form.parties[accountId] ?? [], { key: nextKey++, contactId: undefined, amount: "", due: "" }];
    }

    function removeParty(accountId: number, key: number) {
      form.parties[accountId] = (form.parties[accountId] ?? []).filter(row => row.key != key);
    }

    async function submit() {
      const unnamed = read.value.find(({ parts }) => parts.some(part => part.row.contactId == null));

      errors.date = form.date ? undefined : "Enter the day your books start.";
      errors.amounts = read.value.some(({ invalid }) => invalid) ? "Enter each balance like 1,250.50."
        : unnamed ? `Choose ${unnamed.account.type == "asset" ? "a customer" : "a supplier"} for each of ${unnamed.account.name}'s amounts.`
        : undefined;
      errors.rate = other.value && rate.value == null ? `Enter the rate for ${other.value}.` : undefined;

      if(!errors.date && dateLocked.value)
        errors.date = `The books are locked up to ${lock.value}: choose a later day.`;

      if(locked.value || errors.date || errors.amounts || errors.rate)
        return;

      saving.value = true;

      try {
        const entry = await api.saveOpeningBalances({
          date: form.date,
          amounts: read.value.map(({ account, amount, parts }) => ({
            accountId: account.id,
            amount: amount ?? 0,
            parties: parts.map(part => ({ contactId: part.row.contactId ?? 0, amount: part.amount ?? 0, dueDate: part.due })),
          })),
          rates: other.value && rate.value ? { [other.value]: rate.value } : {},
        });

        saved.value = true;
        accountsStore.chart.reload();
        contactsStore.list.reload();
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
      addParty,
      dateLocked,
      equity,
      errors,
      firstEntry,
      form,
      lock,
      locked,
      opening,
      other,
      removeParty,
      saving,
      sections,
      submit,
      tidy,
      tidyParty,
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
        <Template m-for="row in section.rows">
          <tr>
            <td class="nowrap">{{ row.code }}</td>
            <td m-if="row.party">{{ row.name }} <span class="optional">(by {{ row.kind }})</span></td>
            <td m-else><label :for="row.field">{{ row.name }}</label></td>
            <td class="num" m-if="row.party"><span class="party-total" :id="row.field">{{ row.total }}</span></td>
            <td class="num" m-else>
              <span class="symbol" m-if="row.symbol">{{ row.symbol }}</span>
              <input type="text" class="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" :id="row.field" :aria-invalid="row.invalid" m-model="form.amounts[row.id]" @blur="tidy(row.id, row.currency)">
            </td>
          </tr>
          <tr class="party-row" m-if="row.party">
            <td></td>
            <td colspan="2">
              <div class="opening-party" role="group" :aria-label="row.name + ', ' + row.kind + ' ' + (index + 1)" m-for="(part, index) in form.parties[row.id]" :key="part.key">
                <div class="o-contact">
                  <label class="sr-only" :for="row.field + '-' + part.key + '-contact'">{{ row.kind == "customer" ? "Customer" : "Supplier" }}</label>
                  <ContactPicker :id="row.field + '-' + part.key + '-contact'" :kind="row.kind" :placeholder="row.kind == 'customer' ? 'Customer' : 'Supplier'" m-model="part.contactId" />
                </div>
                <div class="o-amount">
                  <label class="sr-only" :for="row.field + '-' + part.key + '-amount'">Amount</label>
                  <input type="text" class="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" :id="row.field + '-' + part.key + '-amount'" m-model="part.amount" @blur="tidyParty(part, row.currency)">
                </div>
                <div class="o-due">
                  <label class="sr-only" :for="row.field + '-' + part.key + '-due'">Due</label>
                  <input type="date" :id="row.field + '-' + part.key + '-due'" :value="row.dues[part.key] ?? form.date" @input="part.due = $event.target.value">
                </div>
                <button type="button" class="remove" :aria-label="'Remove ' + row.kind + ' ' + (index + 1)" @click="removeParty(row.id, part.key)">×</button>
              </div>
              <button type="button" class="link-button add-party" @click="addParty(row.id)">+ Add a {{ row.kind }}</button>
            </td>
          </tr>
        </Template>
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
