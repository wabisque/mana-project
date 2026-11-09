/*
 * Credit this invoice (I1), at /sales/invoices/{id}/credit
 * ("sales.invoices.credit"), or credit a bill — a supplier's credit note — at
 * /purchases/bills/{id}/credit ("purchases.bills.credit"), the route's meta
 * saying which, inside AppLayout, for anyone who records (I12).
 *
 * The day (today to start with), for a supplier's the number on their credit
 * note, and why it's credited, printed on it; then each of the document's
 * lines — its description, price and tax rate, how many it was for and how
 * many are credited already — with how many to credit now (none to start
 * with, no more than are left) and what that comes to. What the credit adds
 * up to before tax, the tax by rate and the total update as it's typed, at the
 * document's own prices and tax (before tax or including it, as it is), with
 * what's then left owed on it; a credit beyond that stays with the contact.
 *
 * Issue credit note puts it in the books at once — ours numbered CN-0001…
 * (I8), a supplier's under their number; the document's page opens, listing
 * it. The API's answers about a field show on it, those about the lines under
 * them, anything else as a toast. Cancel and the back link go to the
 * document. Leaving with unsaved changes asks first (S4). A draft, a voided
 * one, or one with everything credited says why there's nothing to credit
 * instead.
 */
import { computed, defineComponent, reactive, ref, resource, useRoute, useRouter, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import { useUnsavedChanges } from "@/composables/unsaved";
import { DOCUMENT_TERMS, invoiceTotals, kindOf } from "@/shared/invoices";
import { useAccounts } from "@/stores/accounts";
import { useTaxRates } from "@/stores/taxRates";
import { useToasts } from "@/stores/toasts";
import { amountText, fullDate, money, quantityText } from "@/utilities/format";

type CreditField = "date" | "number" | "reason" | "lines";

const CREDIT_FIELDS: readonly CreditField[] = ["date", "number", "reason", "lines"];

function isCreditField(field: string | null): field is CreditField {
  return CREDIT_FIELDS.some(one => one == field);
}

// A quantity as typed: 0 or more, to at most three places ("2.5", "1,000"); null if it isn't one.
function quantityOf(text: string) {
  const cleaned = text.replace(/[\s,]/g, "");

  return /^\d+(\.\d{1,3})?$/.test(cleaned) ? Number(cleaned) : null;
}

export default defineComponent({
  name: "CreditNoteForm",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const accountsStore = useAccounts();
    const taxRatesStore = useTaxRates();
    const toastStore = useToasts();

    const kind = computed(() => kindOf(route.meta));
    const terms = computed(() => DOCUMENT_TERMS[kind.value]);
    const invoiceId = computed(() => Number(route.params.id));
    const setup = resource(() => api.entrySetup());
    const detail = resource(() => kind.value == "bill" ? api.bill(invoiceId.value) : api.invoice(invoiceId.value));

    // The form as typed: a supplier's number for their credit note, and how many of each line to credit, by
    // its place on the document.
    const form = reactive<{ date: string; number: string; reason: string; quantities: string[] }>({ date: "", number: "", reason: "", quantities: [] });
    const errors = reactive<Partial<Record<CreditField, string>>>({});
    const saving = ref(false);
    const saved = ref(false);
    const baseline = ref<string | null>(null);

    useUnsavedChanges(() => !saved.value && baseline.value != null && JSON.stringify(form) != baseline.value);

    const currency = computed(() => setup.data?.currency ?? "GHS");
    const invoice = computed(() => detail.data ?? null);
    const number = computed(() => invoice.value?.number ?? "");
    const ready = computed(() => setup.data != null && taxRatesStore.list.data != null && detail.data != null);

    // How much of each line is left to credit.
    const left = computed(() => (invoice.value?.lines ?? []).map((line, index) => Math.round((line.quantity - (invoice.value?.credited[index] ?? 0)) * 1000) / 1000));

    // Why there's nothing to credit, if there isn't.
    const nothing = computed(() => {
      const current = invoice.value;

      if(!current)
        return null;

      if(current.status == "draft")
        return kind.value == "bill" ? "This bill is a draft: enter it before crediting it." : "This invoice is a draft: issue it before crediting it.";

      if(current.status == "void")
        return `${current.number} is void, so there's nothing to credit.`;

      if(left.value.every(quantity => quantity <= 0))
        return `Everything on ${current.number} is credited already.`;

      return null;
    });

    // Once it's in: today, no reason, nothing credited.
    watch(ready, isReady => {
      if(!isReady || !setup.data || !invoice.value)
        return;

      form.date = setup.data.today;
      form.number = "";
      form.reason = "";
      form.quantities = invoice.value.lines.map(() => "0");
      baseline.value = JSON.stringify(form);
    }, { immediate: true });

    // Each line: what it is, how many were invoiced and credited, how many are being credited (null if it
    // can't be read), what that comes to, and what's wrong with it.
    const rows = computed(() => (invoice.value?.lines ?? []).map((line, index) => {
      const typed = form.quantities[index] ?? "";
      const quantity = typed.trim() ? quantityOf(typed) : 0;
      const remaining = left.value[index] ?? 0;
      const error = quantity === null
        ? "Enter a quantity of 0 or more, to at most three places."
        : quantity > remaining ? (remaining == 0 ? "It's all credited already." : `Only ${quantityText(remaining)} left to credit.`) : null;

      return {
        key: index,
        index,
        description: line.description,
        detail: `${amountText(line.price, currency.value)} each · ${taxRatesStore.find(line.taxRateId)?.name ?? ""}`,
        invoiced: quantityText(line.quantity),
        credited: (invoice.value?.credited[index] ?? 0) > 0 ? `${quantityText(invoice.value?.credited[index] ?? 0)} credited` : "",
        done: remaining <= 0,
        quantity,
        amount: quantity !== null ? amountText(Math.round(quantity * line.price), currency.value) : "",
        error,
      };
    }));

    // What the credit adds up to, and what's left owed on the invoice after it.
    const totals = computed(() => {
      const current = invoice.value;
      const lines = (current?.lines ?? []).flatMap((line, index) => {
        // A line with a mistake in it counts for nothing until it's put right.
        const row = rows.value[index];
        const quantity = row && !row.error ? row.quantity ?? 0 : 0;

        return quantity ? [{ quantity, price: line.price, taxRateId: line.taxRateId }] : [];
      });
      const inclusive = current?.pricesIncludeTax ?? false;
      const figures = invoiceTotals(lines, taxRatesStore.list.data ?? [], inclusive);
      const owedAfter = (current?.owed ?? 0) - figures.total;

      return {
        value: figures.total,
        net: money(figures.net, currency.value),
        netLabel: inclusive ? "Of which before tax" : "Before tax",
        taxes: figures.taxes.map(tax => ({ key: tax.taxRateId, name: inclusive ? `Of which ${tax.name}` : tax.name, amount: money(tax.amount, currency.value) })),
        total: money(figures.total, currency.value),
        owed: money(current?.owed ?? 0, currency.value),
        owedAfter: money(Math.max(owedAfter, 0), currency.value),
        beyond: owedAfter < 0 ? money(-owedAfter, currency.value) : null,
      };
    });

    const lockDate = computed(() => setup.data?.lockDate ?? null);
    const dateLocked = computed(() => lockDate.value != null && form.date != "" && form.date <= lockDate.value);
    const lock = computed(() => lockDate.value ? fullDate(lockDate.value) : "");
    const back = computed(() => ({ name: terms.value.routes.show, params: { id: invoiceId.value } }));

    async function submit() {
      for(const field of CREDIT_FIELDS)
        errors[field] = undefined;

      errors.date = form.date ? undefined : "Enter the credit note's date.";
      errors.number = kind.value == "bill" && !form.number.trim() ? "Enter the supplier's number for the credit note." : undefined;
      errors.reason = form.reason.trim() ? undefined : "Say why it's credited.";
      errors.lines = !rows.value.some(row => row.error) && !rows.value.some(row => row.quantity) ? "Credit at least one line." : undefined;

      if(errors.date || errors.number || errors.reason || errors.lines || rows.value.some(row => row.error) || saving.value)
        return;

      const input = { date: form.date, reason: form.reason, lines: rows.value.map(row => ({ line: row.index, quantity: row.quantity ?? 0 })) };

      saving.value = true;

      try {
        if(kind.value == "bill")
          await api.createSupplierCreditNote(invoiceId.value, { ...input, number: form.number });
        else
          await api.createCreditNote(invoiceId.value, input);

        saved.value = true;
        accountsStore.chart.reload();
        taxRatesStore.list.reload();
        void router.push(back.value);
      } catch(error) {
        if(error instanceof ApiError && isCreditField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't issue the credit note", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    return {
      back,
      dateLocked,
      detail,
      errors,
      form,
      invoice,
      kind,
      lock,
      nothing,
      number,
      ready,
      rows,
      saving,
      setup,
      submit,
      terms,
      totals,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="back">← {{ number || terms.Noun }}</RouterLink>
<div class="page-head"><h1>Credit {{ number || "a " + terms.noun }}</h1></div>

<div class="alert" role="alert" m-if="setup.error || detail.error">
  We couldn't load what this page needs.
  <button type="button" class="link-button" @click="setup.reload(); detail.reload()">Try again</button>.
</div>

<div class="card empty" m-else-if="detail.data === null">
  There's no {{ terms.noun }} here. <RouterLink :to="{ name: terms.routes.index }">See your {{ terms.nouns }}</RouterLink>
</div>

<div class="card empty" m-else-if="nothing">
  {{ nothing }} <RouterLink :to="back">Back to the {{ terms.noun }}</RouterLink>
</div>

<form class="card credit-form" novalidate m-else-if="ready" :class="{ 'is-submitting': saving }" @submit.prevent="submit">
  <div class="form-grid" :class="{ bill: kind == 'bill' }">
    <div class="field">
      <label for="credit-date">Date</label>
      <input type="date" id="credit-date" aria-describedby="credit-date-note credit-date-error" :aria-invalid="!!errors.date" m-model="form.date">
      <p class="hint lock-note" id="credit-date-note" m-if="dateLocked">Locked: choose a day after {{ lock }}.</p>
      <p class="error" id="credit-date-error" m-if="errors.date">{{ errors.date }}</p>
    </div>
    <div class="field" m-if="kind == 'bill'">
      <label for="credit-number">Supplier's number</label>
      <input type="text" id="credit-number" autocomplete="off" placeholder="As on their credit note" aria-describedby="credit-number-error" :aria-invalid="!!errors.number" m-model="form.number">
      <p class="error" id="credit-number-error" m-if="errors.number">{{ errors.number }}</p>
    </div>
    <div class="field">
      <label for="credit-reason">Reason <span class="optional">(printed on it)</span></label>
      <input type="text" id="credit-reason" autocomplete="off" placeholder="e.g. 2 bags returned damaged" aria-describedby="credit-reason-error" :aria-invalid="!!errors.reason" m-model="form.reason">
      <p class="error" id="credit-reason-error" m-if="errors.reason">{{ errors.reason }}</p>
    </div>
  </div>

  <div class="credit-lines" role="group" aria-label="Lines" aria-describedby="credit-lines-error">
    <div class="credit-line head" aria-hidden="true">
      <span>From the {{ terms.noun }}</span><span class="num">{{ kind == 'bill' ? "Billed" : "Invoiced" }}</span><span class="num">Credit qty</span><span class="num">Credit</span>
    </div>
    <div class="credit-line" m-for="row in rows" :key="row.key">
      <span class="what">{{ row.description }} <span class="muted">· {{ row.detail }}</span><span class="credited" m-if="row.credited"> · {{ row.credited }}</span></span>
      <span class="num invoiced"><span class="sr-only on-phone">{{ kind == 'bill' ? "Billed" : "Invoiced" }} </span>{{ row.invoiced }}</span>
      <span class="credit-qty">
        <label class="sr-only" :for="'credit-' + row.index">Credit quantity: {{ row.description }}</label>
        <input type="text" class="amount" inputmode="decimal" autocomplete="off" :id="'credit-' + row.index" :disabled="row.done" :aria-invalid="!!row.error" :aria-describedby="row.error ? 'credit-' + row.index + '-error' : null" m-model="form.quantities[row.index]">
      </span>
      <span class="num">{{ row.amount }}</span>
      <p class="error line-error" :id="'credit-' + row.index + '-error'" m-if="row.error">{{ row.error }}</p>
    </div>
  </div>
  <p class="error" id="credit-lines-error" m-if="errors.lines">{{ errors.lines }}</p>

  <table class="totals" aria-label="What the credit adds up to">
    <tbody>
      <tr><th scope="row">{{ totals.netLabel }}</th><td class="num">{{ totals.net }}</td></tr>
      <tr m-for="tax in totals.taxes" :key="tax.key"><th scope="row">{{ tax.name }}</th><td class="num">{{ tax.amount }}</td></tr>
      <tr class="total"><th scope="row">Credit</th><td class="num">{{ totals.total }}</td></tr>
    </tbody>
  </table>

  <p class="notice credit-owed" role="note">
    {{ number }} then has <b>{{ totals.owedAfter }}</b> owed on it ({{ totals.owed }} less {{ totals.total }}).
    <Template m-if="totals.beyond">The {{ totals.beyond }} beyond that stays with {{ invoice.contactName }} and settles their next {{ terms.nouns }} first.</Template>
    <Template m-else>A credit beyond what's owed stays with {{ invoice.contactName }} and settles their next {{ terms.nouns }} first.</Template>
  </p>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="saving">{{ saving ? "Issuing…" : "Issue credit note" }}</button>
    <RouterLink class="btn" :to="back">Cancel</RouterLink>
  </div>
  <p class="hint" m-if="kind == 'bill'">It keeps the supplier's number and is in the books once issued; it can be voided later.</p>
  <p class="hint" m-else>It's numbered from Books (the next CN- number) and in the books once issued; it can be voided later.</p>
</form>

<div class="card" aria-busy="true" :aria-label="'Loading the ' + terms.noun" m-else>
  <span class="skeleton" style="width: 100%; height: 40px"></span>
  <span class="skeleton" style="width: 100%; height: 160px; margin-top: 16px"></span>
</div>
`,
});
