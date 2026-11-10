/*
 * The Record payment dialog (I7), over an invoice's or a bill's page:
 * `<PaymentDialog m-model="open" kind="invoice" :invoice-id="id" number="INV-0010" customer="Kumasi Traders" :owed="664980" />`.
 * What's owed on it (by the customer, or to the supplier); the day it was
 * paid (today to start with); the amount (all that's owed, to start with), no
 * more than that; the cash or bank account it went into, or was paid from
 * (those in the base currency, I4) — to start with, the one the latest
 * payment recorded on an invoice (or a bill) used, until another's chosen;
 * and a reference, such as a transfer or MoMo ID.
 * It's a native <dialog> opened through m-model (C15), filled in each time it
 * opens. The API's answer about a field shows on it, anything else as a toast
 * (A4). Once recorded it closes and emits "saved" with the invoice.
 */
import { computed, defineComponent, reactive, ref, resource, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import { DOCUMENT_TERMS } from "@/shared/invoices";
import { useAccounts } from "@/stores/accounts";
import { useToasts } from "@/stores/toasts";
import { amountText, fullDate, money, parseAmount } from "@/utilities/format";

type PaymentField = "date" | "amount" | "accountId" | "reference";

const PAYMENT_FIELDS: readonly PaymentField[] = ["date", "amount", "accountId", "reference"];

function isPaymentField(field: string | null): field is PaymentField {
  return PAYMENT_FIELDS.some(one => one == field);
}

// The form keeps the amount as typed and the account as the select does: "" for none.
interface PaymentForm {
  date: string;
  amount: string;
  account: string;
  reference: string;
}

export default defineComponent({
  name: "PaymentDialog",
  props: {
    modelValue: { type: Boolean, model: true },
    kind: { type: String, required: true },
    invoiceId: { type: Number, required: true },
    number: { type: String, required: true },
    customer: { type: String, required: true },
    owed: { type: Number, required: true },
  },
  emits: ["saved"],
  setup(props, { emit }) {
    const accountsStore = useAccounts();
    const toastStore = useToasts();
    const setup = resource(() => api.entrySetup());
    // The account the latest payment recorded on this kind used, to start on.
    const last = resource(() => api.paymentAccount(props.kind == "bill" ? "bill" : "invoice"));

    const form = reactive<PaymentForm>({ date: "", amount: "", account: "", reference: "" });
    const errors = reactive<Partial<Record<PaymentField, string>>>({});
    const saving = ref(false);
    // Whether an account has been chosen since it opened, so the one to start on no longer moves it.
    let chosen = false;

    const currency = computed(() => setup.data?.currency ?? accountsStore.chart.data?.currency ?? "GHS");
    // Where it can go: the cash and bank accounts in the base currency, not archived.
    const accounts = computed(() => (accountsStore.chart.data?.accounts ?? []).filter(account => account.subType == "Cash and bank" && account.currency == currency.value && !account.archived));
    const owes = computed(() => money(props.owed, currency.value));
    const terms = computed(() => DOCUMENT_TERMS[props.kind == "bill" ? "bill" : "invoice"]);
    const lock = computed(() => setup.data?.lockDate ? fullDate(setup.data.lockDate) : "");
    const dateLocked = computed(() => setup.data?.lockDate != null && form.date != "" && form.date <= setup.data.lockDate);

    // The account to start on: the last one used, while it's still one a payment can use, or the first.
    function startingAccount() {
      return String((accounts.value.find(account => account.id == last.data) ?? accounts.value[0])?.id ?? "");
    }

    // Each time it opens: today, all that's owed, the account to start on, no reference. The last account
    // used is asked afresh, since a payment may have been recorded since.
    watch(() => props.modelValue, open => {
      if(!open)
        return;

      form.date = setup.data?.today ?? "";
      form.amount = amountText(props.owed, currency.value);
      form.account = startingAccount();
      form.reference = "";
      chosen = false;
      last.reload();

      for(const field of PAYMENT_FIELDS)
        errors[field] = undefined;
    }, { immediate: true });

    // The lock date and today may come after it's first opened.
    watch(() => setup.data, start => {
      if(start && props.modelValue && !form.date)
        form.date = start.today;
    });

    // So may the last account used, and the chart.
    watch(() => [last.data, accounts.value], () => {
      if(props.modelValue && !chosen)
        form.account = startingAccount();
    });

    function choose() {
      chosen = true;
    }

    function close() {
      props.modelValue = false;
    }

    // Leaving the amount: written out tidily, if it can be read.
    function tidy() {
      const amount = parseAmount(form.amount, currency.value);

      if(amount !== null)
        form.amount = amountText(amount, currency.value);
    }

    async function save() {
      const amount = parseAmount(form.amount, currency.value);

      for(const field of PAYMENT_FIELDS)
        errors[field] = undefined;

      errors.date = form.date ? undefined : "Enter the day it was paid.";
      errors.amount = amount === null ? "Enter an amount like 1,250.50." : amount > props.owed ? `Only ${owes.value} is owed on ${props.number}.` : undefined;
      errors.accountId = form.account ? undefined : `Choose the cash or bank account it ${props.kind == "bill" ? "was paid from" : "went into"}.`;

      if(errors.date || errors.amount || errors.accountId || amount === null || saving.value)
        return;

      saving.value = true;

      try {
        const invoice = await api.recordPayment(props.invoiceId, { date: form.date, amount, accountId: Number(form.account), reference: form.reference });

        accountsStore.chart.reload();
        close();
        emit("saved", invoice);
      } catch(error) {
        if(error instanceof ApiError && isPaymentField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't record the payment", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    return {
      accounts,
      choose,
      close,
      currency,
      dateLocked,
      errors,
      form,
      lock,
      owes,
      save,
      saving,
      terms,
      tidy,
    };
  },
  template: /* HTML */ `
<dialog class="dialog" aria-labelledby="payment-title" m-model="modelValue">
  <form novalidate :class="{ 'is-submitting': saving }" @submit.prevent="save">
    <div class="dialog-head">
      <h2 id="payment-title">Record a payment on {{ number }}</h2>
      <button type="button" class="close" aria-label="Close" @click="close()">×</button>
    </div>

    <div class="dialog-body">
      <p m-if="kind == 'bill'">You owe {{ customer }} <b>{{ owes }}</b> on this bill.</p>
      <p m-else>{{ customer }} owes <b>{{ owes }}</b> on this invoice.</p>

      <div class="field-row">
        <div class="field">
          <label for="payment-date">Date</label>
          <input id="payment-date" type="date" aria-describedby="payment-date-note payment-date-error" :aria-invalid="!!errors.date" m-model="form.date">
          <p class="hint lock-note" id="payment-date-note" m-if="dateLocked">Locked: choose a day after {{ lock }}.</p>
          <p class="error" id="payment-date-error" m-if="errors.date">{{ errors.date }}</p>
        </div>
        <div class="field">
          <label for="payment-amount">Amount ({{ currency }})</label>
          <input id="payment-amount" type="text" class="amount" inputmode="decimal" autocomplete="off" aria-describedby="payment-amount-error" :aria-invalid="!!errors.amount" m-model="form.amount" @blur="tidy()">
          <p class="error" id="payment-amount-error" m-if="errors.amount">{{ errors.amount }}</p>
        </div>
      </div>

      <div class="field">
        <label for="payment-account">{{ terms.paidLabel }}</label>
        <select id="payment-account" aria-describedby="payment-account-hint payment-account-error" :aria-invalid="!!errors.accountId" m-model="form.account" @change="choose()">
          <option m-for="account in accounts" :key="account.id" :value="String(account.id)">{{ account.code }} · {{ account.name }}</option>
        </select>
        <p class="hint" id="payment-account-hint">Your cash and bank accounts in {{ currency }}.</p>
        <p class="error" id="payment-account-error" m-if="errors.accountId">{{ errors.accountId }}</p>
      </div>

      <div class="field">
        <label for="payment-reference">Reference <span class="optional">(optional)</span></label>
        <input id="payment-reference" type="text" autocomplete="off" placeholder="e.g. a transfer or MoMo ID" aria-describedby="payment-reference-error" :aria-invalid="!!errors.reference" m-model="form.reference">
        <p class="error" id="payment-reference-error" m-if="errors.reference">{{ errors.reference }}</p>
      </div>
    </div>

    <div class="dialog-foot">
      <div class="spacer"></div>
      <button type="button" class="btn" @click="close()">Cancel</button>
      <button type="submit" class="btn primary" :disabled="saving">{{ saving ? "Recording…" : "Record payment" }}</button>
    </div>
  </form>
</dialog>
`,
});
