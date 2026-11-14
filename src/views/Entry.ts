/*
 * One entry's page, at /transactions/{id} ("transactions.show"), inside
 * AppLayout (T7): its description, reference and date; its lines, each
 * account linking to its page, with their totals; who recorded it and who last
 * changed it, and when (T5); and Edit and Delete. A line on an account in
 * another currency shows that currency's amount with the base currency's
 * under it, and the card says the rate (T4). The opening entry (T9) is
 * tagged, and its Edit goes to the opening balances page. A line on
 * Receivables or Payables shows its contact, linking to their page, and a
 * charge its due date (K4).
 * Delete asks first (DeleteEntryDialog) and then goes back to the list.
 * An entry dated on or before the lock date (S7) says it's locked, without
 * Edit or Delete; the owner and admins are pointed to Settings › Books. A
 * viewer sees neither either (S11). An invoice's entry (I5), a payment
 * recorded on an invoice (I7) or a credit note's (I1) says so, linking to the
 * document, and has neither for anyone: it changes only through it.
 * The entry loads with resource(): a placeholder first, a message with Try
 * again if it can't be loaded, and an id that isn't an entry says so, with
 * the way back.
 */
import { computed, defineComponent, ref, resource, useRoute, useRouter } from "@ighx/mana";

import * as api from "@/api/stub";
import DeleteEntryDialog from "@/components/DeleteEntryDialog.mana";
import { DOCUMENT_TERMS } from "@/shared/invoices";
import { useSession } from "@/stores/session";
import { fullDate, moment, money } from "@/utilities/format";

