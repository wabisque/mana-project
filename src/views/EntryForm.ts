/*
 * The journal form (T1–T4, T10): New journal entry at /transactions/new
 * ("transactions.create") and Edit at /transactions/{id}/edit
 * ("transactions.edit"), inside AppLayout.
 *
 * Date (today by default; a future date is allowed, with a note; none before
 * the books start, nor on or before the lock date, S7, which a note says at
 * once), reference (the next one, from Books' prefix and next number, S8;
 * editable), description, and two
 * or more lines: an account (the account picker, C16), an optional memo, and
 * a debit or a credit — typing in one clears the other (T3). Amounts are read
 * leniently ("1,250.50", "1250.5") and tidied when the field is left; one
 * that can't be read says so at once. Lines are added and removed freely,
 * down to two.
 *
 * A line on an account in another currency (T4) brings in a rate for that
 * currency (the last one used), and its amount counts at that rate. The
 * totals and the difference update as you type, and Save stays off until the
 * entry balances. Saving checks the rest (a description, every line's
 * account, at most one other currency); the API's answers about a field show
 * on it, those about the lines under them, anything else as a toast. Once
 * saved, the accounts store reloads and the entry's page opens. Cancel and the
 * back link go where the form was opened from.
 *
 * An entry already in the locked period can't be changed: the form says so,
 * and Save stays off. An invoice's entry (I5), a payment recorded on one (I7)
 * or a credit note's (I1) can't be changed here at all: the page says so,
 * linking to the document. Leaving with unsaved changes asks
 * first (S4).
 *
 * A line on a Receivables or Payables account names its contact (K4): the
 * line gains a contact picker (customers, or suppliers) and, for a charge (a
 * debit on Receivables, a credit on Payables), the day it's due — the entry's
 * date plus the contact's terms until it's changed.
 */
