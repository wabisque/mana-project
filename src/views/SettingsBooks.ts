/*
 * Settings › Books (S7, S8): /settings/books ("settings.books"), for the
 * organization's owner and admins (its route middleware, S11).
 *
 * Journal references (S8): the prefix and the number the next entry gets,
 * with how the next reference will read; references already used stay.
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
  lockDate: string;
}

export default defineComponent({
  name: "SettingsBooks",
  setup() {
    const sessionStore = useSession();
    const toastStore = useToasts();

    const settings = resource(() => sessionStore.organization?.id == null ? null : api.bookSettings());
    const form = reactive<BooksForm>({ referencePrefix: "", nextReference: 1, lockDate: "" });
    const errors = reactive<{ referencePrefix?: string; nextReference?: string; lockDate?: string }>({});
    const saving = ref(false);
    const saved = ref(false);
    const baseline = ref<BooksForm | null>(null);

    watch(() => settings.data, data => {
      if(!data)
        return;

      baseline.value = { referencePrefix: data.referencePrefix, nextReference: data.nextReference, lockDate: data.lockDate ?? "" };
      Object.assign(form, baseline.value);
    }, { immediate: true });

    const changed = computed(() => {
      const last = baseline.value;

      return last != null && (form.referencePrefix != last.referencePrefix || Number(form.nextReference) != last.nextReference || form.lockDate != last.lockDate);
    });

    // How the next entry's reference will read.
    const preview = computed(() => `${form.referencePrefix.trim()}${String(Math.max(0, Math.floor(Number(form.nextReference) || 0))).padStart(4, "0")}`);

    useUnsavedChanges(() => changed.value);

    watch(() => [form.referencePrefix, form.nextReference, form.lockDate], () => saved.value = false);

    async function submit() {
      errors.referencePrefix = form.referencePrefix.trim() ? undefined : "Enter a prefix.";
      errors.nextReference = Number.isInteger(Number(form.nextReference)) && Number(form.nextReference) >= 1 ? undefined : "Enter a whole number from 1.";
      errors.lockDate = undefined;

      if(errors.referencePrefix || errors.nextReference || saving.value)
        return;

      const input: BooksInput = { referencePrefix: form.referencePrefix.trim(), nextReference: Number(form.nextReference), lockDate: form.lockDate || null };

      saving.value = true;

      try {
        const answer = await api.updateBooks(input);

        baseline.value = { referencePrefix: answer.referencePrefix, nextReference: answer.nextReference, lockDate: answer.lockDate ?? "" };
        Object.assign(form, baseline.value);
        saved.value = true;
      } catch(error) {
        if(error instanceof ApiError && (error.field == "referencePrefix" || error.field == "nextReference" || error.field == "lockDate"))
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
      preview,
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
  <div class="card-head"><h2>Journal references</h2></div>
  <div class="field-row">
    <div class="field">
      <label for="books-prefix">Prefix</label>
      <input id="books-prefix" type="text" autocomplete="off" aria-describedby="books-reference-hint books-prefix-error" :aria-invalid="!!errors.referencePrefix" m-model="form.referencePrefix">
      <p class="error" id="books-prefix-error" m-if="errors.referencePrefix">{{ errors.referencePrefix }}</p>
    </div>
    <div class="field">
      <label for="books-next">Next number</label>
      <input id="books-next" type="number" min="1" step="1" inputmode="numeric" aria-describedby="books-reference-hint books-next-error" :aria-invalid="!!errors.nextReference" m-model.number="form.nextReference">
      <p class="error" id="books-next-error" m-if="errors.nextReference">{{ errors.nextReference }}</p>
    </div>
  </div>
  <p class="hint section-hint" id="books-reference-hint">The next entry is numbered <b class="preview">{{ preview }}</b> (you can still change it on the entry). References already used stay as they are.</p>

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
