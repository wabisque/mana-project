/*
 * The New and Edit account dialog (G4), over whatever page opens it: the
 * accounts list (New account) and an account's page (Edit). It's a native
 * <dialog> opened through m-model (C15): `<AccountDialog m-model="open"
 * :account-id="id" />`, with no account-id for a new account. Escape and
 * Cancel close it; a click on the backdrop doesn't, so a half-filled form
 * isn't lost.
 *
 * Fields: type, then the type's sub-types (G1); name; an optional code, with
 * the next free one to pick (G2); a currency, for assets and liabilities only
 * (G7); a description. Once an account has entries, its type, sub-type and
 * currency are locked, and the dialog says why (G4); a system account says it
 * can be renamed but not archived or deleted (G5).
 *
 * Saving goes through the accounts store; the API's answer about a field
 * shows on it, anything else as a toast (A4). On success the dialog closes
 * and emits "saved" with the account.
 * Editing an account that isn't the system's or archived also offers to
 * archive it (one with entries) or delete it (one without, G5): the dialog
 * closes and emits "retire", and the page asks to confirm.
 */
import { computed, defineComponent, effect, reactive, ref, untrack } from "@ighx/mana";

import { ACCOUNT_TYPE_ORDER, ACCOUNT_TYPES, suggestCode } from "@/accounts";
import { CURRENCIES } from "@/api";
import type { AccountInput } from "@/api";
import ApiError from "@/ApiError";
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
  name: "AccountDialog",
  components: {
    TextField,
  },
  props: {
    modelValue: { type: Boolean, model: true },
    accountId: { type: Number },
  },
  emits: ["retire", "saved"],
  setup(props, { emit }) {
    const accountsStore = useAccounts();
    const toastStore = useToasts();

    const form = reactive<AccountInput>({ type: "asset", subType: "Cash and bank", name: "", code: "", currency: "GHS", description: "" });
    const errors = reactive<Partial<Record<AccountField, string>>>({});
    const saving = ref(false);

    const editing = computed(() => props.accountId != null);
    const account = computed(() => accountsStore.find(props.accountId ?? null));
    const base = computed(() => accountsStore.chart.data?.currency ?? "GHS");
    const locked = computed(() => account.value?.hasEntries === true);
    const subTypes = computed(() => ACCOUNT_TYPES[form.type].subTypes);
    const canHaveCurrency = computed(() => ACCOUNT_TYPES[form.type].foreignCurrency);
    const retirable = computed(() => account.value != null && !account.value.system && !account.value.archived);
    const retireLabel = computed(() => account.value?.hasEntries ? "Archive account" : "Delete account");
    const suggestion = computed(() => suggestCode(accountsStore.chart.data?.accounts ?? [], form.type, form.subType));

    // Each time it opens: the account's values, or a new account's defaults; no errors.
    effect(() => {
      if(!props.modelValue)
        return;

      void props.accountId;

      untrack(() => {
        const current = account.value;

        form.type = current?.type ?? "asset";
        form.subType = current?.subType ?? ACCOUNT_TYPES.asset.subTypes[0] ?? "";
        form.name = current?.name ?? "";
        form.code = current?.code ?? "";
        form.currency = current?.currency ?? base.value;
        form.description = current?.description ?? "";

        for(const field of ACCOUNT_FIELDS)
          errors[field] = undefined;
      });
    });

    // A new type: its first sub-type, unless the one chosen is still its; the base currency, unless the
    // type may have its own.
    effect(() => {
      const type = form.type;

      untrack(() => {
        if(!ACCOUNT_TYPES[type].subTypes.includes(form.subType))
          form.subType = ACCOUNT_TYPES[type].subTypes[0] ?? "";

        if(!ACCOUNT_TYPES[type].foreignCurrency)
          form.currency = base.value;
      });
    });

    function close() {
      props.modelValue = false;
    }

    function retire() {
      close();
      emit("retire", account.value);
    }

    async function submit() {
      errors.name = form.name.trim() ? undefined : "Enter the account's name.";

      if(errors.name)
        return;

      saving.value = true;

      const input = { ...form, code: form.code?.trim() || null };

      try {
        const saved = props.accountId != null
          ? await accountsStore.update(props.accountId, input)
          : await accountsStore.create(input);

        close();
        emit("saved", saved);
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
      canHaveCurrency,
      close,
      editing,
      errors,
      form,
      locked,
      retire,
      retireLabel,
      retirable,
      saving,
      submit,
      subTypes,
      suggestion,
    };
  },
  template: /* HTML */ `
<dialog class="dialog" aria-labelledby="account-dialog-title" m-model="modelValue">
  <div class="dialog-head">
    <h2 id="account-dialog-title">{{ editing ? "Edit account" : "New account" }}</h2>
    <button type="button" class="close" aria-label="Close" @click="close()">×</button>
  </div>

  <form id="account-form" class="dialog-body" novalidate :class="{ 'is-submitting': saving }" @submit.prevent="submit">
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
  </form>

  <div class="dialog-foot">
    <button type="button" class="link-button danger" m-if="retirable" @click="retire()">{{ retireLabel }}</button>
    <div class="spacer"></div>
    <button type="button" class="btn" @click="close()">Cancel</button>
    <button type="submit" class="btn primary" form="account-form" :disabled="saving">{{ saving ? "Saving…" : editing ? "Save" : "Add account" }}</button>
  </div>
</dialog>
`,
});
