/*
 * Settings › Organization (S14): /settings/organization
 * ("settings.organization"), for the organization's owner and admins (its
 * route middleware, S11).
 *
 * Its name, its base currency (fixed once it has transactions, D5, and the
 * page says so) and the month its fiscal year starts (D2), which the
 * dashboard's This quarter and This year follow; and, under On invoices,
 * what heads its invoices and credit notes (I9): address, phone, email, TIN
 * and VAT registration number, all optional. It loads with resource(),
 * reading the organization you're in, and the form fills in once it's there.
 * Save changes is on once something changed; what the API answers replaces
 * the session's user (S15), so the switcher shows the new name, and "Saved."
 * shows. The API's answer about a field shows on it, anything else as a
 * toast (A4). Leaving with unsaved changes asks first (S4).
 */
import { computed, defineComponent, reactive, ref, resource, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import { CURRENCIES } from "@/api/stub";
import type { OrganizationInput } from "@/api/stub";
import TextField from "@/components/TextField.mana";
import { useUnsavedChanges } from "@/composables/unsaved";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";
import { currencySymbol } from "@/utilities/format";

type OrganizationField = "name" | "currency" | "fiscalYearStart" | "email" | "tin" | "vatNumber";

const ORGANIZATION_FIELDS: readonly OrganizationField[] = ["name", "currency", "fiscalYearStart", "email", "tin", "vatNumber"];

function isOrganizationField(field: string | null): field is OrganizationField {
  return ORGANIZATION_FIELDS.some(one => one == field);
}

// The form's values, in one order, to tell whether they've changed from what's saved.
function valuesOf(input: OrganizationInput) {
  return [input.name, input.currency, input.fiscalYearStart, input.address, input.phone, input.email, input.tin, input.vatNumber].join("\n");
}

const CURRENCY_OPTIONS = CURRENCIES.map(({ code, name }) => ({ code, label: `${name} (${currencySymbol(code)})` }));
const MONTHS = Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: new Date(Date.UTC(2026, index, 1)).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }) }));

export default defineComponent({
  name: "SettingsOrganization",
  components: {
    TextField,
  },
  setup() {
    const sessionStore = useSession();
    const toastStore = useToasts();

    const settings = resource(() => sessionStore.organization?.id == null ? null : api.organizationSettings());
    const form = reactive<OrganizationInput>({ name: "", currency: "GHS", fiscalYearStart: 1, address: "", phone: "", email: "", tin: "", vatNumber: "" });
    const errors = reactive<Partial<Record<OrganizationField, string>>>({});
    const saving = ref(false);
    const saved = ref(false);
    // What's saved: what the form compares with to know whether something changed.
    const baseline = ref<OrganizationInput | null>(null);

    watch(() => settings.data, data => {
      if(!data)
        return;

      const { name, currency, fiscalYearStart, address, phone, email, tin, vatNumber } = data;

      baseline.value = { name, currency, fiscalYearStart, address, phone, email, tin, vatNumber };
      Object.assign(form, baseline.value);
    }, { immediate: true });

    const changed = computed(() => baseline.value != null && valuesOf(form) != valuesOf(baseline.value));

    useUnsavedChanges(() => changed.value);

    watch(() => valuesOf(form), () => saved.value = false);

    async function submit() {
      for(const field of ORGANIZATION_FIELDS)
        errors[field] = undefined;

      errors.name = form.name.trim() ? undefined : "Enter the organization's name.";

      if(errors.name || saving.value)
        return;

      saving.value = true;

      try {
        // Tidied as the API keeps them, so the reload brings back what the form already shows.
        const input = {
          name: form.name.trim(),
          currency: form.currency,
          fiscalYearStart: Number(form.fiscalYearStart),
          address: form.address.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          tin: form.tin.trim().toUpperCase(),
          vatNumber: form.vatNumber.trim().toUpperCase(),
        };

        sessionStore.update(await api.updateOrganization(input));
        baseline.value = input;
        Object.assign(form, input);
        settings.reload();
        saved.value = true;
      } catch(error) {
        if(error instanceof ApiError && isOrganizationField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't save the organization", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    return {
      CURRENCY_OPTIONS,
      MONTHS,
      changed,
      errors,
      form,
      saved,
      saving,
      settings,
      submit,
    };
  },
  template: /* HTML */ `
<div class="page-head"><h1>Organization</h1></div>

<div class="alert" role="alert" m-if="settings.error">
  We couldn't load the organization's settings.
  <button type="button" class="link-button" @click="settings.reload()">Try again</button>.
</div>

<div class="card form-narrow" aria-busy="true" aria-label="Loading the organization's settings" m-else-if="!settings.data">
  <span class="skeleton" style="width:40%;height:14px"></span>
  <span class="skeleton" style="width:100%;height:120px;margin-top:12px"></span>
</div>

<form class="card form-narrow" novalidate m-else :class="{ 'is-submitting': saving }" @submit.prevent="submit">
  <TextField id="organization-name" label="Name" autocomplete="organization" :error="errors.name" m-model="form.name" />

  <div class="field">
    <label for="organization-currency">Base currency</label>
    <select id="organization-currency" aria-describedby="organization-currency-hint organization-currency-error" :aria-invalid="!!errors.currency" :disabled="settings.data.hasTransactions" m-model="form.currency">
      <option m-for="option in CURRENCY_OPTIONS" :value="option.code">{{ option.label }}</option>
    </select>
    <p class="hint" id="organization-currency-hint">{{ settings.data.hasTransactions ? "It can't change now that the organization has transactions." : "Every amount is reported in it. It can't change once there are transactions." }}</p>
    <p class="error" id="organization-currency-error" m-if="errors.currency">{{ errors.currency }}</p>
  </div>

  <div class="field">
    <label for="organization-fiscal">Fiscal year starts in</label>
    <select id="organization-fiscal" aria-describedby="organization-fiscal-hint organization-fiscal-error" :aria-invalid="!!errors.fiscalYearStart" m-model.number="form.fiscalYearStart">
      <option m-for="month in MONTHS" :value="month.value">{{ month.label }}</option>
    </select>
    <p class="hint" id="organization-fiscal-hint">The dashboard's This quarter and This year follow it.</p>
    <p class="error" id="organization-fiscal-error" m-if="errors.fiscalYearStart">{{ errors.fiscalYearStart }}</p>
  </div>

  <fieldset class="form-section">
    <legend>On invoices</legend>
    <p class="hint">At the top of your invoices and credit notes. All optional.</p>
    <div class="field">
      <label for="organization-address">Address</label>
      <textarea id="organization-address" m-model="form.address"></textarea>
    </div>
    <TextField id="organization-phone" label="Phone" type="tel" autocomplete="tel" m-model="form.phone" />
    <TextField id="organization-email" label="Email" type="email" autocomplete="email" :error="errors.email" m-model="form.email" />
    <TextField id="organization-tin" label="TIN" autocomplete="off" :error="errors.tin" m-model="form.tin" />
    <TextField id="organization-vat" label="VAT registration number" autocomplete="off" hint="Leave it empty if you're not registered: your invoices then show no VAT number." :error="errors.vatNumber" m-model="form.vatNumber" />
  </fieldset>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="!changed || saving">{{ saving ? "Saving…" : "Save changes" }}</button>
    <span class="saved" role="status" m-if="saved && !changed">Saved.</span>
  </div>
</form>
`,
});
