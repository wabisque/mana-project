/*
 * The contacts list, at /contacts ("contacts.index"), inside AppLayout (K2):
 * the organization's customers and suppliers in name order, each with their
 * kind, email and phone, and what they owe the organization or it owes them.
 * A search box filters by name, email or phone; a select by kind (those who
 * are both show under either); Show archived brings archived contacts back,
 * each with Restore (K3). A name opens the contact's page; New contact opens
 * its page (for anyone who records, S11).
 * The contacts come from the contacts store, shared with the picker; they
 * load with resource(): placeholders first, a message with Try again if they
 * can't be loaded.
 */
import { computed, defineComponent, ref } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import { CONTACT_KINDS } from "@/shared/contacts";
import { useContacts } from "@/stores/contacts";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";
import { money } from "@/utilities/format";

export default defineComponent({
  name: "Contacts",
  setup() {
    const contactsStore = useContacts();
    const sessionStore = useSession();
    const toastStore = useToasts();
    const { list } = contactsStore;
    const query = ref("");
    const kind = ref("all");
    const showArchived = ref(false);
    const restoring = ref<number | null>(null);

    // The contacts the search, the kind and Show archived let through, written out for the template.
    const rows = computed(() => {
      const data = list.data;

      if(!data)
        return [];

      const search = query.value.trim().toLowerCase();

      return data.contacts
        .filter(contact => showArchived.value || !contact.archived)
        .filter(contact => kind.value == "all" || contact.kind == kind.value || contact.kind == "both")
        .filter(contact => !search || [contact.name, contact.email, contact.phone].some(text => text.toLowerCase().includes(search)))
        .map(contact => ({
          ...contact,
          kindLabel: CONTACT_KINDS[contact.kind],
          reach: [contact.email, contact.phone].filter(Boolean).join(" · "),
          owesText: contact.owes ? money(contact.owes, data.currency) : "",
          owedText: contact.owed ? money(contact.owed, data.currency) : "",
        }));
    });

    async function restore(id: number) {
      restoring.value = id;

      try {
        await contactsStore.restore(id);
      } catch(error) {
        toastStore.error("Couldn't restore the contact", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        restoring.value = null;
      }
    }

    return {
      kind,
      list,
      query,
      restore,
      restoring,
      rows,
      sessionStore,
      showArchived,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>Contacts</h1>
  <div class="spacer"></div>
  <input class="search" type="search" placeholder="Search by name, email or phone" aria-label="Search contacts" m-model="query">
  <RouterLink class="btn primary" :to="{ name: 'contacts.create' }" m-if="sessionStore.canRecord">New contact</RouterLink>
</div>

<div class="list-tools">
  <select class="kind-filter" aria-label="Kind" m-model="kind">
    <option value="all">Customers and suppliers</option>
    <option value="customer">Customers</option>
    <option value="supplier">Suppliers</option>
  </select>
  <label class="check"><input type="checkbox" m-model="showArchived"> Show archived</label>
</div>

<div class="alert" role="alert" m-if="list.error">
  We couldn't load your contacts.
  <button type="button" class="link-button" @click="list.reload()">Try again</button>.
</div>

<div class="card empty none-yet" m-else-if="list.data && !list.data.contacts.length">
  <p>No contacts yet. Customers and suppliers you add here can be named on Receivables and Payables lines.</p>
  <RouterLink class="btn primary" :to="{ name: 'contacts.create' }" m-if="sessionStore.canRecord">New contact</RouterLink>
</div>

<div class="card" m-else-if="list.data">
  <div class="table-wrap">
    <table class="contacts">
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Kind</th>
          <th scope="col" class="c-reach">Email · phone</th>
          <th scope="col" class="num">Owes you</th>
          <th scope="col" class="num">You owe</th>
        </tr>
      </thead>
      <tbody>
        <tr m-for="contact in rows" :key="contact.id" :class="{ archived: contact.archived }">
          <td>
            <RouterLink :to="{ name: 'contacts.show', params: { id: contact.id } }">{{ contact.name }}</RouterLink>
            <span class="tag" m-if="contact.archived">Archived</span>
            <button type="button" class="link-button restore" m-if="contact.archived && sessionStore.canRecord" :disabled="restoring == contact.id" @click="restore(contact.id)">{{ restoring == contact.id ? "Restoring…" : "Restore" }}</button>
          </td>
          <td>{{ contact.kindLabel }}</td>
          <td class="muted c-reach">{{ contact.reach }}</td>
          <td class="num">{{ contact.owesText }}</td>
          <td class="num">{{ contact.owedText }}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <p class="empty" m-if="!rows.length">No contacts match these filters.</p>
</div>

<div class="card" aria-busy="true" aria-label="Loading the contacts" m-else>
  <span class="skeleton table-skeleton"></span>
</div>
`,
});
