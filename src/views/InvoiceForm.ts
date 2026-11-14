/*
 * The invoice form (I2, I3, I6), and the bill form (I1), the route's meta
 * saying which: New invoice at /sales/invoices/new ("sales.invoices.create")
 * and Edit at /sales/invoices/{id}/edit ("sales.invoices.edit"); New bill and
 * Edit at /purchases/bills/new and /purchases/bills/{id}/edit
 * ("purchases.bills.create", "purchases.bills.edit"); for a draft or one in
 * the books, inside AppLayout, for anyone who records (I12).
 *
 * The customer (the contact picker, customers only) or supplier (suppliers
 * only), and for a bill the supplier's own number (I8); the date (today to
 * start with) and the due date — the date plus the contact's terms until it's
 * changed (K4); whether the prices are before tax or include it; one or more
 * lines, each its description, its account (the account picker, C16: income
 * on an invoice, expense or asset on a bill), quantity, price and tax rate
 * (the default to start with), with its amount as typed; and an invoice's
 * notes, printed on it. What the lines add up to before tax, the tax by rate
 * and the total update as they're typed. A line can be removed down to one; a
 * line left wholly empty is ignored.
 *
 * Issue invoice (or Enter bill) saves it and puts it in the books (an invoice
 * numbered, I5); Save as draft keeps it out of the books (an invoice with no
 * number, I8). Saving checks the contact, the dates and every line; the API's
 * answers about a field show on it, those about the lines under them,
 * anything else as a toast. If issuing (or entering) is refused once it's
 * saved (a date in the locked period, S7), the draft stays saved: its page
 * opens with the toast. Cancel and the back link go where the form was opened
 * from. Leaving with unsaved changes asks first (S4).
 *
 * One in the books is edited while nothing's paid on it (I6): Save changes
 * rewrites its entry, which the form says. Once something's paid on it, it
 * has a credit note, it's void, or it's in the locked period (S7), the page
 * says why it can't be changed instead.
 */
