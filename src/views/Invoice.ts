/*
 * One invoice's page, at /sales/invoices/{id} ("sales.invoices.show"), or one
 * bill's, at /purchases/bills/{id} ("purchases.bills.show"), the route's meta
 * saying which (I1), inside AppLayout (I5–I7): its number (a draft invoice
 * has none yet; a bill has the supplier's) and status; the customer or
 * supplier, linking to their page, when it was issued or entered and by
 * whom, and when it's due. Then it as it reads: its lines — description,
 * account, quantity, price, tax rate and amount — and what they add up to
 * before tax, the tax by rate and the total, with what's been paid and what's
 * still owed (the contact's payments settle their oldest first, I7); its
 * notes. Beside it, where it is in the books: its entry (I5), linking to it in
 * Transactions, with what it put on each account — or, for a draft, that it's
 * in the books only once issued (or entered); and its history.
 * A draft can be issued (an invoice, numbering it) or entered (a bill), which
 * makes its entry, edited (the invoice form), or deleted, confirmed first; by
 * anyone who records (I12). Once in the books, its payments (I7) are listed
 * beside it — when, into or from which account, their entry and reference —
 * and while something's owed, Record payment opens PaymentDialog; a payment
 * can be removed, confirmed first, taking its entry out; its credit notes
 * (I1) are listed with them, and while any of its lines is left to credit,
 * Credit this invoice (or bill) opens the credit form. While nothing's paid or
 * credited on it and it isn't in the locked period (S7), it can be edited
 * (the invoice form, rewriting its entry) or voided, confirmed first (I6);
 * otherwise a note says why not. A voided one says when and by whom, and that
 * its entry is out of the books.
 * An invoice in the books, and not void, goes to its customer (I9, I10):
 * Download PDF writes it as a PDF (src/exports/printedPdf.ts), and Print
 * prints it in the same layout (PrintedSheet), for anyone who can see it;
 * Mark as sent records that it went out, today and by whom, shown in its meta
 * and history, where Mark as not sent undoes it — for anyone who records. A refusal (a lock date, an archived contact)
 * shows as a toast (A4). It loads with resource(), again after a change: a
 * placeholder first, a message with Try again if it can't be loaded, and an id
 * that isn't one says so, with the way back.
 */
