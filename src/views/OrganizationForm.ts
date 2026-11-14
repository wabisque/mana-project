/*
 * The New organization page (S12): /organizations/new ("organizations.create"),
 * inside AppLayout, opened from the organization switcher. A page, as Ledger's
 * forms are (G4): the name and the base currency (D5), as on Create account.
 * The user owns it (S5); its chart of accounts starts from the template and
 * its dashboard shows the first steps (D9).
 *
 * Creating it makes it the organization you're working in and opens its
 * dashboard; AppLayout keys its pages by organization (C19). The API's answer
 * about a field shows on it, anything else as a toast (A4). Back and Cancel
 * return to where you were.
 */
import { defineComponent, reactive, ref, useRouter } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import { CURRENCIES } from "@/api/stub";
import type { NewOrganization } from "@/api/stub";
import TextField from "@/components/TextField.mana";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";
import { currencySymbol } from "@/utilities/format";

const CURRENCY_OPTIONS = CURRENCIES.map(({ code, name }) => ({ code, label: `${name} (${currencySymbol(code)})` }));

export default defineComponent({
  name: "OrganizationForm",
  components: {
    TextField,
  },
  setup() {
    const router = useRouter();
    const sessionStore = useSession();
    const toastStore = useToasts();

    const form = reactive<NewOrganization>({ name: "", currency: sessionStore.organization?.currency ?? "GHS" });
    const errors = reactive<{ name?: string; currency?: string }>({});
    const saving = ref(false);

    async function submit() {
      errors.name = form.name.trim() ? undefined : "Enter the organization's name.";
      errors.currency = undefined;

      if(errors.name || saving.value)
        return;

      saving.value = true;

      try {
        await sessionStore.createOrganization({ name: form.name.trim(), currency: form.currency });
        await router.push({ name: "dashboard" });
      } catch(error) {
        if(error instanceof ApiError && error.field == "name")
          errors.name = error.message;
        else if(error instanceof ApiError && error.field == "currency")
          errors.currency = error.message;
        else
          toastStore.error("Couldn't create the organization", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    function back() {
      router.back();
    }

    return {
      CURRENCY_OPTIONS,
      back,
      errors,
      form,
      saving,
      submit,
    };
  },
  template: /* HTML */ `
<button type="button" class="back link-button" @click="back()">← Back</button>
<div class="page-head"><h1>New organization</h1></div>

<form class="card form-narrow" novalidate :class="{ 'is-submitting': saving }" @submit.prevent="submit">
  <p class="lead">You'll be its owner. Its chart of accounts starts from the small-business template, and its dashboard shows the first steps.</p>

  <TextField id="organization-name" label="Organization name" autocomplete="organization" :error="errors.name" m-model="form.name" />

  <div class="field">
    <label for="organization-currency">Base currency</label>
    <select id="organization-currency" aria-describedby="organization-currency-hint organization-currency-error" :aria-invalid="!!errors.currency" m-model="form.currency">
      <option m-for="option in CURRENCY_OPTIONS" :value="option.code">{{ option.label }}</option>
    </select>
    <p class="hint" id="organization-currency-hint">Every amount is reported in it. It can't change once the organization has transactions.</p>
    <p class="error" id="organization-currency-error" m-if="errors.currency">{{ errors.currency }}</p>
  </div>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="saving">{{ saving ? "Creating…" : "Create organization" }}</button>
    <button type="button" class="btn" @click="back()">Cancel</button>
  </div>
</form>
`,
});
