/*
 * The New and Edit account page (G4): /accounts/new ("accounts.create") and
 * /accounts/{id}/edit ("accounts.edit"), inside AppLayout. A page of its own,
 * like the journal form in Transactions, rather than a dialog (G4, revised
 * 2026-11-02).
 *
 * Fields: type, then the type's sub-types (G1); name; an optional code, with
 * the next free one to pick (G2); a currency, for assets and liabilities only
 * (G7); a description. Once an account has entries, its type, sub-type and
 * currency are locked, and the page says why (G4); a system account says it
 * can be renamed but not archived or deleted (G5).
 *
 * Saving goes through the accounts store; the API's answer about a field
 * shows on it, anything else as a toast (A4). Once saved, the account's page
 * opens. Cancel and the back link go where the page was opened from: the
 * list for a new account, the account's page for an edit.
 * Editing an account that isn't the system's or archived also offers to
 * archive it (one with entries) or delete it (one without, G5), confirmed in
 * ArchiveAccountDialog.
 * The form fills in once the chart is in, and again for another account, but
 * not when the chart reloads, so what's being typed stays.
 */
import { computed, defineComponent, reactive, ref, useRoute, useRouter, watch } from "@ighx/mana";

import { ACCOUNT_TYPE_ORDER, ACCOUNT_TYPES, suggestCode } from "@/accounts";
import { CURRENCIES } from "@/api";
import type { AccountInput } from "@/api";
import ApiError from "@/ApiError";
import ArchiveAccountDialog from "@/components/ArchiveAccountDialog";
import TextField from "@/components/TextField";
import { currencySymbol } from "@/format";
import { useAccounts } from "@/stores/accounts";
import { useToasts } from "@/stores/toasts";

type AccountField = "name" | "code" | "subType" | "currency";

// The fields the API's answers can be about.
const ACCOUNT_FIELDS: readonly AccountField[] = ["name", "code", "subType", "currency"];

const TYPE_OPTIONS = ACCOUNT_TYPE_ORDER.map(type => ({ value: type, label: ACCOUNT_TYPES[type].one }));
const CURRENCY_OPTIONS = CURRENCIES.map(({ code, name }) => ({ code, label: `${name} (${currencySymbol(code)})` }));

function isAccountField(field: string | null): field is AccountField {
  return field == "name" || field == "code" || field == "subType" || field == "currency";
}

