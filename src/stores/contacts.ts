/*
 * The organization's contacts (K), as a store, so the contacts list, a
 * contact's page, the New and Edit pages and the contact picker share one
 * copy.
 *
 * It loads with resource() while someone is signed in, and again when the
 * organization they're working in changes (C19: it reads its id). After a
 * change it reloads, so every page shows the contacts as the API now has
 * them; while it reloads, the last list stays on screen. Recording an entry
 * can change what a contact owes, so the journal form reloads it too.
 */
import { defineStore, resource } from "@mana-js/mana";

import * as api from "@/api/books";
import type { ContactInput } from "@/api/types";
import { useSession } from "@/stores/session";

export const useContacts = defineStore("contacts", () => {
  const sessionStore = useSession();

  const list = resource(() => sessionStore.organization?.id == null ? null : api.contacts());

  // The contact with `id`, as the list has it, or null.
  function find(id: number | null) {
    return list.data?.contacts.find(contact => contact.id == id) ?? null;
  }

  async function create(input: ContactInput) {
    const contact = await api.createContact(input);

    list.reload();

    return contact;
  }

  async function update(id: number, input: ContactInput) {
    const contact = await api.updateContact(id, input);

    list.reload();

    return contact;
  }

  async function archive(id: number) {
    const contact = await api.archiveContact(id);

    list.reload();

    return contact;
  }

  async function restore(id: number) {
    const contact = await api.restoreContact(id);

    list.reload();

    return contact;
  }

  // Deletes a contact (one no line names).
  async function remove(id: number) {
    await api.deleteContact(id);

    list.reload();
  }

  return {
    archive,
    create,
    find,
    list,
    remove,
    restore,
    update,
  };
});
