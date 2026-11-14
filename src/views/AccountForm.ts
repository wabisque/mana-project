/*
 * The New and Edit account page (G4): /accounts/new ("accounts.create") and
 * /accounts/{id}/edit ("accounts.edit"), inside AppLayout. A page of its own
 * that looks and works like the journal form in Transactions (G4, revised
 * 2026-11-02): a full-width card with its fields in a grid, "Edit <name>",
 * Save account or Save changes, and no Archive or Delete (they're on the
 * account's page, as Delete is on an entry's).
 *
 * Fields: type, then the type's sub-types (G1), and an optional code, with
 * the next free one to pick (G2); the name, and a currency for assets and
 * liabilities only (G7); for a balance-sheet account that isn't cash or
 * bank, where it goes in the cash flow statement — its sub-type's class, or
 * another (P11, amending G4); a description. Once an account has entries, its type, sub-type and
 * currency are locked, and the page says why (G4); a system account says it
 * can be renamed but not archived or deleted (G5).
 *
 * Saving goes through the accounts store; the API's answer about a field
 * shows on it, anything else as a toast (A4). Once saved, the account's page
 * opens. Cancel and the back link go where the page was opened from: the
 * list for a new account, the account's page for an edit.
 * The form fills in once the chart is in, and again for another account, but
 * not when the chart reloads, so what's being typed stays. Leaving with
 * unsaved changes asks first (S4).
 */