export default defineComponent({
  name: "AccountForm",
  components: {
    ArchiveAccountDialog,
    TextField,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const accountsStore = useAccounts();
    const toastStore = useToasts();
    const { chart } = accountsStore;

    const form = reactive<AccountInput>({ type: "asset", subType: "Cash and bank", name: "", code: "", currency: "GHS", description: "" });
    const errors = reactive<Partial<Record<AccountField, string>>>({});
    const saving = ref(false);
    const retiring = ref(false);

    const accountId = computed(() => route.params.id === undefined ? null : Number(route.params.id));
    const editing = computed(() => accountId.value != null);
    const account = computed(() => accountsStore.find(accountId.value));
    const base = computed(() => chart.data?.currency ?? "GHS");
    const locked = computed(() => account.value?.hasEntries === true);
    const subTypes = computed(() => ACCOUNT_TYPES[form.type].subTypes);
    const canHaveCurrency = computed(() => ACCOUNT_TYPES[form.type].foreignCurrency);
    const suggestion = computed(() => suggestCode(chart.data?.accounts ?? [], form.type, form.subType));
    const retirable = computed(() => account.value != null && !account.value.system && !account.value.archived);
    const retireLabel = computed(() => account.value?.hasEntries ? "Archive account" : "Delete account");

    // Back and Cancel: the list for a new account, the account's page for an edit.
    const back = computed(() => accountId.value != null ? { name: "accounts.show", params: { id: accountId.value } } : { name: "accounts.index" });
    const backLabel = computed(() => `← ${account.value?.name ?? "Accounts"}`);

    const saveLabel = computed(() => {
      if(saving.value)
        return "Saving…";

      return editing.value ? "Save" : "Add account";
    });

    // Once the chart is in (and again for another account): the account's values, or a new account's
    // defaults; no errors.
    watch([() => chart.data != null, accountId], ([ready]) => {
      if(!ready)
        return;

      const current = account.value;

      form.type = current?.type ?? "asset";
      form.subType = current?.subType ?? ACCOUNT_TYPES.asset.subTypes[0] ?? "";
      form.name = current?.name ?? "";
      form.code = current?.code ?? "";
      form.currency = current?.currency ?? base.value;
      form.description = current?.description ?? "";

      for(const field of ACCOUNT_FIELDS)
        errors[field] = undefined;
    }, { immediate: true });

    // A new type: its first sub-type, unless the one chosen is still its; the base currency, unless the
    // type may have its own.
    watch(() => form.type, type => {
      if(!ACCOUNT_TYPES[type].subTypes.includes(form.subType))
        form.subType = ACCOUNT_TYPES[type].subTypes[0] ?? "";

      if(!ACCOUNT_TYPES[type].foreignCurrency)
        form.currency = base.value;
    });

    async function submit() {
      errors.name = form.name.trim() ? undefined : "Enter the account's name.";

      if(errors.name)
        return;

      saving.value = true;

      const input = { ...form, code: form.code?.trim() || null };

      try {
        const saved = accountId.value != null
          ? await accountsStore.update(accountId.value, input)
          : await accountsStore.create(input);

        void router.push({ name: "accounts.show", params: { id: saved.id } });
      } catch(error) {
        if(error instanceof ApiError && isAccountField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't save the account", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    function archived() {
      void router.push(back.value);
    }

    function deleted() {
      void router.push({ name: "accounts.index" });
    }

    return {
      CURRENCY_OPTIONS,
      TYPE_OPTIONS,
      account,
      archived,
      back,
      backLabel,
      canHaveCurrency,
      chart,
      deleted,
      editing,
      errors,
      form,
      locked,
      retireLabel,
      retirable,
      retiring,
      saveLabel,
      saving,
      submit,
      subTypes,
      suggestion,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="back">{{ backLabel }}</RouterLink>
<div class="page-head"><h1>{{ editing ? "Edit account" : "New account" }}</h1></div>

<div class="alert" role="alert" m-if="chart.error">
  We couldn't load your accounts.
  <button type="button" class="link-button" @click="chart.reload()">Try again</button>.
</div>

<div class="card empty" m-else-if="chart.data && editing && !account">
  There's no account here. <RouterLink :to="{ name: 'accounts.index' }">See your accounts</RouterLink>
</div>

<form class="card account-form" novalidate m-else-if="chart.data" :class="{ 'is-submitting': saving }" @submit.prevent="submit">
  <p class="notice" m-if="locked">This account has entries, so its type, sub-type and currency can't change.</p>
  <p class="notice" m-if="account?.system">Ledger uses this account itself: it can be renamed, but not archived or deleted.</p>

  <div class="field-row">
    <div class="field">
      <label for="account-type">Type</label>
      <select id="account-type" :disabled="locked" m-model="form.type">
        <option m-for="option in TYPE_OPTIONS" :value="option.value">{{ option.label }}</option>
      </select>
    </div>
    <div class="field">
      <label for="account-sub-type">Sub-type</label>
      <select id="account-sub-type" aria-describedby="account-sub-type-error" :aria-invalid="!!errors.subType" :disabled="locked" m-model="form.subType">
        <option m-for="subType in subTypes" :value="subType">{{ subType }}</option>
      </select>
      <p class="error" id="account-sub-type-error" m-if="errors.subType">{{ errors.subType }}</p>
    </div>
  </div>

  <TextField id="account-name" label="Name" autocomplete="off" :error="errors.name" m-model="form.name" />

  <div class="field-row">
    <div class="field">
      <label for="account-code">Code <span class="optional">(optional)</span></label>
      <input id="account-code" type="text" inputmode="numeric" autocomplete="off" aria-describedby="account-code-hint account-code-error" :aria-invalid="!!errors.code" m-model="form.code">
      <p class="hint" id="account-code-hint" m-if="!editing">Next free: <button type="button" class="link-button" @click="form.code = suggestion">{{ suggestion }}</button></p>
      <p class="error" id="account-code-error" m-if="errors.code">{{ errors.code }}</p>
    </div>
    <div class="field" m-if="canHaveCurrency">
      <label for="account-currency">Currency</label>
      <select id="account-currency" aria-describedby="account-currency-error" :aria-invalid="!!errors.currency" :disabled="locked" m-model="form.currency">
        <option m-for="option in CURRENCY_OPTIONS" :value="option.code">{{ option.label }}</option>
      </select>
      <p class="error" id="account-currency-error" m-if="errors.currency">{{ errors.currency }}</p>
    </div>
  </div>

  <div class="field">
    <label for="account-description">Description <span class="optional">(optional)</span></label>
    <textarea id="account-description" m-model="form.description"></textarea>
  </div>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="saving">{{ saveLabel }}</button>
    <RouterLink class="btn" :to="back">Cancel</RouterLink>
    <div class="spacer"></div>
    <button type="button" class="link-button danger" m-if="retirable" @click="retiring = true">{{ retireLabel }}</button>
  </div>
</form>

<div class="card account-form" aria-busy="true" aria-label="Loading the account" m-else>
  <span class="skeleton" style="width: 100%; height: 40px"></span>
  <span class="skeleton" style="width: 100%; height: 40px; margin-top: 16px"></span>
  <span class="skeleton" style="width: 60%; height: 40px; margin-top: 16px"></span>
</div>

<ArchiveAccountDialog m-if="account" m-model="retiring" :account-id="account.id" @archived="archived()" @deleted="deleted()" />
`,
});