import { computed, defineComponent, reactive, ref, resource, useRoute, useRouter, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import AccountPicker from "@/components/AccountPicker.mana";
import ContactPicker from "@/components/ContactPicker.mana";
import { useUnsavedChanges } from "@/composables/unsaved";
import { DOCUMENT_TERMS } from "@/shared/invoices";
import { useAccounts } from "@/stores/accounts";
import { useContacts } from "@/stores/contacts";
import { useToasts } from "@/stores/toasts";
import { addDays, amountText, currencySymbol, fullDate, money, parseAmount } from "@/utilities/format";

// `due` is the due date typed, "" until it's changed from the contact's terms.
interface FormLine {
  key: number;
  accountId: number | undefined;
  memo: string;
  debit: string;
  credit: string;
  contactId: number | undefined;
  due: string;
}

type EntryField = "date" | "reference" | "description" | "lines" | "rate" | "balance";

const ENTRY_FIELDS: readonly EntryField[] = ["date", "reference", "description", "lines", "rate", "balance"];

function isEntryField(field: string | null): field is EntryField {
  return field == "date" || field == "reference" || field == "description" || field == "lines" || field == "rate" || field == "balance";
}

export default defineComponent({
  name: "EntryForm",
  components: {
    AccountPicker,
    ContactPicker,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const accountsStore = useAccounts();
    const contactsStore = useContacts();
    const toastStore = useToasts();

    const entryId = computed(() => route.params.id === undefined ? null : Number(route.params.id));
    const editing = computed(() => entryId.value != null);
    const setup = resource(() => api.entrySetup());
    const existing = resource(() => entryId.value == null ? null : api.entry(entryId.value));

    let nextKey = 1;
    const blank = (): FormLine => ({ key: nextKey++, accountId: undefined, memo: "", debit: "", credit: "", contactId: undefined, due: "" });

    const form = reactive({ date: "", reference: "", description: "", rate: "", lines: [blank(), blank()] });
    const errors = reactive<Partial<Record<EntryField, string>>>({});
    const attempted = ref(false);
    const saving = ref(false);
    // The form as it was filled in, and whether it's been saved since: unsaved changes ask before leaving.
    const baseline = ref<string | null>(null);
    const saved = ref(false);

    const snapshot = () => JSON.stringify({ ...form, lines: form.lines.map(({ accountId, memo, debit, credit, contactId, due }) => ({ accountId, memo, debit, credit, contactId, due })) });

    useUnsavedChanges(() => !saved.value && baseline.value != null && snapshot() != baseline.value);

    const base = computed(() => setup.data?.currency ?? accountsStore.chart.data?.currency ?? "GHS");
    const ready = computed(() => setup.data != null && accountsStore.chart.data != null && (!editing.value || existing.data !== undefined));
    const missing = computed(() => editing.value && existing.data === null);
    // The document that made the entry, or the invoice it was a payment on: it changes there.
    const source = computed(() => editing.value ? existing.data?.entry.source ?? null : null);

    // Once everything's in (and again for another entry): the entry's values, or a new entry's defaults.
    watch([ready, entryId], ([isReady]) => {
      const start = setup.data;

      if(!isReady || !start)
        return;

      // A new entry after an edit (the same page, kept) mustn't take the last entry's values.
      const detail = editing.value ? existing.data ?? null : null;

      attempted.value = false;
      saved.value = false;

      for(const field of ENTRY_FIELDS)
        errors[field] = undefined;

      if(!detail) {
        form.date = start.today;
        form.reference = start.reference;
        form.description = "";
        form.rate = "";
        form.lines = [blank(), blank()];
        baseline.value = snapshot();

        return;
      }

      form.date = detail.entry.date;
      form.reference = detail.entry.reference;
      form.description = detail.entry.description;
      form.rate = detail.entry.rate ? String(detail.entry.rate) : "";
      form.lines = detail.entry.lines.map(line => {
        const currency = accountsStore.find(line.accountId)?.currency ?? base.value;

        return { key: nextKey++, accountId: line.accountId, memo: line.memo, debit: line.debit ? amountText(line.debit, currency) : "", credit: line.credit ? amountText(line.credit, currency) : "", contactId: line.contactId ?? undefined, due: line.dueDate ?? "" };
      });
      baseline.value = snapshot();
    }, { immediate: true });

    // Each line read: its account's currency, its amounts (null if empty or unreadable), and what's wrong;
    // on a Receivables or Payables account (`party`, K4), the kind of contact it names, whether it's a
    // charge (and so has a due date), the due date (typed, or from the contact's terms) and its hint.
    const lines = computed(() => form.lines.map(line => {
      const account = accountsStore.find(line.accountId ?? null);
      const currency = account?.currency ?? base.value;
      const debit = line.debit.trim() ? parseAmount(line.debit, currency) : 0;
      const credit = line.credit.trim() ? parseAmount(line.credit, currency) : 0;
      const empty = line.accountId == null && !line.debit.trim() && !line.credit.trim() && !line.memo.trim();
      const party = account?.subType == "Receivables" ? "customer" : account?.subType == "Payables" ? "supplier" : null;
      const charge = party == "customer" ? !!debit : party == "supplier" ? !!credit : false;
      const contact = contactsStore.find(line.contactId ?? null);
      const due = line.due || (contact && form.date ? addDays(form.date, contact.terms) : "");
      const dueHint = !line.due && contact ? `${contact.terms} days on, ${contact.name}${contact.name.endsWith("s") ? "'" : "'s"} terms.` : "";
      let error: string | null = null;

      if(debit === null || credit === null)
        error = "Enter an amount like 1,250.50.";
      else if(attempted.value && !empty && line.accountId == null)
        error = "Choose an account.";
      else if(attempted.value && !empty && !debit && !credit)
        error = "Enter a debit or a credit.";
      else if(attempted.value && party && line.contactId == null)
        error = `Choose the ${party}.`;
      else if(attempted.value && charge && !due)
        error = "Enter when it's due.";
      else if(attempted.value && charge && due < form.date)
        error = "It can't be due before the entry's date.";

      return { line, currency, debit: debit ?? 0, credit: credit ?? 0, empty, error, party, charge, due, dueHint };
    }));

    // The other currency the lines bring in (T4), if any, and whether there's more than one.
    const others = computed(() => [...new Set(lines.value.filter(({ currency }) => currency != base.value).map(({ currency }) => currency))]);
    const other = computed(() => others.value[0] ?? null);
    const rate = computed(() => {
      const value = Number(form.rate.replace(/[\s,]/g, ""));

      return form.rate.trim() && Number.isFinite(value) && value > 0 ? value : null;
    });

    // A newly needed rate starts as the last one used for that currency.
    watch(other, currency => {
      if(currency && !form.rate.trim())
        form.rate = String(setup.data?.rates[currency] ?? "");
    });

    const inBase = (amount: number, currency: string) => currency == base.value ? amount : rate.value ? Math.round(amount * rate.value) : 0;
    const totalDebit = computed(() => lines.value.reduce((sum, { debit, currency }) => sum + inBase(debit, currency), 0));
    const totalCredit = computed(() => lines.value.reduce((sum, { credit, currency }) => sum + inBase(credit, currency), 0));
    const difference = computed(() => totalDebit.value - totalCredit.value);
    const balanced = computed(() => difference.value == 0 && totalDebit.value > 0 && (!other.value || rate.value != null));

    const balanceText = computed(() => {
      if(other.value && rate.value == null)
        return `Enter the rate for ${other.value} to see whether it balances.`;

      if(balanced.value)
        return "✓ Balanced: debits equal credits.";

      if(!totalDebit.value && !totalCredit.value)
        return "Enter the lines' debits and credits.";

      return `Out by ${money(Math.abs(difference.value), base.value)}: ${difference.value > 0 ? "debits are more than credits" : "credits are more than debits"}.`;
    });

    const future = computed(() => setup.data != null && form.date > setup.data.today);
    // The lock date (S7), written out; whether the date chosen is in the locked period, and whether the
    // entry being edited already is.
    const lockDate = computed(() => setup.data?.lockDate ?? null);
    const lock = computed(() => lockDate.value ? fullDate(lockDate.value) : "");
    const dateLocked = computed(() => lockDate.value != null && form.date != "" && form.date <= lockDate.value);
    const locked = computed(() => existing.data?.locked === true);
    const back = computed(() => entryId.value != null ? { name: "transactions.show", params: { id: entryId.value } } : { name: "transactions.index" });
    const backLabel = computed(() => editing.value ? `← ${form.reference || "The entry"}` : "← Transactions");
    const saveLabel = computed(() => saving.value ? "Saving…" : editing.value ? "Save changes" : "Save entry");

    // A line's equivalent in the base currency, shown under its amount (T4).
    const converted = (index: number) => {
      const read = lines.value[index];

      if(!read || read.currency == base.value || !rate.value)
        return null;

      const amount = read.debit || read.credit;

      return amount ? `= ${money(inBase(amount, read.currency), base.value)}` : null;
    };

    // Typing in a line's debit clears its credit, and the other way round (T3). It runs before m-model has
    // written the field, so it's given what's there now.
    function typed(line: FormLine, side: string, value: string) {
      if(!value.trim())
        return;

      if(side == "debit")
        line.credit = "";
      else
        line.debit = "";
    }

    // Leaving an amount: written out tidily, if it can be read.
    function tidy(line: FormLine, side: string) {
      const currency = accountsStore.find(line.accountId ?? null)?.currency ?? base.value;
      const text = side == "debit" ? line.debit : line.credit;
      const amount = text.trim() ? parseAmount(text, currency) : null;

      if(amount === null)
        return;

      if(side == "debit")
        line.debit = amountText(amount, currency);
      else
        line.credit = amountText(amount, currency);
    }

    function addLine() {
      form.lines.push(blank());
    }

    function removeLine(key: number) {
      if(form.lines.length > 2)
        form.lines = form.lines.filter(line => line.key != key);
    }

    async function submit() {
      attempted.value = true;
      errors.description = form.description.trim() ? undefined : "Describe what the entry is for.";
      errors.date = form.date ? undefined : "Enter the entry's date.";
      errors.lines = others.value.length > 1 ? "An entry can have lines in one other currency at most." : lines.value.filter(read => !read.empty).length < 2 ? "An entry needs at least two lines." : undefined;
      errors.rate = other.value && rate.value == null ? `Enter the rate for ${other.value}.` : undefined;
      errors.reference = form.reference.trim() ? undefined : "Enter a reference.";
      errors.balance = undefined;

      const start = setup.data?.booksStart;

      if(!errors.date && start && form.date < start && !existing.data?.entry.opening)
        errors.date = "Entries can't be dated before your books start.";

      if(!errors.date && dateLocked.value)
        errors.date = `The books are locked up to ${lock.value}: choose a later day.`;

      if(locked.value || errors.description || errors.date || errors.lines || errors.rate || errors.reference || lines.value.some(read => read.error) || !balanced.value)
        return;

      const input: api.EntryInput = {
        date: form.date,
        reference: form.reference,
        description: form.description,
        lines: lines.value.filter(read => !read.empty).map(({ line, debit, credit, party, charge, due }) => ({
          accountId: line.accountId ?? 0,
          memo: line.memo,
          debit,
          credit,
          contactId: party ? line.contactId ?? null : null,
          dueDate: charge ? due : null,
        })),
        rate: other.value ? rate.value : null,
      };

      saving.value = true;

      try {
        const entry = entryId.value != null ? await api.updateEntry(entryId.value, input) : await api.createEntry(input);

        saved.value = true;
        accountsStore.chart.reload();
        contactsStore.list.reload();
        void router.push({ name: "transactions.show", params: { id: entry.id } });
      } catch(error) {
        if(error instanceof ApiError && isEntryField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't save the entry", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    return {
      addLine,
      back,
      backLabel,
      balanceText,
      // Out of balance once there's something to balance; before that, nothing's wrong yet.
      unbalanced: computed(() => totalDebit.value != 0 || totalCredit.value != 0),
      baseSymbol: computed(() => currencySymbol(base.value)),
      balanced,
      converted,
      dateLocked,
      editing,
      errors,
      existing,
      form,
      future,
      lines,
      lock,
      locked,
      missing,
      other,
      ready,
      removeLine,
      saveLabel,
      saving,
      setup,
      source,
      submit,
      terms: DOCUMENT_TERMS,
      tidy,
      totalCredit: computed(() => money(totalCredit.value, base.value)),
      totalDebit: computed(() => money(totalDebit.value, base.value)),
      typed,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="back">{{ backLabel }}</RouterLink>
<div class="page-head"><h1>{{ editing ? "Edit " + form.reference : "New journal entry" }}</h1></div>

<div class="alert" role="alert" m-if="setup.error || existing.error">
  We couldn't load what this page needs.
  <button type="button" class="link-button" @click="setup.reload(); existing.reload()">Try again</button>.
</div>

<div class="card empty" m-else-if="missing">
  There's no entry here. <RouterLink :to="{ name: 'transactions.index' }">See your entries</RouterLink>
</div>

<div class="card empty" m-else-if="source?.kind == 'invoice'">
  Invoice {{ source.number }} made this entry, so it changes only through the invoice. <RouterLink :to="{ name: terms.invoice.routes.show, params: { id: source.id } }">Go to {{ source.number }}</RouterLink>
</div>

<div class="card empty" m-else-if="source?.kind == 'bill'">
  Bill {{ source.number }} made this entry, so it changes only through the bill. <RouterLink :to="{ name: terms.bill.routes.show, params: { id: source.id } }">Go to {{ source.number }}</RouterLink>
</div>

<div class="card empty" m-else-if="source?.kind == 'credit'">
  Credit note {{ source.number }} made this entry, so it changes only by voiding the credit note. <RouterLink :to="{ name: terms[source.on].routes.creditNote, params: { id: source.id } }">Go to {{ source.number }}</RouterLink>
</div>

<div class="card empty" m-else-if="source">
  This is a payment recorded on {{ source.on }} {{ source.number }}: to change it, remove it there and record it again. <RouterLink :to="{ name: terms[source.on].routes.show, params: { id: source.id } }">Go to {{ source.number }}</RouterLink>
</div>

<form class="card entry-form" novalidate m-else-if="ready" :class="{ 'is-submitting': saving }" @submit.prevent="submit">
  <p class="notice locked" role="note" m-if="locked">The books are locked up to {{ lock }}, so this entry can't be changed. The owner or an admin can move the lock date in Settings › Books.</p>

  <div class="form-grid">
    <div class="field">
      <label for="entry-date">Date</label>
      <input type="date" id="entry-date" aria-describedby="entry-date-note entry-date-error" :aria-invalid="!!errors.date || dateLocked" m-model="form.date">
      <p class="hint lock-note" id="entry-date-note" m-if="dateLocked && !locked">Locked: entries on or before {{ lock }} can't be recorded or changed. Choose a later day.</p>
      <p class="hint" id="entry-date-note" m-else-if="future">This date is in the future.</p>
      <p class="error" id="entry-date-error" m-if="errors.date">{{ errors.date }}</p>
    </div>
    <div class="field">
      <label for="entry-reference">Reference</label>
      <input type="text" id="entry-reference" autocomplete="off" aria-describedby="entry-reference-error" :aria-invalid="!!errors.reference" m-model="form.reference">
      <p class="error" id="entry-reference-error" m-if="errors.reference">{{ errors.reference }}</p>
    </div>
    <div class="field f-description">
      <label for="entry-description">Description</label>
      <input type="text" id="entry-description" autocomplete="off" aria-describedby="entry-description-error" :aria-invalid="!!errors.description" m-model="form.description">
      <p class="error" id="entry-description-error" m-if="errors.description">{{ errors.description }}</p>
    </div>
  </div>

  <div class="lines" role="group" aria-label="Lines" aria-describedby="entry-lines-error">
    <div class="line head" aria-hidden="true">
      <span>Account</span>
      <span>Memo <span class="optional">(optional)</span></span>
      <span class="num">Debit</span>
      <span class="num">Credit</span>
      <span></span>
    </div>

    <div class="line" m-for="(line, index) in form.lines" :key="line.key">
      <div class="l-account">
        <label class="sr-only on-phone" :for="'line-' + line.key + '-account'">Account</label>
        <AccountPicker :id="'line-' + line.key + '-account'" :invalid="lines[index].error == 'Choose an account.'" :describedby="lines[index].error ? 'line-' + line.key + '-error' : null" m-model="line.accountId" />
      </div>
      <div class="l-memo">
        <label class="sr-only on-phone" :for="'line-' + line.key + '-memo'">Memo</label>
        <input type="text" autocomplete="off" :id="'line-' + line.key + '-memo'" m-model="line.memo">
      </div>
      <div class="l-debit">
        <label class="sr-only on-phone" :for="'line-' + line.key + '-debit'">Debit{{ lines[index].currency != setup.data.currency ? " (" + lines[index].currency + ")" : "" }}</label>
        <input type="text" class="amount" inputmode="decimal" autocomplete="off" :id="'line-' + line.key + '-debit'" :aria-invalid="lines[index].error == 'Enter an amount like 1,250.50.'" m-model="line.debit" @input="typed(line, 'debit', $event.target.value)" @blur="tidy(line, 'debit')">
        <span class="converted" m-if="lines[index].debit && converted(index)">{{ converted(index) }}</span>
      </div>
      <div class="l-credit">
        <label class="sr-only on-phone" :for="'line-' + line.key + '-credit'">Credit{{ lines[index].currency != setup.data.currency ? " (" + lines[index].currency + ")" : "" }}</label>
        <input type="text" class="amount" inputmode="decimal" autocomplete="off" :id="'line-' + line.key + '-credit'" :aria-invalid="lines[index].error == 'Enter an amount like 1,250.50.'" m-model="line.credit" @input="typed(line, 'credit', $event.target.value)" @blur="tidy(line, 'credit')">
        <span class="converted" m-if="lines[index].credit && converted(index)">{{ converted(index) }}</span>
      </div>
      <button type="button" class="remove" :aria-label="'Remove line ' + (index + 1)" :disabled="form.lines.length <= 2" @click="removeLine(line.key)">×</button>
      <div class="party" m-if="lines[index].party">
        <div class="field">
          <label :for="'line-' + line.key + '-contact'">{{ lines[index].party == "customer" ? "Customer" : "Supplier" }}</label>
          <ContactPicker :id="'line-' + line.key + '-contact'" :kind="lines[index].party" :invalid="lines[index].error == 'Choose the ' + lines[index].party + '.'" :describedby="lines[index].error ? 'line-' + line.key + '-error' : null" m-model="line.contactId" />
        </div>
        <div class="field" m-if="lines[index].charge">
          <label :for="'line-' + line.key + '-due'">Due</label>
          <input type="date" :id="'line-' + line.key + '-due'" :aria-describedby="lines[index].dueHint ? 'line-' + line.key + '-due-hint' : null" :value="lines[index].due" @input="line.due = $event.target.value">
          <p class="hint" :id="'line-' + line.key + '-due-hint'" m-if="lines[index].dueHint">{{ lines[index].dueHint }}</p>
        </div>
      </div>
      <p class="error line-error" :id="'line-' + line.key + '-error'" m-if="lines[index].error">{{ lines[index].error }}</p>
    </div>

    <div class="line totals">
      <span class="t-label">Totals</span>
      <span class="t-gap"></span>
      <span class="num l-debit">{{ totalDebit }}</span>
      <span class="num l-credit">{{ totalCredit }}</span>
      <span class="t-gap"></span>
    </div>
  </div>

  <button type="button" class="link-button add-line" @click="addLine()">+ Add line</button>
  <p class="error" id="entry-lines-error" m-if="errors.lines">{{ errors.lines }}</p>

  <div class="rate" m-if="other">
    <label for="entry-rate">Rate</label>
    <span>1 {{ other }} =</span>
    <input type="text" id="entry-rate" inputmode="decimal" autocomplete="off" aria-describedby="entry-rate-error" :aria-invalid="!!errors.rate" m-model="form.rate">
    <span>{{ baseSymbol }}</span>
    <p class="error" id="entry-rate-error" m-if="errors.rate">{{ errors.rate }}</p>
  </div>

  <div class="balance-state" role="status" :class="{ off: !balanced && unbalanced }">
    <span>{{ balanceText }}</span>
    <span class="error" m-if="errors.balance">{{ errors.balance }}</span>
  </div>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="saving || !balanced || locked">{{ saveLabel }}</button>
    <RouterLink class="btn" :to="back">Cancel</RouterLink>
  </div>
</form>

<div class="card" aria-busy="true" aria-label="Loading the form" m-else>
  <span class="skeleton" style="width: 100%; height: 40px"></span>
  <span class="skeleton" style="width: 100%; height: 160px; margin-top: 16px"></span>
</div>
`,
});