import { computed, defineComponent, reactive, ref, useRoute, useRouter, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import { CURRENCIES } from "@/api/stub";
import type { AccountInput, CashFlowClass } from "@/api/stub";
import TextField from "@/components/TextField.mana";
import { useUnsavedChanges } from "@/composables/unsaved";
import { ACCOUNT_TYPE_ORDER, ACCOUNT_TYPES, CASH_FLOW_CLASSES, cashFlowBySubType, choosesCashFlow, suggestCode } from "@/shared/accounts";
import { useAccounts } from "@/stores/accounts";
import { useToasts } from "@/stores/toasts";
import { currencySymbol } from "@/utilities/format";

type AccountField = "name" | "code" | "subType" | "currency" | "cashFlow";

// The fields the API's answers can be about.
const ACCOUNT_FIELDS: readonly AccountField[] = ["name", "code", "subType", "currency", "cashFlow"];

const CASH_FLOW_ORDER: readonly CashFlowClass[] = ["operating", "investing", "financing"];

const TYPE_OPTIONS = ACCOUNT_TYPE_ORDER.map(type => ({ value: type, label: ACCOUNT_TYPES[type].one }));
const CURRENCY_OPTIONS = CURRENCIES.map(({ code, name }) => ({ code, label: `${name} (${currencySymbol(code)})` }));

function isAccountField(field: string | null): field is AccountField {
  return field == "name" || field == "code" || field == "subType" || field == "currency";
}

export default defineComponent({
  name: "AccountForm",
  components: {
    TextField,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const accountsStore = useAccounts();
    const toastStore = useToasts();
    const { chart } = accountsStore;

    const form = reactive<AccountInput>({ type: "asset", subType: "Cash and bank", name: "", code: "", currency: "GHS", description: "", cashFlow: null });
    // The cash-flow class chosen: "" for its sub-type's.
    const cashFlowChoice = ref("");
    const errors = reactive<Partial<Record<AccountField, string>>>({});
    const saving = ref(false);
    // The form as it was filled in, and whether it's been saved since: unsaved changes ask before leaving.
    const baseline = ref<string | null>(null);
    const saved = ref(false);

    const snapshot = () => JSON.stringify({ ...form, cashFlow: cashFlowChoice.value });

    useUnsavedChanges(() => !saved.value && baseline.value != null && snapshot() != baseline.value);

    const accountId = computed(() => route.params.id === undefined ? null : Number(route.params.id));
    const editing = computed(() => accountId.value != null);
    const account = computed(() => accountsStore.find(accountId.value));
    const base = computed(() => chart.data?.currency ?? "GHS");
    const locked = computed(() => account.value?.hasEntries === true);
    const subTypes = computed(() => ACCOUNT_TYPES[form.type].subTypes);
    const canHaveCurrency = computed(() => ACCOUNT_TYPES[form.type].foreignCurrency);
    // Whether it chooses a cash-flow class, and the one its sub-type gives it.
    const choosesCash = computed(() => choosesCashFlow(form.type, form.subType));
    const bySubType = computed(() => cashFlowBySubType(form.type, form.subType));
    // The other classes it can have instead.
    const cashFlowOptions = computed(() => CASH_FLOW_ORDER.filter(value => value != bySubType.value).map(value => ({ value, label: CASH_FLOW_CLASSES[value] })));
    const suggestion = computed(() => suggestCode(chart.data?.accounts ?? [], form.type, form.subType));

    // Back and Cancel: the list for a new account, the account's page for an edit.
    const back = computed(() => accountId.value != null ? { name: "accounts.show", params: { id: accountId.value } } : { name: "accounts.index" });
    const backLabel = computed(() => `← ${account.value?.name ?? "Accounts"}`);

    const saveLabel = computed(() => {
      if(saving.value)
        return "Saving…";

      return editing.value ? "Save changes" : "Save account";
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
      cashFlowChoice.value = current?.cashFlow ?? "";

      for(const field of ACCOUNT_FIELDS)
        errors[field] = undefined;

      baseline.value = snapshot();
      saved.value = false;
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

      const cashFlow = choosesCash.value ? CASH_FLOW_ORDER.find(value => value == cashFlowChoice.value) ?? null : null;
      const input = { ...form, code: form.code?.trim() || null, cashFlow };

      try {
        const changed = accountId.value != null
          ? await accountsStore.update(accountId.value, input)
          : await accountsStore.create(input);

        saved.value = true;
        void router.push({ name: "accounts.show", params: { id: changed.id } });
      } catch(error) {
        if(error instanceof ApiError && isAccountField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't save the account", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    return {
      CURRENCY_OPTIONS,
      TYPE_OPTIONS,
      account,
      back,
      backLabel,
      CASH_FLOW_CLASSES,
      bySubType,
      canHaveCurrency,
      cashFlowChoice,
      cashFlowOptions,
      choosesCash,
      chart,
      editing,
      errors,
      form,
      locked,
      saveLabel,
      saving,
      submit,
      subTypes,
      suggestion,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="back">{{ backLabel }}</RouterLink>
<div class="page-head"><h1>{{ editing ? "Edit " + (account?.name ?? "account") : "New account" }}</h1></div>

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

  <div class="form-grid">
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
    <div class="field">
      <label for="account-code">Code <span class="optional">(optional)</span></label>
      <input id="account-code" type="text" inputmode="numeric" autocomplete="off" aria-describedby="account-code-hint account-code-error" :aria-invalid="!!errors.code" m-model="form.code">
      <p class="hint" id="account-code-hint" m-if="!editing">Next free: <button type="button" class="link-button" @click="form.code = suggestion">{{ suggestion }}</button></p>
      <p class="error" id="account-code-error" m-if="errors.code">{{ errors.code }}</p>
    </div>

    <TextField id="account-name" class="f-name" :class="{ wide: !canHaveCurrency }" label="Name" autocomplete="off" :error="errors.name" m-model="form.name" />
    <div class="field" m-if="canHaveCurrency">
      <label for="account-currency">Currency</label>
      <select id="account-currency" aria-describedby="account-currency-error" :aria-invalid="!!errors.currency" :disabled="locked" m-model="form.currency">
        <option m-for="option in CURRENCY_OPTIONS" :value="option.code">{{ option.label }}</option>
      </select>
      <p class="error" id="account-currency-error" m-if="errors.currency">{{ errors.currency }}</p>
    </div>
    <div class="field" m-if="choosesCash">
      <label for="account-cash-flow">In the cash flow statement</label>
      <select id="account-cash-flow" aria-describedby="account-cash-flow-hint account-cash-flow-error" :aria-invalid="!!errors.cashFlow" m-model="cashFlowChoice">
        <option value="">{{ CASH_FLOW_CLASSES[bySubType] }} (as its sub-type)</option>
        <option m-for="option in cashFlowOptions" :value="option.value">{{ option.label }}</option>
      </select>
      <p class="hint" id="account-cash-flow-hint">Where cash paid to or received from it shows. Fixed assets are investing, loans and equity financing, the rest operating.</p>
      <p class="error" id="account-cash-flow-error" m-if="errors.cashFlow">{{ errors.cashFlow }}</p>
    </div>
  </div>

  <div class="field">
    <label for="account-description">Description <span class="optional">(optional)</span></label>
    <textarea id="account-description" m-model="form.description"></textarea>
  </div>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="saving">{{ saveLabel }}</button>
    <RouterLink class="btn" :to="back">Cancel</RouterLink>
  </div>
</form>

<div class="card account-form" aria-busy="true" aria-label="Loading the account" m-else>
  <span class="skeleton" style="width: 100%; height: 40px"></span>
  <span class="skeleton" style="width: 100%; height: 40px; margin-top: 16px"></span>
  <span class="skeleton" style="width: 60%; height: 40px; margin-top: 16px"></span>
</div>
`,
});
