/*
 * The New and Edit tax rate dialog (I3), over Settings › Tax rates:
 * `<TaxRateDialog m-model="open" :rate-id="id" />`, with no rate-id for a new
 * one. Its name; its percentage, to two places ("2.5"), fixed once lines on
 * invoices or bills use it; the Tax account its tax goes to (none only for a
 * rate of 0, like Exempt); and whether it's the default for new lines (a
 * default stays one until another takes over).
 * It's a native <dialog> opened through m-model (C15), filled in each time it
 * opens. The API's answer about a field shows on it, anything else as a toast
 * (A4). Once saved it closes and emits "saved" with the rate.
 */
import { computed, defineComponent, reactive, ref, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import TextField from "@/components/TextField";
import { useAccounts } from "@/stores/accounts";
import { useTaxRates } from "@/stores/taxRates";
import { useToasts } from "@/stores/toasts";
import { parsePercent } from "@/utilities/format";

type TaxRateField = "name" | "rate" | "accountId" | "isDefault";

const TAX_RATE_FIELDS: readonly TaxRateField[] = ["name", "rate", "accountId", "isDefault"];

function isTaxRateField(field: string | null): field is TaxRateField {
  return TAX_RATE_FIELDS.some(one => one == field);
}

// The form keeps the percentage as typed and the account as the select does: "" for none.
interface TaxRateForm {
  name: string;
  percent: string;
  account: string;
  isDefault: boolean;
}

export default defineComponent({
  name: "TaxRateDialog",
  components: {
    TextField,
  },
  props: {
    modelValue: { type: Boolean, model: true },
    rateId: { type: Number },
  },
  emits: ["saved"],
  setup(props, { emit }) {
    const accountsStore = useAccounts();
    const taxRatesStore = useTaxRates();
    const toastStore = useToasts();

    const form = reactive<TaxRateForm>({ name: "", percent: "", account: "", isDefault: false });
    const errors = reactive<Partial<Record<TaxRateField, string>>>({});
    const saving = ref(false);

    const rate = computed(() => taxRatesStore.find(props.rateId ?? null));
    const taxAccounts = computed(() => (accountsStore.chart.data?.accounts ?? []).filter(account => account.subType == "Tax" && (!account.archived || account.id == rate.value?.accountId)));
    // Lines use it, so its percentage stays (I3).
    const locked = computed(() => (rate.value?.usedOn ?? 0) > 0);
    const title = computed(() => rate.value ? `Edit ${rate.value.name}` : "New tax rate");
    const saveLabel = computed(() => saving.value ? "Saving…" : rate.value ? "Save changes" : "Add tax rate");

    // Each time it opens: the rate's values, or a new one's, its tax going to the first Tax account.
    watch(() => props.modelValue, open => {
      if(!open)
        return;

      const current = rate.value;

      form.name = current?.name ?? "";
      form.percent = current ? String(current.rate / 100) : "";
      form.account = current ? (current.accountId == null ? "" : String(current.accountId)) : String(taxAccounts.value[0]?.id ?? "");
      form.isDefault = current?.isDefault ?? false;

      for(const field of TAX_RATE_FIELDS)
        errors[field] = undefined;
    }, { immediate: true });

    function close() {
      props.modelValue = false;
    }

    async function save() {
      const parsed = parsePercent(form.percent);

      for(const field of TAX_RATE_FIELDS)
        errors[field] = undefined;

      errors.name = form.name.trim() ? undefined : "Enter the rate's name.";
      errors.rate = parsed == null ? "Enter a percentage from 0 to 100, to at most two places." : undefined;

      if(errors.name || parsed == null || saving.value)
        return;

      const input = { name: form.name.trim(), rate: parsed, accountId: form.account ? Number(form.account) : null, isDefault: form.isDefault };
      const current = rate.value;

      saving.value = true;

      try {
        const saved = current ? await taxRatesStore.update(current.id, input) : await taxRatesStore.create(input);

        close();
        emit("saved", saved);
      } catch(error) {
        if(error instanceof ApiError && isTaxRateField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't save the tax rate", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    return {
      close,
      errors,
      form,
      locked,
      rate,
      save,
      saveLabel,
      saving,
      taxAccounts,
      title,
    };
  },
  template: /* HTML */ `
<dialog class="dialog" aria-labelledby="tax-rate-title" m-model="modelValue">
  <form novalidate :class="{ 'is-submitting': saving }" @submit.prevent="save">
    <div class="dialog-head">
      <h2 id="tax-rate-title">{{ title }}</h2>
      <button type="button" class="close" aria-label="Close" @click="close()">×</button>
    </div>

    <div class="dialog-body">
      <TextField id="tax-rate-name" label="Name" autocomplete="off" placeholder="e.g. VAT 20%" :error="errors.name" m-model="form.name" />

      <div class="field-row">
        <div class="field">
          <label for="tax-rate-percent">Rate (%)</label>
          <input id="tax-rate-percent" type="text" inputmode="decimal" autocomplete="off" aria-describedby="tax-rate-percent-hint tax-rate-percent-error" :aria-invalid="!!errors.rate" :disabled="locked" m-model="form.percent">
          <p class="hint" id="tax-rate-percent-hint" m-if="locked">Lines on invoices or bills use it, so it stays.</p>
          <p class="error" id="tax-rate-percent-error" m-if="errors.rate">{{ errors.rate }}</p>
        </div>
        <div class="field">
          <label for="tax-rate-account">Account</label>
          <select id="tax-rate-account" aria-describedby="tax-rate-account-hint tax-rate-account-error" :aria-invalid="!!errors.accountId" m-model="form.account">
            <option value="">None (no tax)</option>
            <option m-for="account in taxAccounts" :key="account.id" :value="String(account.id)">{{ account.code }} · {{ account.name }}</option>
          </select>
          <p class="hint" id="tax-rate-account-hint">Your Tax accounts.</p>
          <p class="error" id="tax-rate-account-error" m-if="errors.accountId">{{ errors.accountId }}</p>
        </div>
      </div>

      <div class="field">
        <label class="check"><input id="tax-rate-default" type="checkbox" aria-describedby="tax-rate-default-error" :disabled="rate?.isDefault" m-model="form.isDefault"> The default for new lines</label>
        <p class="error" id="tax-rate-default-error" m-if="errors.isDefault">{{ errors.isDefault }}</p>
      </div>
    </div>

    <div class="dialog-foot">
      <div class="spacer"></div>
      <button type="button" class="btn" @click="close()">Cancel</button>
      <button type="submit" class="btn primary" :disabled="saving">{{ saveLabel }}</button>
    </div>
  </form>
</dialog>
`,
});
