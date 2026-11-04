/*
 * A searchable contact picker (C16, K4), on the Picker:
 * `<ContactPicker id="line-1-contact" kind="customer" m-model="contactId" />`
 * fills a number, the chosen contact's id (undefined for none). It lists the
 * contacts in the contacts store of the kind asked for (customers, or
 * suppliers; those who are both in either), archived ones left out (K3),
 * in name order. Its other props pass on to the Picker: placeholder,
 * invalid and describedby.
 */
import { computed, defineComponent } from "@ighx/mana";

import Picker from "@/components/Picker";
import { useContacts } from "@/stores/contacts";

export default defineComponent({
  name: "ContactPicker",
  components: {
    Picker,
  },
  props: {
    id: { type: String, required: true },
    kind: { type: String, required: true },
    modelValue: { type: Number, model: true },
    placeholder: { type: String },
    invalid: { type: Boolean },
    describedby: { type: String },
  },
  setup(props) {
    const contactsStore = useContacts();

    const groups = computed(() => {
      const supplier = props.kind == "supplier";

      return [{
        key: props.kind,
        label: supplier ? "Suppliers" : "Customers",
        options: (contactsStore.list.data?.contacts ?? [])
          .filter(contact => !contact.archived && contact.kind != (supplier ? "customer" : "supplier"))
          .map(contact => ({ id: contact.id, code: null, name: contact.name })),
      }];
    });

    return {
      groups,
    };
  },
  template: /* HTML */ `
<Picker :id="id" :groups="groups" noun="contacts" :placeholder="placeholder" :invalid="invalid" :describedby="describedby" m-model="modelValue" />
`,
});