import { computed, defineComponent, reactive, ref, resource, useRoute, useRouter, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import type { Invoice, InvoiceInput } from "@/api/stub";
import AccountPicker from "@/components/AccountPicker.mana";
import ContactPicker from "@/components/ContactPicker.mana";
import { useUnsavedChanges } from "@/composables/unsaved";
import { DOCUMENT_TERMS, invoiceTotals, kindOf } from "@/shared/invoices";
import { useAccounts } from "@/stores/accounts";
import { useContacts } from "@/stores/contacts";
import { useTaxRates } from "@/stores/taxRates";
import { useToasts } from "@/stores/toasts";
import { addDays, amountText, fullDate, money, parseAmount, quantityText } from "@/utilities/format";

// A line as typed: its quantity and price as text, its account and tax rate as chosen.
interface FormLine {
  key: number;
  description: string;
  accountId: number | undefined;
  quantity: string;
  price: string;
  taxRateId: number;
}

// The form as typed: `due` is the due date typed, "" while it follows the contact's terms; `number` is a
// bill's supplier's number.
interface InvoiceFormState {
  contactId: number | undefined;
  number: string;
  date: string;
  due: string;
  amounts: string;
  notes: string;
  lines: FormLine[];
}

type InvoiceField = "contactId" | "number" | "date" | "dueDate" | "lines" | "notes";

const INVOICE_FIELDS: readonly InvoiceField[] = ["contactId", "number", "date", "dueDate", "lines", "notes"];

function isInvoiceField(field: string | null): field is InvoiceField {
  return INVOICE_FIELDS.some(one => one == field);
}

type LineField = "description" | "account" | "quantity" | "price";

// What a line's field says when it's wrong; its account's, by the accounts it can be.
const LINE_ERRORS: Record<LineField, string> = {
  description: "Describe what it's for.",
  account: "Choose an account.",
  quantity: "Enter a quantity above 0, to at most three places.",
  price: "Enter a price like 1,250.50.",
};

// A quantity as typed: more than 0, to at most three places ("2.5", "1,000"); null if it isn't one.
function quantityOf(text: string) {
  const cleaned = text.replace(/[\s,]/g, "");

  return /^\d+(\.\d{1,3})?$/.test(cleaned) && Number(cleaned) > 0 ? Number(cleaned) : null;
}

// A price as typed, in minor units: 0 or more ("1,250.50", "0"); null if it isn't one.
function priceOf(text: string, currency: string) {
  return /^[\s0,]*(\.0*)?$/.test(text) && /0/.test(text) ? 0 : parseAmount(text, currency);
}

export default defineComponent({
  name: "InvoiceForm",
  components: {
    AccountPicker,
    ContactPicker,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const accountsStore = useAccounts();
    const contactsStore = useContacts();
    const taxRatesStore = useTaxRates();
    const toastStore = useToasts();

    const kind = computed(() => kindOf(route.meta));
    const terms = computed(() => DOCUMENT_TERMS[kind.value]);
    const invoiceId = computed(() => route.params.id === undefined ? null : Number(route.params.id));
    const editing = computed(() => invoiceId.value != null);
    const setup = resource(() => api.entrySetup());
    const existing = resource(() => invoiceId.value == null ? null : kind.value == "bill" ? api.bill(invoiceId.value) : api.invoice(invoiceId.value));

    // The page is kept from one document to another (Edit, then New invoice): the lock date may have moved since.
    watch([invoiceId, kind], () => setup.reload());

    const rates = computed(() => taxRatesStore.list.data ?? []);
    const defaultRate = computed(() => rates.value.find(rate => rate.isDefault)?.id ?? rates.value[0]?.id ?? 0);
    // The rates a line can choose: those not archived, and any it already has.
    const choices = computed(() => rates.value.filter(rate => !rate.archived || form.lines.some(line => line.taxRateId == rate.id)));

    let nextKey = 1;
    const blank = (): FormLine => ({ key: nextKey++, description: "", accountId: undefined, quantity: "1", price: "", taxRateId: defaultRate.value });

    const form = reactive<InvoiceFormState>({ contactId: undefined, number: "", date: "", due: "", amounts: "before", notes: "", lines: [blank()] });
    const errors = reactive<Partial<Record<InvoiceField, string>>>({});
    const attempted = ref(false);
    const saving = ref(false);
    // The form as it was filled in, and whether it's been saved since: unsaved changes ask before leaving.
    const baseline = ref<string | null>(null);
    const saved = ref(false);

    const snapshot = () => JSON.stringify({ ...form, lines: form.lines.map(({ description, accountId, quantity, price, taxRateId }) => ({ description, accountId, quantity, price, taxRateId })) });

    useUnsavedChanges(() => !saved.value && baseline.value != null && snapshot() != baseline.value);

    const currency = computed(() => setup.data?.currency ?? "GHS");
    const ready = computed(() => setup.data != null && accountsStore.chart.data != null && taxRatesStore.list.data != null && (!editing.value || existing.data !== undefined));
    const missing = computed(() => editing.value && existing.data === null);
    // One in the books being edited (I6), and why it can't be, if it can't.
    const issued = computed(() => editing.value && existing.data != null && existing.data.status != "draft");
    const unchangeable = computed(() => {
      const invoice = existing.data;
      const lockDate = setup.data?.lockDate ?? null;

      if(!issued.value || !invoice)
        return null;

      if(invoice.status == "void")
        return `${invoice.number} is void, so it can't be changed.`;

      if(invoice.credits.length)
        return `${invoice.number} has a credit note, so it can't be changed.`;

      if(invoice.owed < invoice.total)
        return `Something's paid on ${invoice.number}, so it can't be changed.`;

      if(lockDate != null && invoice.date <= lockDate)
        return `The books are locked up to ${fullDate(lockDate)}, so ${invoice.number} can't be changed.`;

      return null;
    });

    // Once everything's in (and again for another document): the draft's values, or a new one's.
    watch([ready, invoiceId, kind], ([isReady]) => {
      const start = setup.data;

      if(!isReady || !start)
        return;

      // A new invoice after an edit (the same page, kept) mustn't take the last one's values.
      const draft = editing.value ? existing.data ?? null : null;

      attempted.value = false;
      saved.value = false;

      for(const field of INVOICE_FIELDS)
        errors[field] = undefined;

      if(!draft) {
        form.contactId = undefined;
        form.number = "";
        form.date = start.today;
        form.due = "";
        form.amounts = "before";
        form.notes = "";
        form.lines = [blank()];
      } else {
        form.contactId = draft.contactId;
        form.number = kind.value == "bill" ? draft.number ?? "" : "";
        form.date = draft.date;
        form.due = draft.dueDate;
        form.amounts = draft.pricesIncludeTax ? "including" : "before";
        form.notes = draft.notes;
        form.lines = draft.lines.map(line => ({ key: nextKey++, description: line.description, accountId: line.accountId, quantity: quantityText(line.quantity).replace(/,/g, ""), price: amountText(line.price, currency.value), taxRateId: line.taxRateId }));
      }

      baseline.value = snapshot();
    }, { immediate: true });

    // The customer chosen, and the due date: typed, or the date plus their terms.
    const customer = computed(() => contactsStore.find(form.contactId ?? null));
    const dueDate = computed(() => form.due || (customer.value && form.date ? addDays(form.date, customer.value.terms) : ""));
    const dueHint = computed(() => !form.due && customer.value ? `From ${customer.value.name}${customer.value.name.endsWith("s") ? "'" : "'s"} terms: ${customer.value.terms} days.` : "");
    const inclusive = computed(() => form.amounts == "including");

    // Each line read: whether it's wholly empty (and so ignored), its quantity and price (null if they can't
    // be read), its amount as typed, and what's wrong with it.
    const lines = computed(() => form.lines.map(line => {
      const empty = !line.description.trim() && line.accountId == null && !line.price.trim();
      const quantity = line.quantity.trim() ? quantityOf(line.quantity) : null;
      const price = line.price.trim() ? priceOf(line.price, currency.value) : null;
      // The field it's about, and what's wrong with it.
      let bad: LineField | null = null;

      if(line.quantity.trim() && quantity === null)
        bad = "quantity";
      else if(line.price.trim() && price === null)
        bad = "price";
      else if(attempted.value && !empty && !line.description.trim())
        bad = "description";
      else if(attempted.value && !empty && line.accountId == null)
        bad = "account";
      else if(attempted.value && !empty && quantity === null)
        bad = "quantity";
      else if(attempted.value && !empty && price === null)
        bad = "price";

      const amount = quantity !== null && price !== null ? Math.round(quantity * price) : null;

      const error = bad == "account" ? `Choose ${kind.value == "bill" ? "an expense or asset account" : "an income account"}.` : bad ? LINE_ERRORS[bad] : null;

      return { line, empty, quantity, price, amount: amount === null ? "" : amountText(amount, currency.value), bad, error };
    }));

    // What the lines add up to, as typed.
    const totals = computed(() => {
      const read = lines.value.filter(one => !one.empty && one.quantity !== null && one.price !== null).map(one => ({ quantity: one.quantity ?? 0, price: one.price ?? 0, taxRateId: one.line.taxRateId }));
      const figures = invoiceTotals(read, rates.value, inclusive.value);

      return {
        value: figures.total,
        net: money(figures.net, currency.value),
        netLabel: inclusive.value ? "Of which before tax" : "Before tax",
        taxes: figures.taxes.map(tax => ({ key: tax.taxRateId, name: inclusive.value ? `Of which ${tax.name}` : tax.name, amount: money(tax.amount, currency.value) })),
        total: money(figures.total, currency.value),
      };
    });

    const future = computed(() => setup.data != null && form.date > setup.data.today);
    const lockDate = computed(() => setup.data?.lockDate ?? null);
    const lock = computed(() => lockDate.value ? fullDate(lockDate.value) : "");
    const dateLocked = computed(() => lockDate.value != null && form.date != "" && form.date <= lockDate.value);
    const back = computed(() => invoiceId.value != null ? { name: terms.value.routes.show, params: { id: invoiceId.value } } : { name: terms.value.routes.index });
    const number = computed(() => existing.data?.number ?? "");
    const backLabel = computed(() => issued.value ? `← ${number.value}` : editing.value ? `← Draft ${terms.value.noun}` : `← ${terms.value.Nouns}`);
    const title = computed(() => issued.value ? `Edit ${number.value}` : editing.value ? `Edit draft ${terms.value.noun}` : `New ${terms.value.noun}`);

    function addLine() {
      form.lines.push(blank());
    }

    function removeLine(key: number) {
      if(form.lines.length > 1)
        form.lines = form.lines.filter(line => line.key != key);
    }

    // Leaving a price: written out tidily, if it can be read.
    function tidy(line: FormLine) {
      const price = line.price.trim() ? priceOf(line.price, currency.value) : null;

      if(price !== null)
        line.price = amountText(price, currency.value);
    }

    // Saves it, and issues (or enters) it if asked: to its page once done.
    async function submit(issue: boolean) {
      attempted.value = true;

      for(const field of INVOICE_FIELDS)
        errors[field] = undefined;

      const bill = kind.value == "bill";
      const { noun, Nouns, party } = terms.value;
      const filled = lines.value.filter(one => !one.empty);
      const start = setup.data?.booksStart;

      errors.contactId = form.contactId == null ? `Choose a ${party}.` : undefined;
      errors.number = bill && !form.number.trim() ? "Enter the supplier's number for the bill." : undefined;
      errors.date = !form.date ? `Enter the ${noun}'s date.` : start && form.date < start ? `${Nouns} can't be dated before your books start.` : undefined;
      errors.dueDate = !dueDate.value || dueDate.value < form.date ? `Enter a due date on or after the ${noun}'s date.` : undefined;
      errors.lines = !filled.length ? `${bill ? "A" : "An"} ${noun} needs a line.` : totals.value.value <= 0 && filled.every(one => !one.error) ? `The ${noun} adds up to nothing: give a line a price.` : undefined;

      if(errors.contactId || errors.number || errors.date || errors.dueDate || errors.lines || lines.value.some(one => one.error) || saving.value)
        return;

      const input: InvoiceInput = {
        contactId: form.contactId ?? 0,
        date: form.date,
        dueDate: dueDate.value,
        pricesIncludeTax: inclusive.value,
        lines: filled.map(({ line, quantity, price }) => ({ description: line.description, accountId: line.accountId ?? 0, quantity: quantity ?? 0, price: price ?? 0, taxRateId: line.taxRateId })),
        notes: bill ? "" : form.notes,
      };
      const id = invoiceId.value;

      saving.value = true;

      let draft: Invoice | null = null;

      try {
        if(bill)
          draft = id != null ? await api.updateBill(id, { ...input, number: form.number }) : await api.createBill({ ...input, number: form.number });
        else
          draft = id != null ? await api.updateInvoice(id, input) : await api.createInvoice(input);

        if(issue)
          await (bill ? api.enterBill(draft.id) : api.issueInvoice(draft.id));

        saved.value = true;
        contactsStore.list.reload();
        taxRatesStore.list.reload();

        // Its entry changed what the accounts hold.
        if(issue || issued.value)
          accountsStore.chart.reload();

        void router.push({ name: terms.value.routes.show, params: { id: draft.id } });
      } catch(error) {
        if(draft) {
          // Saved, but not put in the books: the draft's page says why, once it's open (a page's toasts go with it).
          saved.value = true;
          await router.push({ name: terms.value.routes.show, params: { id: draft.id } });
          toastStore.error(`Saved as a draft, but couldn't ${bill ? "enter" : "issue"} it`, error instanceof ApiError ? error.message : "Something went wrong. Try again.");
        } else if(error instanceof ApiError && isInvoiceField(error.field)) {
          errors[error.field] = error.message;
        } else {
          toastStore.error(`Couldn't save the ${noun}`, error instanceof ApiError ? error.message : "Something went wrong. Try again.");
        }
      } finally {
        saving.value = false;
      }
    }

    return {
      addLine,
      back,
      backLabel,
      choices,
      dateLocked,
      dueDate,
      dueHint,
      editing,
      errors,
      existing,
      form,
      future,
      issued,
      kind,
      lines,
      lock,
      missing,
      number,
      ready,
      removeLine,
      saving,
      setup,
      submit,
      terms,
      tidy,
      title,
      totals,
      unchangeable,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="back">{{ backLabel }}</RouterLink>
<div class="page-head"><h1>{{ title }}</h1></div>

<div class="alert" role="alert" m-if="setup.error || existing.error">
  We couldn't load what this page needs.
  <button type="button" class="link-button" @click="setup.reload(); existing.reload()">Try again</button>.
</div>

<div class="card empty" m-else-if="missing">
  There's no {{ terms.noun }} here. <RouterLink :to="{ name: terms.routes.index }">See your {{ terms.nouns }}</RouterLink>
</div>

<div class="card empty" m-else-if="unchangeable">
  {{ unchangeable }} <RouterLink :to="back">Back to {{ number }}</RouterLink>
</div>

<form class="card invoice-form" novalidate m-else-if="ready" :class="{ 'is-submitting': saving }" @submit.prevent="submit(!issued)">
  <p class="notice" role="note" m-if="issued">It's {{ terms.issued }}: saving rewrites its entry, {{ number }}, in the books.</p>
  <div class="form-grid" :class="{ bill: kind == 'bill' }">
    <div class="field">
      <label for="invoice-contact">{{ terms.Party }}</label>
      <ContactPicker id="invoice-contact" :kind="terms.party" :placeholder="'Choose a ' + terms.party" :invalid="!!errors.contactId" :describedby="errors.contactId ? 'invoice-contact-error' : null" m-model="form.contactId" />
      <p class="error" id="invoice-contact-error" m-if="errors.contactId">{{ errors.contactId }}</p>
    </div>
    <div class="field" m-if="kind == 'bill'">
      <label for="invoice-number">Supplier's number</label>
      <input type="text" id="invoice-number" autocomplete="off" placeholder="As on their bill" aria-describedby="invoice-number-hint invoice-number-error" :aria-invalid="!!errors.number" m-model="form.number">
      <p class="hint" id="invoice-number-hint">One per bill from this supplier.</p>
      <p class="error" id="invoice-number-error" m-if="errors.number">{{ errors.number }}</p>
    </div>
    <div class="field">
      <label for="invoice-date">Date</label>
      <input type="date" id="invoice-date" aria-describedby="invoice-date-note invoice-date-error" :aria-invalid="!!errors.date" m-model="form.date">
      <p class="hint lock-note" id="invoice-date-note" m-if="dateLocked && issued">Locked: {{ kind == 'bill' ? 'an entered bill' : 'an issued invoice' }} can't be dated on or before {{ lock }}.</p>
      <p class="hint lock-note" id="invoice-date-note" m-else-if="dateLocked">Locked: {{ terms.nouns }} dated on or before {{ lock }} can be saved as drafts, but not {{ terms.issued }}.</p>
      <p class="hint" id="invoice-date-note" m-else-if="future">This date is in the future.</p>
      <p class="error" id="invoice-date-error" m-if="errors.date">{{ errors.date }}</p>
    </div>
    <div class="field">
      <label for="invoice-due">Due date</label>
      <input type="date" id="invoice-due" aria-describedby="invoice-due-hint invoice-due-error" :aria-invalid="!!errors.dueDate" :value="dueDate" @input="form.due = $event.target.value">
      <p class="hint" id="invoice-due-hint" m-if="dueHint">{{ dueHint }}</p>
      <p class="error" id="invoice-due-error" m-if="errors.dueDate">{{ errors.dueDate }}</p>
    </div>
    <fieldset class="kinds amounts-are">
      <legend>Amounts are</legend>
      <label class="check"><input type="radio" name="invoice-amounts" value="before" m-model="form.amounts"> Before tax</label>
      <label class="check"><input type="radio" name="invoice-amounts" value="including" m-model="form.amounts"> Including tax</label>
    </fieldset>
  </div>

  <div class="invoice-form-lines" role="group" aria-label="Lines" aria-describedby="invoice-lines-error">
    <div class="inv-line head" aria-hidden="true">
      <span>Description</span><span>{{ kind == "bill" ? "Expense or asset" : "Account" }}</span><span class="num">Qty</span><span class="num">Price</span><span>Tax</span><span class="num">Amount</span><span></span>
    </div>

    <div class="inv-line" m-for="(line, index) in form.lines" :key="line.key">
      <div class="i-description">
        <label class="sr-only on-phone" :for="'line-' + line.key + '-description'">Description</label>
        <input type="text" autocomplete="off" placeholder="What it's for" :id="'line-' + line.key + '-description'" :aria-invalid="lines[index].bad == 'description'" :aria-describedby="lines[index].error ? 'line-' + line.key + '-error' : null" m-model="line.description">
      </div>
      <div class="i-account">
        <label class="sr-only on-phone" :for="'line-' + line.key + '-account'">Account</label>
        <AccountPicker :id="'line-' + line.key + '-account'" :only="terms.lineTypes" :except="terms.notSubTypes" :placeholder="terms.accountLabel" :invalid="lines[index].bad == 'account'" :describedby="lines[index].error ? 'line-' + line.key + '-error' : null" m-model="line.accountId" />
      </div>
      <div class="i-quantity">
        <label class="sr-only on-phone" :for="'line-' + line.key + '-quantity'">Qty</label>
        <input type="text" class="amount" inputmode="decimal" autocomplete="off" :id="'line-' + line.key + '-quantity'" :aria-invalid="lines[index].bad == 'quantity'" :aria-describedby="lines[index].error ? 'line-' + line.key + '-error' : null" m-model="line.quantity">
      </div>
      <div class="i-price">
        <label class="sr-only on-phone" :for="'line-' + line.key + '-price'">Price</label>
        <input type="text" class="amount" inputmode="decimal" autocomplete="off" :id="'line-' + line.key + '-price'" :aria-invalid="lines[index].bad == 'price'" :aria-describedby="lines[index].error ? 'line-' + line.key + '-error' : null" m-model="line.price" @blur="tidy(line)">
      </div>
      <div class="i-tax">
        <label class="sr-only on-phone" :for="'line-' + line.key + '-tax'">Tax</label>
        <select :id="'line-' + line.key + '-tax'" m-model.number="line.taxRateId">
          <option m-for="rate in choices" :key="rate.id" :value="rate.id">{{ rate.name }}</option>
        </select>
      </div>
      <span class="i-amount num">{{ lines[index].amount }}</span>
      <button type="button" class="remove" :aria-label="'Remove line ' + (index + 1)" :disabled="form.lines.length <= 1" @click="removeLine(line.key)">×</button>
      <p class="error line-error" :id="'line-' + line.key + '-error'" m-if="lines[index].error">{{ lines[index].error }}</p>
    </div>
  </div>

  <button type="button" class="link-button add-line" @click="addLine()">+ Add line</button>
  <p class="error" id="invoice-lines-error" m-if="errors.lines">{{ errors.lines }}</p>

  <table class="totals" aria-label="What it adds up to">
    <tbody>
      <tr><th scope="row">{{ totals.netLabel }}</th><td class="num">{{ totals.net }}</td></tr>
      <tr m-for="tax in totals.taxes" :key="tax.key"><th scope="row">{{ tax.name }}</th><td class="num">{{ tax.amount }}</td></tr>
      <tr class="total"><th scope="row">Total</th><td class="num">{{ totals.total }}</td></tr>
    </tbody>
  </table>

  <div class="field invoice-notes-field" m-if="kind != 'bill'">
    <label for="invoice-notes">Notes <span class="optional">(printed on it)</span></label>
    <textarea id="invoice-notes" m-model="form.notes"></textarea>
  </div>

  <div class="form-foot">
    <Template m-if="issued">
      <button type="submit" class="btn primary" :disabled="saving">{{ saving ? "Saving…" : "Save changes" }}</button>
    </Template>
    <Template m-else>
      <button type="submit" class="btn primary" :disabled="saving">{{ saving ? "Saving…" : terms.issue }}</button>
      <button type="button" class="btn" :disabled="saving" @click="submit(false)">Save as draft</button>
    </Template>
    <RouterLink class="btn" :to="back">Cancel</RouterLink>
  </div>
</form>

<div class="card" aria-busy="true" aria-label="Loading the form" m-else>
  <span class="skeleton" style="width: 100%; height: 40px"></span>
  <span class="skeleton" style="width: 100%; height: 160px; margin-top: 16px"></span>
</div>
`,
});