import { computed, defineComponent, ref, resource, useRoute, useRouter, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import PaymentDialog from "@/components/PaymentDialog.mana";
import PrintedSheet from "@/components/PrintedSheet.mana";
import { printedPdfOf } from "@/exports/printedPdf";
import { download } from "@/exports/sheet";
import { DOCUMENT_TERMS, INVOICE_STATUSES, kindOf } from "@/shared/invoices";
import { printedInvoice } from "@/shared/printed";
import { useAccounts } from "@/stores/accounts";
import { useConfirm } from "@/stores/confirm";
import { useSession } from "@/stores/session";
import { useTaxRates } from "@/stores/taxRates";
import { useToasts } from "@/stores/toasts";
import { amountText, fullDate, moment, money, quantityText } from "@/utilities/format";

export default defineComponent({
  name: "Invoice",
  components: {
    PaymentDialog,
    PrintedSheet,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const accountsStore = useAccounts();
    const confirmStore = useConfirm();
    const sessionStore = useSession();
    const taxRatesStore = useTaxRates();
    const toastStore = useToasts();
    const busy = ref(false);
    const paying = ref(false);

    const id = computed(() => Number(route.params.id));
    const kind = computed(() => kindOf(route.meta));
    const terms = computed(() => DOCUMENT_TERMS[kind.value]);
    const detail = resource(() => kind.value == "bill" ? api.bill(id.value) : api.invoice(id.value));
    // The lock date (S7): an invoice dated on or before it can't be edited or voided. The page is kept from
    // one invoice to the next, and the lock date may have moved since.
    const setup = resource(() => api.entrySetup());

    watch(id, () => setup.reload());
    // Its entry, once it has one: what it put on each account.
    const entry = resource(() => detail.data?.entryId == null ? null : api.entry(detail.data.entryId));
    // An invoice that can go to its customer: in the books, and not void (I9).
    const sendable = computed(() => detail.data?.kind == "invoice" && detail.data.entryId != null);
    // Who it's from and to, once it can go out.
    const parties = resource(() => detail.data && sendable.value ? api.documentParties(detail.data.contactId) : null);
    // It as it's printed or downloaded.
    const printed = computed(() => detail.data && parties.data && taxRatesStore.list.data ? printedInvoice(detail.data, parties.data, taxRatesStore.list.data) : null);

    // The page, written out.
    const view = computed(() => {
      const invoice = detail.data;
      const currency = sessionStore.organization?.currency ?? "GHS";
      const lockDate = setup.data?.lockDate ?? null;

      if(!invoice)
        return null;

      const voided = invoice.status == "void";
      const draft = invoice.status == "draft";
      const paidOn = !draft && !voided && invoice.owed < invoice.total;
      const locked = !draft && !voided && lockDate != null && invoice.date <= lockDate;
      const words = terms.value;
      const sent = sendable.value ? invoice.sentAt ? ` · sent ${fullDate(invoice.sentAt.slice(0, 10))}` : " · not marked as sent" : "";

      const account = (accountId: number) => {
        const found = accountsStore.find(accountId);

        return found ? `${found.code ?? ""} ${found.name}`.trim() : "";
      };

      return {
        id: invoice.id,
        title: invoice.number ?? `Draft ${words.noun}`,
        number: invoice.number ?? "",
        draft,
        voided,
        // Edit and Void, while nothing's paid on it and it's out of the locked period (I6).
        changeable: !draft && !voided && !paidOn && !locked,
        why: paidOn
          ? `${invoice.credits.length ? "It has a credit note" : invoice.owed == 0 ? "It's paid" : "Something's paid on it"}, so it can no longer be edited or voided.`
          : locked && lockDate ? `The books are locked up to ${fullDate(lockDate)}, so it can't be edited or voided.` : null,
        voidedNote: voided && invoice.voidedAt ? `Voided ${fullDate(invoice.voidedAt.slice(0, 10))}${invoice.voidedBy ? ` by ${invoice.voidedBy}` : ""}. Its entry came out of the books; the number ${invoice.number ?? ""} isn't used again.` : null,
        status: invoice.status,
        statusLabel: INVOICE_STATUSES[invoice.status],
        contactId: invoice.contactId,
        customer: invoice.contactName,
        meta: !draft && invoice.issuedBy
          ? `${words.issued} ${fullDate(invoice.date)} by ${invoice.issuedBy} · due ${fullDate(invoice.dueDate)}${sent}`
          : `saved by ${invoice.createdBy} · not in the books`,
        sendable: sendable.value,
        sent: invoice.sentAt != null,
        date: fullDate(invoice.date),
        due: fullDate(invoice.dueDate),
        amounts: invoice.pricesIncludeTax ? "including tax" : "before tax",
        lines: invoice.lines.map((line, index) => ({
          key: index,
          description: line.description,
          account: account(line.accountId),
          quantity: quantityText(line.quantity),
          price: amountText(line.price, currency),
          tax: taxRatesStore.find(line.taxRateId)?.name ?? "",
          amount: amountText(Math.round(line.quantity * line.price), currency),
        })),
        net: money(invoice.net, currency),
        netLabel: invoice.pricesIncludeTax ? "Of which before tax" : "Before tax",
        taxes: invoice.taxes.map(tax => ({ key: tax.taxRateId, name: invoice.pricesIncludeTax ? `Of which ${tax.name}` : tax.name, amount: money(tax.amount, currency) })),
        total: money(invoice.total, currency),
        paid: invoice.status != "draft" && !voided && invoice.total > invoice.owed ? money(invoice.owed - invoice.total, currency) : null,
        paidLabel: invoice.credits.length ? "Paid and credited" : "Paid",
        owed: invoice.status == "draft" || voided ? null : money(invoice.owed, currency),
        owedAmount: invoice.owed,
        owedText: money(invoice.owed, currency),
        payable: invoice.status != "draft" && !voided && invoice.owed > 0,
        // Credit this invoice, while any of its lines is left to credit (I1).
        creditable: !draft && !voided && invoice.lines.some((line, index) => line.quantity > (invoice.credited[index] ?? 0)),
        credits: invoice.credits.map(credit => ({ key: credit.id, id: credit.id, number: credit.number, what: `${fullDate(credit.date)} · credit note`, amount: amountText(credit.total, currency) })),
        payments: invoice.payments.map(payment => ({
          key: payment.entryId,
          entryId: payment.entryId,
          entryReference: payment.entryReference,
          what: `${fullDate(payment.date)} · ${invoice.kind == "bill" ? "from" : "into"} ${payment.accountName}`,
          reference: payment.reference,
          amount: amountText(payment.amount, currency),
          summary: `${money(payment.amount, currency)} on ${fullDate(payment.date)}`,
        })),
        notes: invoice.notes,
        entryId: invoice.entryId,
        history: [
          { key: "saved", what: `Saved by ${invoice.createdBy}` },
          ...invoice.issuedBy && invoice.issuedAt ? [{ key: "issued", what: `${words.issued == "entered" ? "Entered" : "Issued"} by ${invoice.issuedBy}, ${moment(invoice.issuedAt)}` }] : [],
          ...invoice.sentBy && invoice.sentAt ? [{ key: "sent", what: `Marked as sent by ${invoice.sentBy}, ${moment(invoice.sentAt)}` }] : [],
          ...invoice.changedBy && invoice.changedAt ? [{ key: "changed", what: `Last changed by ${invoice.changedBy}, ${moment(invoice.changedAt)}` }] : [],
          ...invoice.voidedBy && invoice.voidedAt ? [{ key: "voided", what: `Voided by ${invoice.voidedBy}, ${moment(invoice.voidedAt)}` }] : [],
        ],
      };
    });

    // What its entry put on each account: debits and credits, with the customer on the receivable.
    const postings = computed(() => {
      const data = entry.data;

      return data ? data.lines.map((line, index) => ({
        key: index,
        account: [line.account ? line.account.name : "", line.contact?.name].filter(Boolean).join(" · "),
        amount: line.debit ? `${amountText(line.debit, data.currency)} Dr` : `${amountText(line.credit, data.currency)} Cr`,
      })) : [];
    });

    async function change(work: () => Promise<unknown>, title: string) {
      busy.value = true;

      try {
        await work();
        detail.reload();
      } catch(error) {
        toastStore.error(title, error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    async function issue() {
      await change(() => kind.value == "bill" ? api.enterBill(id.value) : api.issueInvoice(id.value), `Couldn't ${kind.value == "bill" ? "enter the bill" : "issue the invoice"}`);
    }

    // Removing a payment takes its entry out (I7): asked first.
    async function removePayment(entryId: number, entryReference: string, summary: string) {
      const yes = await confirmStore.ask({ title: "Remove this payment?", text: `${summary}: its entry, ${entryReference}, comes out of the books, and what it paid is owed again.`, confirm: "Remove", danger: true });

      if(yes)
        await change(() => api.removePayment(entryId), "Couldn't remove the payment");
    }

    // A payment recorded: the page and the chart's balances follow.
    function paid() {
      detail.reload();
    }

    // Voiding takes its entry out (I6): asked first.
    async function voidIt(number: string, contact: string, owed: string) {
      const noun = terms.value.noun;
      const yes = await confirmStore.ask({
        title: `Void ${number}?`,
        text: `Its entry comes out of the books, so ${kind.value == "bill" ? `you no longer owe ${contact} ${owed}` : `${contact} no longer owes ${owed}`} on it. The ${noun} stays, marked void, and its number isn't used again.`,
        confirm: `Void ${noun}`,
        cancel: "Keep it",
        danger: true,
      });

      if(yes) {
        await change(() => kind.value == "bill" ? api.voidBill(id.value) : api.voidInvoice(id.value), `Couldn't void the ${noun}`);
        accountsStore.chart.reload();
      }
    }

    // Marking it as sent records today and who (I10); it changes nothing in the books.
    async function markSent() {
      await change(() => api.markSent(id.value), "Couldn't mark the invoice as sent");
    }

    async function markNotSent() {
      await change(() => api.markNotSent(id.value), "Couldn't mark the invoice as not sent");
    }

    function downloadPdf() {
      if(printed.value)
        download(printed.value.fileName, printedPdfOf(printed.value), "application/pdf");
    }

    function print() {
      window.print();
    }

    async function remove() {
      const yes = await confirmStore.ask({ title: "Delete this draft?", text: "It isn't in the books, so it'll be removed for good.", confirm: "Delete", danger: true });

      if(!yes)
        return;

      busy.value = true;

      try {
        await (kind.value == "bill" ? api.deleteBill(id.value) : api.deleteInvoice(id.value));
        void router.push({ name: terms.value.routes.index });
      } catch(error) {
        toastStore.error("Couldn't delete the draft", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    return {
      busy,
      detail,
      downloadPdf,
      issue,
      kind,
      markNotSent,
      markSent,
      paid,
      paying,
      postings,
      print,
      printed,
      remove,
      removePayment,
      sessionStore,
      terms,
      view,
      voidIt,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="{ name: terms.routes.index }">← {{ terms.Nouns }}</RouterLink>

<div class="alert" role="alert" m-if="detail.error">
  We couldn't load this {{ terms.noun }}.
  <button type="button" class="link-button" @click="detail.reload()">Try again</button>.
</div>

<div class="doc-page" m-else-if="view">
  <div class="page-head">
    <h1>{{ view.title }} <span class="tag status" :class="view.status">{{ view.statusLabel }}</span></h1>
  </div>
  <p class="meta invoice-meta"><RouterLink :to="{ name: 'contacts.show', params: { id: view.contactId } }">{{ view.customer }}</RouterLink> · {{ view.meta }}</p>

  <div class="page-actions" m-if="view.draft && sessionStore.canRecord">
    <button type="button" class="btn primary" :disabled="busy" @click="issue()">{{ terms.issue }}</button>
    <RouterLink class="btn" :to="{ name: terms.routes.edit, params: { id: view.id } }">Edit</RouterLink>
    <button type="button" class="btn danger-outline" :disabled="busy" @click="remove()">Delete draft</button>
  </div>

  <p class="notice void" role="note" m-if="view.voidedNote">{{ view.voidedNote }}</p>
  <p class="notice" role="note" m-if="view.why && sessionStore.canRecord">{{ view.why }}</p>

  <div class="page-actions" m-if="view.sendable || (view.payable || view.changeable || view.creditable) && sessionStore.canRecord">
    <button type="button" class="btn primary" :disabled="busy" m-if="view.payable && sessionStore.canRecord" @click="paying = true">Record payment</button>
    <Template m-if="view.sendable">
      <button type="button" class="btn" :disabled="!printed" @click="downloadPdf()">Download PDF</button>
      <button type="button" class="btn" :disabled="!printed" @click="print()">Print</button>
      <button type="button" class="btn" :disabled="busy" m-if="!view.sent && sessionStore.canRecord" @click="markSent()">Mark as sent</button>
    </Template>
    <Template m-if="sessionStore.canRecord">
      <RouterLink class="btn" m-if="view.creditable" :to="{ name: terms.routes.credit, params: { id: view.id } }">Credit this {{ terms.noun }}</RouterLink>
      <Template m-if="view.changeable">
        <RouterLink class="btn" :to="{ name: terms.routes.edit, params: { id: view.id } }">Edit</RouterLink>
        <button type="button" class="btn danger-outline" :disabled="busy" @click="voidIt(view.number, view.customer, view.owedText)">Void</button>
      </Template>
    </Template>
  </div>

  <section class="card invoice-doc" :aria-label="'The ' + terms.noun">
    <dl class="doc-head">
      <div><dt>{{ terms.Party }}</dt><dd>{{ view.customer }}</dd></div>
      <div><dt>{{ view.draft || kind == 'bill' ? "Dated" : "Issued" }}</dt><dd>{{ view.date }}</dd></div>
      <div><dt>Due</dt><dd>{{ view.due }}</dd></div>
      <div><dt>Amounts</dt><dd>{{ view.amounts }}</dd></div>
    </dl>
    <div class="table-wrap">
      <table class="invoice-lines">
        <thead>
          <tr><th scope="col">Description</th><th scope="col">Account</th><th scope="col" class="num">Qty</th><th scope="col" class="num">Price</th><th scope="col">Tax</th><th scope="col" class="num">Amount</th></tr>
        </thead>
        <tbody>
          <tr m-for="line in view.lines" :key="line.key">
            <td>{{ line.description }}</td>
            <td>{{ line.account }}</td>
            <td class="num">{{ line.quantity }}</td>
            <td class="num">{{ line.price }}</td>
            <td>{{ line.tax }}</td>
            <td class="num">{{ line.amount }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <table class="totals">
      <tbody>
        <tr><th scope="row">{{ view.netLabel }}</th><td class="num">{{ view.net }}</td></tr>
        <tr m-for="tax in view.taxes" :key="tax.key"><th scope="row">{{ tax.name }}</th><td class="num">{{ tax.amount }}</td></tr>
        <tr class="total"><th scope="row">Total</th><td class="num">{{ view.total }}</td></tr>
        <tr m-if="view.paid"><th scope="row">{{ view.paidLabel }}</th><td class="num">{{ view.paid }}</td></tr>
        <tr class="owed" m-if="view.owed"><th scope="row">Owed</th><td class="num">{{ view.owed }}</td></tr>
      </tbody>
    </table>
    <p class="hint invoice-notes" m-if="view.notes">Notes: {{ view.notes }}</p>
  </section>

  <div class="invoice-side">
    <section class="card" aria-labelledby="books-title">
      <h2 id="books-title">In the books</h2>
      <Template m-if="view.entryId != null">
        <p class="hint">Its entry, <RouterLink :to="{ name: 'transactions.show', params: { id: view.entryId } }">{{ view.title }}</RouterLink>, read-only in Transactions:</p>
        <table class="postings">
          <tbody>
            <tr m-for="posting in postings" :key="posting.key"><td>{{ posting.account }}</td><td class="num">{{ posting.amount }}</td></tr>
          </tbody>
        </table>
      </Template>
      <p class="hint" m-else-if="view.voided">Nothing: its entry was taken out when it was voided.</p>
      <p class="hint" m-else-if="kind == 'bill'">Not until it's entered. Entering it makes its entry.</p>
      <p class="hint" m-else>Not until it's issued. Issuing gives it the next number and makes its entry.</p>
    </section>
    <section class="card" aria-labelledby="payments-title" m-if="!view.draft && !view.voided">
      <h2 id="payments-title">Payments and credits</h2>
      <ul class="payments" m-if="view.payments.length || view.credits.length">
        <li m-for="payment in view.payments" :key="payment.key">
          <span>
            {{ payment.what }} · <RouterLink :to="{ name: 'transactions.show', params: { id: payment.entryId } }">{{ payment.entryReference }}</RouterLink><Template m-if="payment.reference"> · {{ payment.reference }}</Template>
            <button type="button" class="link-button remove-payment" :aria-label="'Remove the payment of ' + payment.summary" :disabled="busy" m-if="sessionStore.canRecord" @click="removePayment(payment.entryId, payment.entryReference, payment.summary)">Remove</button>
          </span>
          <span class="num">{{ payment.amount }}</span>
        </li>
        <li m-for="credit in view.credits" :key="'credit-' + credit.key">
          <span>{{ credit.what }} <RouterLink :to="{ name: terms.routes.creditNote, params: { id: credit.id } }">{{ credit.number }}</RouterLink></span>
          <span class="num">{{ credit.amount }}</span>
        </li>
      </ul>
      <p class="hint" m-else>None yet. A payment {{ kind == 'bill' ? 'to' : 'from' }} {{ view.customer }} entered in Transactions settles their oldest {{ terms.nouns }} first.</p>
    </section>
    <section class="card" aria-labelledby="history-title">
      <h2 id="history-title">History</h2>
      <ul class="history">
        <li m-for="event in view.history" :key="event.key">
          {{ event.what }}
          <button type="button" class="link-button" :disabled="busy" m-if="event.key == 'sent' && sessionStore.canRecord" @click="markNotSent()">Mark as not sent</button>
        </li>
      </ul>
    </section>
  </div>

  <PrintedSheet m-if="printed" :printed="printed" />

  <PaymentDialog m-if="view.payable" m-model="paying" :kind="kind" :invoice-id="view.id" :number="view.number" :customer="view.customer" :owed="view.owedAmount" @saved="paid()" />
</div>

<div class="card empty" m-else-if="detail.data === null">
  There's no {{ terms.noun }} here. <RouterLink :to="{ name: terms.routes.index }">See your {{ terms.nouns }}</RouterLink>
</div>

<div class="card" aria-busy="true" :aria-label="'Loading the ' + terms.noun" m-else>
  <span class="skeleton" style="width:40%;height:20px"></span>
  <span class="skeleton" style="width:100%;height:160px;margin-top:12px"></span>
</div>
`,
});
