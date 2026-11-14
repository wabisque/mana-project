/*
 * One credit note's page, at /sales/credit-notes/{id}
 * ("sales.credit-notes.show"), or a supplier's, at /purchases/credit-notes/{id}
 * ("purchases.credit-notes.show"), the route's meta saying which, inside
 * AppLayout (I1): its number and status; the customer or supplier, linking to
 * their page, the invoice or bill it credits, linking to it, and when it was
 * issued and by whom. Then the credit note as it reads: why, its lines —
 * description, account, quantity, price, tax rate and amount — and what they
 * add up to before tax, the tax by rate and the total. Beside it, where it is
 * in the books: its entry, linking to it in Transactions, with what it put on
 * each account; and its history.
 * While it's out of the locked period (S7), anyone who records (I12) can void
 * it, confirmed first: its entry comes out, so what it credited is owed on
 * the document again. A voided one says when and by whom.
 * One of ours, not void, goes to the customer as an invoice does (I9):
 * Download PDF writes it as a PDF (src/exports/printedPdf.ts), and Print
 * prints it in the same layout (PrintedSheet), for anyone who can see it.
 * A refusal shows as a toast (A4). It loads with resource(), again after a
 * change: a placeholder first, a message with Try again if it can't be
 * loaded, and an id that isn't a credit note says so, with the way back.
 */