export default defineComponent({
  name: "Entry",
  components: {
    DeleteEntryDialog,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const sessionStore = useSession();
    const deleting = ref(false);

    const id = computed(() => Number(route.params.id));
    const detail = resource(() => api.entry(id.value));

    // The page, written out: the lines' amounts (their own currency's, with the base currency's under it
    // when it differs), the totals, the rate, and the history.
    const view = computed(() => {
      const data = detail.data;

      if(!data)
        return null;

      const { currency, entry, lines, totals, rateCurrency, lockDate, locked } = data;
      const amount = (own: number, base: number, account: api.EntryDetailLine["account"]) => {
        if(!own)
          return { shown: "", base: null };

        return account && account.currency != currency
          ? { shown: money(own, account.currency), base: money(base, currency) }
          : { shown: money(own, currency), base: null };
      };

      return {
        id: entry.id,
        description: entry.description,
        meta: `${entry.reference} · ${fullDate(entry.date)}`,
        reference: entry.reference,
        summary: `${entry.description}, ${fullDate(entry.date)}`,
        opening: entry.opening,
        source: entry.source,
        locked,
        lock: lockDate ? fullDate(lockDate) : "",
        rate: entry.rate && rateCurrency ? `1 ${rateCurrency} = ${money(Math.round(entry.rate * 100), currency)}` : null,
        lines: lines.map((line, index) => ({
          key: index,
          account: line.account,
          contact: line.contact,
          due: line.dueDate ? fullDate(line.dueDate) : null,
          label: line.account ? (line.account.code ? `${line.account.code} · ${line.account.name}` : line.account.name) : "An account that's gone",
          memo: line.memo,
          debit: amount(line.debit, line.baseDebit, line.account),
          credit: amount(line.credit, line.baseCredit, line.account),
        })),
        totalDebit: money(totals.debit, currency),
        totalCredit: money(totals.credit, currency),
        history: [
          `Recorded by ${entry.recordedBy} on ${moment(entry.recordedAt)}`,
          ...entry.changedBy && entry.changedAt ? [`Last changed by ${entry.changedBy} on ${moment(entry.changedAt)}`] : [],
        ].join(" · "),
      };
    });

    function deleted() {
      void router.push({ name: "transactions.index" });
    }

    return {
      deleted,
      deleting,
      detail,
      sessionStore,
      terms: DOCUMENT_TERMS,
      view,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="{ name: 'transactions.index' }">← Transactions</RouterLink>

<div class="alert" role="alert" m-if="detail.error">
  We couldn't load this entry.
  <button type="button" class="link-button" @click="detail.reload()">Try again</button>.
</div>

<div m-else-if="view">
  <div class="page-head">
    <div>
      <h1>{{ view.description }} <span class="tag" m-if="view.opening">Opening entry</span></h1>
      <p class="meta">{{ view.meta }}</p>
    </div>
    <div class="spacer"></div>
    <Template m-if="sessionStore.canRecord && !view.locked && !view.source">
      <RouterLink class="btn" :to="view.opening ? { name: 'transactions.opening' } : { name: 'transactions.edit', params: { id: view.id } }">Edit</RouterLink>
      <button type="button" class="btn danger-outline" @click="deleting = true">Delete</button>
    </Template>
  </div>

  <p class="notice" role="note" m-if="view.source?.kind == 'invoice'">
    Made by invoice <RouterLink :to="{ name: terms.invoice.routes.show, params: { id: view.source.id } }">{{ view.source.number }}</RouterLink>. It changes only through the invoice.
  </p>

  <p class="notice" role="note" m-else-if="view.source?.kind == 'bill'">
    Made by bill <RouterLink :to="{ name: terms.bill.routes.show, params: { id: view.source.id } }">{{ view.source.number }}</RouterLink>, entered from the supplier's. It changes only through the bill.
  </p>

  <p class="notice" role="note" m-else-if="view.source?.kind == 'credit'">
    Made by credit note <RouterLink :to="{ name: terms[view.source.on].routes.creditNote, params: { id: view.source.id } }">{{ view.source.number }}</RouterLink>, crediting {{ view.source.on }} <RouterLink :to="{ name: terms[view.source.on].routes.show, params: { id: view.source.invoiceId } }">{{ view.source.invoiceNumber }}</RouterLink>. It changes only by voiding the credit note.
  </p>

  <p class="notice" role="note" m-else-if="view.source">
    A payment recorded on {{ view.source.on }} <RouterLink :to="{ name: terms[view.source.on].routes.show, params: { id: view.source.id } }">{{ view.source.number }}</RouterLink>. To change it, remove it there and record it again.
  </p>

  <p class="notice locked" role="note" m-else-if="view.locked">
    The books are locked up to {{ view.lock }}, so this entry can't be edited or deleted.
    <Template m-if="sessionStore.role == 'owner' || sessionStore.role == 'admin'">Move the lock date in <RouterLink :to="{ name: 'settings.books' }">Settings › Books</RouterLink> to reopen it.</Template>
  </p>

  <section class="card" aria-labelledby="lines-title">
    <div class="card-head">
      <h2 id="lines-title">Lines</h2>
      <span class="muted" m-if="view.rate">{{ view.rate }}</span>
    </div>
    <div class="table-wrap">
      <table class="lines">
        <thead>
          <tr>
            <th scope="col">Account</th>
            <th scope="col">Memo</th>
            <th scope="col" class="num c-amount">Debit</th>
            <th scope="col" class="num c-amount">Credit</th>
          </tr>
        </thead>
        <tbody>
          <tr m-for="line in view.lines" :key="line.key">
            <td>
              <RouterLink m-if="line.account" :to="{ name: 'accounts.show', params: { id: line.account.id } }">{{ line.label }}</RouterLink>
              <span class="muted" m-else>{{ line.label }}</span>
              <small class="line-party" m-if="line.contact"><RouterLink :to="{ name: 'contacts.show', params: { id: line.contact.id } }">{{ line.contact.name }}</RouterLink><Template m-if="line.due"> · due {{ line.due }}</Template></small>
            </td>
            <td><span m-if="line.memo">{{ line.memo }}</span><span class="muted" m-else>—</span></td>
            <td class="num">{{ line.debit.shown }}<span class="base" m-if="line.debit.base">{{ line.debit.base }}</span></td>
            <td class="num">{{ line.credit.shown }}<span class="base" m-if="line.credit.base">{{ line.credit.base }}</span></td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="totals">
            <th scope="row" colspan="2">Totals</th>
            <td class="num">{{ view.totalDebit }}</td>
            <td class="num">{{ view.totalCredit }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>

  <p class="history">{{ view.history }}</p>

  <DeleteEntryDialog m-model="deleting" :entry-id="view.id" :reference="view.reference" :summary="view.summary" @deleted="deleted()" />
</div>

<div class="card empty" m-else-if="detail.data === null">
  There's no entry here. <RouterLink :to="{ name: 'transactions.index' }">See your entries</RouterLink>
</div>

<div aria-busy="true" aria-label="Loading the entry" m-else>
  <div class="page-head"><span class="skeleton" style="width: 45%; height: 28px"></span></div>
  <div class="card"><span class="skeleton table-skeleton"></span></div>
</div>
`,
});
