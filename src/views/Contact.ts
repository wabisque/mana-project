/*
 * One contact's page, at /contacts/{id} ("contacts.show"), inside AppLayout
 * (K2): their name, kind, email, phone, TIN and terms, their address (I9)
 * and their notes; then, for a customer, what they owe (on Receivables) and,
 * for a supplier, what they're owed (on Payables) — both for someone who's
 * both, or whenever lines are on that side — each as at today, by how
 * overdue (their payments settle their oldest charges first, P13), with
 * their lines, newest first: the entry, its account, the due date of a
 * charge, what was charged or paid and the balance after it. Each entry
 * opens its page. Anyone who records sees Edit; Archive for a contact lines
 * name, Delete for one none do (K3), each confirmed first; Restore for an
 * archived one. A deleted contact's page goes back to the list. It loads
 * with resource(), again after a change; an id that isn't a contact says so,
 * with the way back.
 */
import { computed, defineComponent, ref, resource, useRoute, useRouter } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import type { ContactSide } from "@/api/stub";
import { CONTACT_KINDS } from "@/shared/contacts";
import { useConfirm } from "@/stores/confirm";
import { useContacts } from "@/stores/contacts";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";
import { fullDate, money } from "@/utilities/format";

export default defineComponent({
  name: "Contact",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const contactsStore = useContacts();
    const confirmStore = useConfirm();
    const sessionStore = useSession();
    const toastStore = useToasts();

    const id = computed(() => Number(route.params.id));
    const detail = resource(() => api.contact(id.value));
    const busy = ref(false);

    // The page, written out: the contact's details, and each side with its ageing and lines.
    const view = computed(() => {
      const data = detail.data;

      if(!data)
        return null;

      const { contact, currency } = data;
      const amount = (value: number) => money(value, currency);
      const side = (title: string, figure: string, part: ContactSide | null) => part && {
        title,
        figure,
        total: amount(part.ageing.total),
        brackets: [
          { label: "Not yet due", value: amount(part.ageing.notDue) },
          { label: "1–30 days", value: amount(part.ageing.upTo30) },
          { label: "31–60 days", value: amount(part.ageing.upTo60) },
          { label: "61–90 days", value: amount(part.ageing.upTo90) },
          { label: "Over 90 days", value: amount(part.ageing.over90) },
        ],
        lines: part.lines.map((line, index) => ({
          ...line,
          key: index,
          when: fullDate(line.date),
          due: line.dueDate ? fullDate(line.dueDate) : "",
          chargedText: line.charged ? amount(line.charged) : "",
          paidText: line.paid ? amount(line.paid) : "",
          balanceText: amount(line.balance),
        })),
      };

      return {
        id: contact.id,
        name: contact.name,
        kind: CONTACT_KINDS[contact.kind],
        archived: contact.archived,
        hasLines: contact.hasLines,
        meta: [contact.email, contact.phone, contact.tin && `TIN ${contact.tin}`, `${contact.terms} days to pay`].filter(Boolean).join(" · "),
        address: contact.address,
        notes: contact.notes,
        today: fullDate(data.today),
        sides: [side("Owes you", "Receivables", data.receivable), side("You owe them", "Payables", data.payable)].flatMap(part => part ? [part] : []),
      };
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

    async function archive() {
      const name = view.value?.name ?? "this contact";
      const yes = await confirmStore.ask({
        title: `Archive ${name}?`,
        text: "They'll be hidden from your contacts and from pickers. Their lines stay in your entries and reports, and you can restore them from Show archived.",
        confirm: "Archive",
      });

      if(yes)
        await change(() => contactsStore.archive(id.value), "Couldn't archive the contact");
    }

    async function remove() {
      const name = view.value?.name ?? "this contact";
      const yes = await confirmStore.ask({
        title: `Delete ${name}?`,
        text: "No line names them, so they'll be removed for good.",
        confirm: "Delete",
        danger: true,
      });

      if(!yes)
        return;

      busy.value = true;

      try {
        await contactsStore.remove(id.value);
        void router.push({ name: "contacts.index" });
      } catch(error) {
        toastStore.error("Couldn't delete the contact", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    function restore() {
      void change(() => contactsStore.restore(id.value), "Couldn't restore the contact");
    }

    return {
      archive,
      busy,
      detail,
      remove,
      restore,
      sessionStore,
      view,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="{ name: 'contacts.index' }">← Contacts</RouterLink>

<div class="alert" role="alert" m-if="detail.error">
  We couldn't load this contact.
  <button type="button" class="link-button" @click="detail.reload()">Try again</button>.
</div>

<div m-else-if="view">
  <div class="page-head">
    <div>
      <h1>{{ view.name }} <span class="tag">{{ view.kind }}</span> <span class="tag" m-if="view.archived">Archived</span></h1>
      <p class="meta">{{ view.meta }}</p>
      <p class="meta address" m-if="view.address">{{ view.address }}</p>
    </div>
    <div class="spacer"></div>
    <Template m-if="sessionStore.canRecord">
      <RouterLink class="btn" :to="{ name: 'contacts.edit', params: { id: view.id } }">Edit</RouterLink>
      <button type="button" class="btn" :disabled="busy" m-if="view.archived" @click="restore()">Restore</button>
      <button type="button" class="btn" :disabled="busy" m-else-if="view.hasLines" @click="archive()">Archive</button>
      <button type="button" class="btn danger-outline" :disabled="busy" m-else @click="remove()">Delete</button>
    </Template>
  </div>

  <p class="notes-text" m-if="view.notes">{{ view.notes }}</p>

  <section class="card contact-side" m-for="side in view.sides" :key="side.figure" :aria-labelledby="'side-' + side.figure">
    <div class="card-head">
      <h2 :id="'side-' + side.figure">{{ side.title }}</h2>
      <span class="muted">on {{ side.figure }}, as at {{ view.today }}</span>
    </div>
    <div class="side-figure">{{ side.total }}</div>
    <div class="brackets">
      <div m-for="bracket in side.brackets">{{ bracket.label }}<b>{{ bracket.value }}</b></div>
    </div>
    <p class="empty" m-if="!side.lines.length">Nothing recorded with them on {{ side.figure }} yet.</p>
    <div class="table-wrap" m-else>
      <table class="contact-lines">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col">Due</th>
            <th scope="col" class="num">Charged</th>
            <th scope="col" class="num">Paid</th>
            <th scope="col" class="num">Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr m-for="line in side.lines" :key="line.key">
            <td class="nowrap">{{ line.when }}</td>
            <td><RouterLink :to="{ name: 'transactions.show', params: { id: line.entryId } }">{{ line.description }}</RouterLink> <span class="muted nowrap">{{ line.reference }}</span></td>
            <td class="nowrap">{{ line.due }}</td>
            <td class="num">{{ line.chargedText }}</td>
            <td class="num">{{ line.paidText }}</td>
            <td class="num">{{ line.balanceText }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</div>

<div class="card empty" m-else-if="detail.data === null">
  There's no contact here. <RouterLink :to="{ name: 'contacts.index' }">See your contacts</RouterLink>
</div>

<div aria-busy="true" aria-label="Loading the contact" m-else>
  <div class="page-head"><span class="skeleton" style="width: 45%; height: 28px"></span></div>
  <div class="card"><span class="skeleton table-skeleton"></span></div>
</div>
`,
});
