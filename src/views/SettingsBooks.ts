/*
 * Settings › Books (S7, S8): /settings/books ("settings.books"), for the
 * organization's owner and admins (its route middleware, S11).
 *
 * Numbers (S8, I8): for journal entries, invoices and credit notes, the
 * prefix and the number the next one gets, with how it will read; numbers
 * already used stay. Each kind has a prefix of its own, since an invoice's
 * entry takes the invoice's number as its reference (I5).
 * The lock date (S7): entries dated on or before it can't be recorded,
 * edited or deleted; clearing it, or moving it earlier, reopens a period.
 * When the books start: the opening balances' date (T9), shown, with the way
 * to them.
 * One form, loaded with resource() for the organization you're in; Save
 * changes is on once something changed, and "Saved." shows. The API's answer
 * about a field shows on it, anything else as a toast (A4). Leaving with
 * unsaved changes asks first (S4).
 */
import { computed, defineComponent, reactive, ref, resource, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import type { BooksInput } from "@/api/stub";
import { useUnsavedChanges } from "@/composables/unsaved";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";
import { fullDate } from "@/utilities/format";

// The form keeps the lock date as the date input does: "" for none.
interface BooksForm {
  referencePrefix: string;
  nextReference: number;
  invoicePrefix: string;
  nextInvoice: number;
  creditNotePrefix: string;
  nextCreditNote: number;
  lockDate: string;
}

type BooksField = keyof BooksForm;

const BOOKS_FIELDS: readonly BooksField[] = ["referencePrefix", "nextReference", "invoicePrefix", "nextInvoice", "creditNotePrefix", "nextCreditNote", "lockDate"];

function isBooksField(field: string | null): field is BooksField {
  return BOOKS_FIELDS.some(one => one == field);
}

// The form's values, in one order, to tell whether they've changed from what's saved.
function valuesOf(form: BooksForm) {
  return BOOKS_FIELDS.map(field => String(form[field])).join("\n");
}

// How the next number will read: the prefix, and the number to four digits ("INV-0013").
function numbered(prefix: string, next: number) {
  return `${prefix.trim()}${String(Math.max(0, Math.floor(Number(next) || 0))).padStart(4, "0")}`;
}

function isWholeFromOne(value: number) {
  return Number.isInteger(Number(value)) && Number(value) >= 1;
}

export default defineComponent({
  name: "SettingsBooks",
  setup() {
    const sessionStore = useSession();
    const toastStore = useToasts();

    const settings = resource(() => sessionStore.organization?.id == null ? null : api.bookSettings());
    const form = reactive<BooksForm>({ referencePrefix: "", nextReference: 1, invoicePrefix: "", nextInvoice: 1, creditNotePrefix: "", nextCreditNote: 1, lockDate: "" });
    const errors = reactive<Partial<Record<BooksField, string>>>({});
    const saving = ref(false);
    const saved = ref(false);
    const baseline = ref<BooksForm | null>(null);

    watch(() => settings.data, data => {
      if(!data)
        return;

      baseline.value = formOf(data);
      Object.assign(form, baseline.value);
    }, { immediate: true });

    const changed = computed(() => baseline.value != null && valuesOf(form) != valuesOf(baseline.value));

    // How the next of each will read.
    const previews = computed(() => ({
      reference: numbered(form.referencePrefix, form.nextReference),
      invoice: numbered(form.invoicePrefix, form.nextInvoice),
      creditNote: numbered(form.creditNotePrefix, form.nextCreditNote),
    }));

    useUnsavedChanges(() => changed.value);

    watch(() => valuesOf(form), () => saved.value = false);

    // The form's values from the API's answer.
    function formOf(data: BooksInput): BooksForm {
      const { referencePrefix, nextReference, invoicePrefix, nextInvoice, creditNotePrefix, nextCreditNote, lockDate } = data;

      return { referencePrefix, nextReference, invoicePrefix, nextInvoice, creditNotePrefix, nextCreditNote, lockDate: lockDate ?? "" };
    }

    async function submit() {
      for(const field of BOOKS_FIELDS)
        errors[field] = undefined;

      errors.referencePrefix = form.referencePrefix.trim() ? undefined : "Enter a prefix.";
      errors.nextReference = isWholeFromOne(form.nextReference) ? undefined : "Enter a whole number from 1.";
      errors.invoicePrefix = form.invoicePrefix.trim() ? undefined : "Enter a prefix.";
      errors.nextInvoice = isWholeFromOne(form.nextInvoice) ? undefined : "Enter a whole number from 1.";
      errors.creditNotePrefix = form.creditNotePrefix.trim() ? undefined : "Enter a prefix.";
      errors.nextCreditNote = isWholeFromOne(form.nextCreditNote) ? undefined : "Enter a whole number from 1.";

      if(BOOKS_FIELDS.some(field => errors[field]) || saving.value)
        return;

      const input: BooksInput = {
        referencePrefix: form.referencePrefix.trim(),
        nextReference: Number(form.nextReference),
        invoicePrefix: form.invoicePrefix.trim(),
        nextInvoice: Number(form.nextInvoice),
        creditNotePrefix: form.creditNotePrefix.trim(),
        nextCreditNote: Number(form.nextCreditNote),
        lockDate: form.lockDate || null,
      };

      saving.value = true;

      try {
        baseline.value = formOf(await api.updateBooks(input));
        Object.assign(form, baseline.value);
        saved.value = true;
      } catch(error) {
        if(error instanceof ApiError && isBooksField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't save the books' settings", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    return {
      changed,
      errors,
      form,
      fullDate,
      previews,
      saved,
      saving,
      settings,
      submit,
    };
  },
  template: /* HTML */ `
<div class="page-head"><h1>Books</h1></div>

<div class="alert" role="alert" m-if="settings.error">
  We couldn't load the books' settings.
  <button type="button" class="link-button" @click="settings.reload()">Try again</button>.
</div>

<div class="card form-narrow" aria-busy="true" aria-label="Loading the books' settings" m-else-if="!settings.data">
  <span class="skeleton" style="width:40%;height:14px"></span>
  <span class="skeleton" style="width:100%;height:160px;margin-top:12px"></span>
</div>

<form class="card form-narrow" novalidate m-else :class="{ 'is-submitting': saving }" @submit.prevent="submit">
  <div class="card-head"><h2>Numbers</h2></div>
  <div class="numbers">
    <div class="numbers-head" aria-hidden="true"><span></span><span>Prefix</span><span>Next number</span><span>The next reads</span></div>

    <div class="numbers-row">
      <span class="numbers-what">Journal entries</span>
      <div class="field">
        <label class="visually-hidden" for="books-prefix">Journal entries' prefix</label>
        <input id="books-prefix" type="text" autocomplete="off" aria-describedby="books-numbers-hint books-prefix-error" :aria-invalid="!!errors.referencePrefix" m-model="form.referencePrefix">
        <p class="error" id="books-prefix-error" m-if="errors.referencePrefix">{{ errors.referencePrefix }}</p>
      </div>
      <div class="field">
        <label class="visually-hidden" for="books-next">Journal entries' next number</label>
        <input id="books-next" type="number" min="1" step="1" inputmode="numeric" aria-describedby="books-numbers-hint books-next-error" :aria-invalid="!!errors.nextReference" m-model.number="form.nextReference">
        <p class="error" id="books-next-error" m-if="errors.nextReference">{{ errors.nextReference }}</p>
      </div>
      <b class="preview">{{ previews.reference }}</b>
    </div>

    <div class="numbers-row">
      <span class="numbers-what">Invoices</span>
      <div class="field">
        <label class="visually-hidden" for="books-invoice-prefix">Invoices' prefix</label>
        <input id="books-invoice-prefix" type="text" autocomplete="off" aria-describedby="books-numbers-hint books-invoice-prefix-error" :aria-invalid="!!errors.invoicePrefix" m-model="form.invoicePrefix">
        <p class="error" id="books-invoice-prefix-error" m-if="errors.invoicePrefix">{{ errors.invoicePrefix }}</p>
      </div>
      <div class="field">
        <label class="visually-hidden" for="books-invoice-next">Invoices' next number</label>
        <input id="books-invoice-next" type="number" min="1" step="1" inputmode="numeric" aria-describedby="books-numbers-hint books-invoice-next-error" :aria-invalid="!!errors.nextInvoice" m-model.number="form.nextInvoice">
        <p class="error" id="books-invoice-next-error" m-if="errors.nextInvoice">{{ errors.nextInvoice }}</p>
      </div>
      <b class="preview">{{ previews.invoice }}</b>
    </div>

    <div class="numbers-row">
      <span class="numbers-what">Credit notes</span>
      <div class="field">
        <label class="visually-hidden" for="books-credit-prefix">Credit notes' prefix</label>
        <input id="books-credit-prefix" type="text" autocomplete="off" aria-describedby="books-numbers-hint books-credit-prefix-error" :aria-invalid="!!errors.creditNotePrefix" m-model="form.creditNotePrefix">
        <p class="error" id="books-credit-prefix-error" m-if="errors.creditNotePrefix">{{ errors.creditNotePrefix }}</p>
      </div>
      <div class="field">
        <label class="visually-hidden" for="books-credit-next">Credit notes' next number</label>
        <input id="books-credit-next" type="number" min="1" step="1" inputmode="numeric" aria-describedby="books-numbers-hint books-credit-next-error" :aria-invalid="!!errors.nextCreditNote" m-model.number="form.nextCreditNote">
        <p class="error" id="books-credit-next-error" m-if="errors.nextCreditNote">{{ errors.nextCreditNote }}</p>
      </div>
      <b class="preview">{{ previews.creditNote }}</b>
    </div>
  </div>
  <p class="hint section-hint" id="books-numbers-hint">An entry's reference can still be changed on it; an invoice or credit note gets its number when it's issued. Numbers already used stay as they are. Bills keep the supplier's own number.</p>

  <div class="card-head"><h2>Lock date</h2></div>
  <div class="field">
    <label for="books-lock">Lock entries dated on or before</label>
    <div class="inline-field">
      <input id="books-lock" type="date" aria-describedby="books-lock-hint books-lock-error" :aria-invalid="!!errors.lockDate" m-model="form.lockDate">
      <button type="button" class="link-button" m-if="form.lockDate" @click="form.lockDate = ''">Clear</button>
    </div>
    <p class="hint" id="books-lock-hint">{{ form.lockDate ? "Nobody can record, edit or delete an entry dated on or before " + fullDate(form.lockDate) + "; the journal form says why." : "No lock date: entries on any day can be recorded and changed." }} Clear it, or move it earlier, to reopen a period.</p>
    <p class="error" id="books-lock-error" m-if="errors.lockDate">{{ errors.lockDate }}</p>
  </div>

  <div class="card-head"><h2>Books start</h2></div>
  <div class="readonly-row">
    <span m-if="settings.data.booksStart">{{ fullDate(settings.data.booksStart) }}, the date of your opening balances.</span>
    <span m-else>Not set yet: the books start with your opening balances.</span>
    <RouterLink :to="{ name: 'transactions.opening' }">Opening balances</RouterLink>
  </div>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="!changed || saving">{{ saving ? "Saving…" : "Save changes" }}</button>
    <span class="saved" role="status" m-if="saved && !changed">Saved.</span>
  </div>
</form>
`,
});
