/*
 * The New and Edit contact page (K1): /contacts/new ("contacts.create") and
 * /contacts/{id}/edit ("contacts.edit"), inside AppLayout, for anyone who
 * records (S11). A page, as the account's is (G4): the name; the kind —
 * customer, supplier or both; email and phone (optional); payment terms in
 * days (30 to start with), which a line's due date starts from (K4); their
 * address and TIN (optional), for the invoices made out to them (I9); and
 * notes.
 * Saving goes through the contacts store; the API's answer about a field
 * shows on it, anything else as a toast (A4). Once saved, the contact's page
 * opens. Cancel and the back link go where the page was opened from: the
 * list for a new contact, the contact's page for an edit. Leaving with
 * unsaved changes asks first (S4).
 * The form fills in once the contacts are in, and again for another contact,
 * but not when the list reloads, so what's being typed stays.
 */
import { computed, defineComponent, reactive, ref, useRoute, useRouter, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import type { ContactInput, ContactKind } from "@/api/stub";
import TextField from "@/components/TextField.mana";
import { useUnsavedChanges } from "@/composables/unsaved";
import { CONTACT_KINDS } from "@/shared/contacts";
import { useContacts } from "@/stores/contacts";
import { useToasts } from "@/stores/toasts";

type ContactField = "name" | "kind" | "email" | "tin" | "terms";

const CONTACT_FIELDS: readonly ContactField[] = ["name", "kind", "email", "tin", "terms"];

const KIND_OPTIONS: readonly ContactKind[] = ["customer", "supplier", "both"];

function isContactField(field: string | null): field is ContactField {
  return field == "name" || field == "kind" || field == "email" || field == "tin" || field == "terms";
}

export default defineComponent({
  name: "ContactForm",
  components: {
    TextField,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const contactsStore = useContacts();
    const toastStore = useToasts();
    const { list } = contactsStore;

    const form = reactive<ContactInput>({ name: "", kind: "customer", email: "", phone: "", address: "", tin: "", terms: 30, notes: "" });
    const errors = reactive<Partial<Record<ContactField, string>>>({});
    const saving = ref(false);
    // The form as it was filled in, and whether it's been saved since: unsaved changes ask before leaving.
    const baseline = ref<string | null>(null);
    const saved = ref(false);

    const contactId = computed(() => route.params.id === undefined ? null : Number(route.params.id));
    const editing = computed(() => contactId.value != null);
    const contact = computed(() => contactsStore.find(contactId.value));
    const back = computed(() => contactId.value != null ? { name: "contacts.show", params: { id: contactId.value } } : { name: "contacts.index" });
    const backLabel = computed(() => `← ${contact.value?.name ?? "Contacts"}`);
    const saveLabel = computed(() => saving.value ? "Saving…" : editing.value ? "Save changes" : "Save contact");

    useUnsavedChanges(() => !saved.value && baseline.value != null && JSON.stringify(form) != baseline.value);

    // Once the contacts are in (and again for another contact): the contact's values, or a new one's.
    watch([() => list.data != null, contactId], ([ready]) => {
      if(!ready)
        return;

      const current = contact.value;

      form.name = current?.name ?? "";
      form.kind = current?.kind ?? "customer";
      form.email = current?.email ?? "";
      form.phone = current?.phone ?? "";
      form.address = current?.address ?? "";
      form.tin = current?.tin ?? "";
      form.terms = current?.terms ?? 30;
      form.notes = current?.notes ?? "";

      for(const field of CONTACT_FIELDS)
        errors[field] = undefined;

      baseline.value = JSON.stringify(form);
      saved.value = false;
    }, { immediate: true });

    async function submit() {
      errors.name = form.name.trim() ? undefined : "Enter the contact's name.";
      errors.terms = Number.isInteger(Number(form.terms)) && Number(form.terms) >= 0 && Number(form.terms) <= 365 ? undefined : "Enter a whole number of days, from 0 to 365.";

      if(errors.name || errors.terms || saving.value)
        return;

      saving.value = true;

      const input = { ...form, terms: Number(form.terms) };

      try {
        const changed = contactId.value != null
          ? await contactsStore.update(contactId.value, input)
          : await contactsStore.create(input);

        saved.value = true;
        void router.push({ name: "contacts.show", params: { id: changed.id } });
      } catch(error) {
        if(error instanceof ApiError && isContactField(error.field))
          errors[error.field] = error.message;
        else
          toastStore.error("Couldn't save the contact", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        saving.value = false;
      }
    }

    return {
      CONTACT_KINDS,
      KIND_OPTIONS,
      back,
      backLabel,
      contact,
      editing,
      errors,
      form,
      list,
      saveLabel,
      saving,
      submit,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="back">{{ backLabel }}</RouterLink>
<div class="page-head"><h1>{{ editing ? "Edit " + (contact?.name ?? "contact") : "New contact" }}</h1></div>

<div class="alert" role="alert" m-if="list.error">
  We couldn't load your contacts.
  <button type="button" class="link-button" @click="list.reload()">Try again</button>.
</div>

<div class="card empty" m-else-if="list.data && editing && !contact">
  There's no contact here. <RouterLink :to="{ name: 'contacts.index' }">See your contacts</RouterLink>
</div>

<form class="card contact-form" novalidate m-else-if="list.data" :class="{ 'is-submitting': saving }" @submit.prevent="submit">
  <div class="form-grid">
    <TextField id="contact-name" class="wide" label="Name" autocomplete="off" :error="errors.name" m-model="form.name" />

    <fieldset class="kinds wide" aria-describedby="contact-kind-error">
      <legend>Kind</legend>
      <label class="check" m-for="kind in KIND_OPTIONS"><input type="radio" name="contact-kind" :value="kind" m-model="form.kind"> {{ CONTACT_KINDS[kind] }}</label>
      <p class="error" id="contact-kind-error" m-if="errors.kind">{{ errors.kind }}</p>
    </fieldset>

    <div class="field">
      <label for="contact-email">Email <span class="optional">(optional)</span></label>
      <input id="contact-email" type="email" autocomplete="off" aria-describedby="contact-email-error" :aria-invalid="!!errors.email" m-model="form.email">
      <p class="error" id="contact-email-error" m-if="errors.email">{{ errors.email }}</p>
    </div>
    <div class="field">
      <label for="contact-phone">Phone <span class="optional">(optional)</span></label>
      <input id="contact-phone" type="tel" autocomplete="off" m-model="form.phone">
    </div>
    <div class="field">
      <label for="contact-terms">Payment terms, in days</label>
      <input id="contact-terms" type="number" min="0" max="365" step="1" inputmode="numeric" aria-describedby="contact-terms-hint contact-terms-error" :aria-invalid="!!errors.terms" m-model.number="form.terms">
      <p class="hint" id="contact-terms-hint">How long after an entry what's owed is due; each line's due date starts from it.</p>
      <p class="error" id="contact-terms-error" m-if="errors.terms">{{ errors.terms }}</p>
    </div>

    <div class="field wide">
      <label for="contact-address">Address <span class="optional">(optional)</span></label>
      <textarea id="contact-address" m-model="form.address"></textarea>
    </div>
    <div class="field">
      <label for="contact-tin">TIN <span class="optional">(optional)</span></label>
      <input id="contact-tin" type="text" autocomplete="off" aria-describedby="contact-tin-hint contact-tin-error" :aria-invalid="!!errors.tin" m-model="form.tin">
      <p class="hint" id="contact-tin-hint">Printed on your invoices to them, with their address.</p>
      <p class="error" id="contact-tin-error" m-if="errors.tin">{{ errors.tin }}</p>
    </div>

    <div class="field wide">
      <label for="contact-notes">Notes <span class="optional">(optional)</span></label>
      <textarea id="contact-notes" m-model="form.notes"></textarea>
    </div>
  </div>

  <div class="form-foot">
    <button type="submit" class="btn primary" :disabled="saving">{{ saveLabel }}</button>
    <RouterLink class="btn" :to="back">Cancel</RouterLink>
  </div>
</form>

<div class="card contact-form" aria-busy="true" aria-label="Loading the contact" m-else>
  <span class="skeleton" style="width: 100%; height: 40px"></span>
  <span class="skeleton" style="width: 60%; height: 40px; margin-top: 16px"></span>
</div>
`,
});