import { computed, defineComponent, ref, resource, useRoute, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import PrintedSheet from "@/components/PrintedSheet.mana";
import { printedPdfOf } from "@/exports/printedPdf";
import { download } from "@/exports/sheet";
import { CREDIT_NOTE_STATUSES, DOCUMENT_TERMS, kindOf } from "@/shared/invoices";
import { printedCreditNote } from "@/shared/printed";
import { useAccounts } from "@/stores/accounts";
import { useConfirm } from "@/stores/confirm";
import { useSession } from "@/stores/session";
import { useTaxRates } from "@/stores/taxRates";
import { useToasts } from "@/stores/toasts";
import { amountText, fullDate, moment, money, quantityText } from "@/utilities/format";

export default defineComponent({
  name: "CreditNote",
  components: {
    PrintedSheet,
  },
  setup() {
    const route = useRoute();
    const accountsStore = useAccounts();
    const confirmStore = useConfirm();
    const sessionStore = useSession();
    const taxRatesStore = useTaxRates();
    const toastStore = useToasts();
    const busy = ref(false);

    const id = computed(() => Number(route.params.id));
    const kind = computed(() => kindOf(route.meta));
    const terms = computed(() => DOCUMENT_TERMS[kind.value]);
    // The credit note, if it's of the kind this page is for.
    const detail = resource(() => api.creditNote(id.value).then(note => note?.kind == kind.value ? note : null));
    // Its entry, while it has one: what it put on each account.
    const entry = resource(() => detail.data?.entryId == null ? null : api.entry(detail.data.entryId));
    // The lock date (S7): a credit note dated on or before it can't be voided. The page is kept from one
    // credit note to the next, and the lock date may have moved since.
    const setup = resource(() => api.entrySetup());
    // A credit note that can go to the customer: one of ours, and not void (I9).
    const sendable = computed(() => detail.data?.kind == "invoice" && detail.data.status != "void");
    // Who it's from and to, once it can go out.
    const parties = resource(() => detail.data && sendable.value ? api.documentParties(detail.data.contactId) : null);
    // It as it's printed or downloaded.
    const printed = computed(() => detail.data && parties.data && taxRatesStore.list.data ? printedCreditNote(detail.data, parties.data, taxRatesStore.list.data) : null);

    watch(id, () => setup.reload());

    // The page, written out.
    const view = computed(() => {
      const note = detail.data;
      const currency = sessionStore.organization?.currency ?? "GHS";
      const lockDate = setup.data?.lockDate ?? null;

      if(!note)
        return null;

      const voided = note.status == "void";
      const locked = !voided && lockDate != null && note.date <= lockDate;
      const account = (accountId: number) => {
        const found = accountsStore.find(accountId);

        return found ? `${found.code ?? ""} ${found.name}`.trim() : "";
      };

      return {
        id: note.id,
        number: note.number,
        voided,
        voidable: !voided && !locked,
        sendable: sendable.value,
        locked: locked && lockDate ? `The books are locked up to ${fullDate(lockDate)}, so it can't be voided.` : null,
        voidedNote: voided && note.voidedAt ? `Voided ${fullDate(note.voidedAt.slice(0, 10))}${note.voidedBy ? ` by ${note.voidedBy}` : ""}. Its entry came out of the books, so what it credited is owed on ${note.invoiceNumber} again; the number ${note.number} isn't used again.` : null,
        status: note.status,
        statusLabel: CREDIT_NOTE_STATUSES[note.status],
        contactId: note.contactId,
        customer: note.contactName,
        invoiceId: note.invoiceId,
        invoiceNumber: note.invoiceNumber,
        date: fullDate(note.date),
        issuedBy: note.issuedBy,
        reason: note.reason,
        amounts: note.pricesIncludeTax ? "including tax" : "before tax",
        lines: note.lines.map((line, index) => ({
          key: index,
          description: line.description,
          account: account(line.accountId),
          quantity: quantityText(line.quantity),
          price: amountText(line.price, currency),
          tax: taxRatesStore.find(line.taxRateId)?.name ?? "",
          amount: amountText(Math.round(line.quantity * line.price), currency),
        })),
        net: money(note.net, currency),
        netLabel: note.pricesIncludeTax ? "Of which before tax" : "Before tax",
        taxes: note.taxes.map(tax => ({ key: tax.taxRateId, name: note.pricesIncludeTax ? `Of which ${tax.name}` : tax.name, amount: money(tax.amount, currency) })),
        total: money(note.total, currency),
        entryId: note.entryId,
        history: [
          { key: "issued", what: `Issued by ${note.issuedBy}, ${moment(note.issuedAt)}` },
          ...note.voidedBy && note.voidedAt ? [{ key: "voided", what: `Voided by ${note.voidedBy}, ${moment(note.voidedAt)}` }] : [],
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

    // Voiding takes its entry out (I1): asked first.
    async function voidIt(number: string, invoiceNumber: string, total: string) {
      const yes = await confirmStore.ask({
        title: `Void ${number}?`,
        text: `Its entry comes out of the books, so the ${total} it credited is owed on ${invoiceNumber} again. The credit note stays, marked void, and its number isn't used again.`,
        confirm: "Void credit note",
        cancel: "Keep it",
        danger: true,
      });

      if(!yes)
        return;

      busy.value = true;

      try {
        await api.voidCreditNote(id.value);
        detail.reload();
        accountsStore.chart.reload();
      } catch(error) {
        toastStore.error("Couldn't void the credit note", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    function downloadPdf() {
      if(printed.value)
        download(printed.value.fileName, printedPdfOf(printed.value), "application/pdf");
    }

    function print() {
      window.print();
    }

    return {
      busy,
      detail,
      downloadPdf,
      postings,
      print,
      printed,
      sessionStore,
      terms,
      view,
      voidIt,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="{ name: terms.routes.creditNotes }">← Credit notes</RouterLink>

<div class="alert" role="alert" m-if="detail.error">
  We couldn't load this credit note.
  <button type="button" class="link-button" @click="detail.reload()">Try again</button>.
</div>

<div class="doc-page" m-else-if="view">
  <div class="page-head">
    <h1>{{ view.number }} <span class="tag status" :class="view.status">{{ view.statusLabel }}</span></h1>
  </div>
  <p class="meta invoice-meta">
    <RouterLink :to="{ name: 'contacts.show', params: { id: view.contactId } }">{{ view.customer }}</RouterLink>
    · credits <RouterLink :to="{ name: terms.routes.show, params: { id: view.invoiceId } }">{{ view.invoiceNumber }}</RouterLink>
    · issued {{ view.date }} by {{ view.issuedBy }}
  </p>

  <p class="notice void" role="note" m-if="view.voidedNote">{{ view.voidedNote }}</p>
  <p class="notice" role="note" m-if="view.locked && sessionStore.canRecord">{{ view.locked }}</p>

  <div class="page-actions" m-if="view.sendable || view.voidable && sessionStore.canRecord">
    <Template m-if="view.sendable">
      <button type="button" class="btn" :disabled="!printed" @click="downloadPdf()">Download PDF</button>
      <button type="button" class="btn" :disabled="!printed" @click="print()">Print</button>
    </Template>
    <button type="button" class="btn danger-outline" :disabled="busy" m-if="view.voidable && sessionStore.canRecord" @click="voidIt(view.number, view.invoiceNumber, view.total)">Void</button>
  </div>

  <section class="card invoice-doc" aria-label="The credit note">
    <dl class="doc-head">
      <div><dt>{{ terms.Party }}</dt><dd>{{ view.customer }}</dd></div>
      <div><dt>Issued</dt><dd>{{ view.date }}</dd></div>
      <div><dt>Credits</dt><dd>{{ view.invoiceNumber }}</dd></div>
      <div><dt>Amounts</dt><dd>{{ view.amounts }}</dd></div>
    </dl>
    <p class="credit-reason">Reason: {{ view.reason }}</p>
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
        <tr class="total"><th scope="row">Credit</th><td class="num">{{ view.total }}</td></tr>
      </tbody>
    </table>
  </section>

  <div class="invoice-side">
    <section class="card" aria-labelledby="books-title">
      <h2 id="books-title">In the books</h2>
      <Template m-if="view.entryId != null">
        <p class="hint">Its entry, <RouterLink :to="{ name: 'transactions.show', params: { id: view.entryId } }">{{ view.number }}</RouterLink>, read-only in Transactions:</p>
        <table class="postings">
          <tbody>
            <tr m-for="posting in postings" :key="posting.key"><td>{{ posting.account }}</td><td class="num">{{ posting.amount }}</td></tr>
          </tbody>
        </table>
      </Template>
      <p class="hint" m-else>Nothing: its entry was taken out when it was voided.</p>
    </section>
    <section class="card" aria-labelledby="history-title">
      <h2 id="history-title">History</h2>
      <ul class="history">
        <li m-for="event in view.history" :key="event.key">{{ event.what }}</li>
      </ul>
    </section>
  </div>

  <PrintedSheet m-if="printed" :printed="printed" />
</div>

<div class="card empty" m-else-if="detail.data === null">
  There's no credit note here. <RouterLink :to="{ name: terms.routes.creditNotes }">See your credit notes</RouterLink>
</div>

<div class="card" aria-busy="true" aria-label="Loading the credit note" m-else>
  <span class="skeleton" style="width:40%;height:20px"></span>
  <span class="skeleton" style="width:100%;height:160px;margin-top:12px"></span>
</div>
`,
});
