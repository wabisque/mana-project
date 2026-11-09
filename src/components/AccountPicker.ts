/*
 * A searchable account picker (C16), on the Picker:
 * `<AccountPicker id="line-1-account" m-model="accountId" />` fills a number,
 * the chosen account's id (undefined for none). It lists the accounts in the
 * accounts store, archived ones left out (G5), grouped by type in the chart's
 * order (sub-type, then code); with `only`, just those types' (an invoice's
 * lines offer income accounts, I2), and with `except`, without those
 * sub-types (a bill's lines leave out cash and bank and what customers owe).
 * Its other props pass on to the Picker: placeholder, clearable, invalid and
 * describedby.
 */
import { computed, defineComponent } from "@ighx/mana";

import Picker from "@/components/Picker";
import { ACCOUNT_TYPE_ORDER, ACCOUNT_TYPES, isAccountType } from "@/shared/accounts";
import { useAccounts } from "@/stores/accounts";

// The type guard for a sub-type's name, as a prop's items check (C12).
function isSubType(value: unknown): value is string {
  return typeof value == "string";
}

export default defineComponent({
  name: "AccountPicker",
  components: {
    Picker,
  },
  props: {
    id: { type: String, required: true },
    modelValue: { type: Number, model: true },
    placeholder: { type: String },
    clearable: { type: Boolean },
    only: { type: Array, items: isAccountType },
    except: { type: Array, items: isSubType },
    invalid: { type: Boolean },
    describedby: { type: String },
  },
  setup(props) {
    const accountsStore = useAccounts();

    const groups = computed(() => {
      const accounts = (accountsStore.chart.data?.accounts ?? []).filter(account => !account.archived && !props.except?.includes(account.subType));

      return ACCOUNT_TYPE_ORDER.filter(type => !props.only || props.only.includes(type)).map(type => {
        const { label, subTypes } = ACCOUNT_TYPES[type];

        return {
          key: type,
          label,
          options: accounts
            .filter(account => account.type == type)
            .sort((a, b) => subTypes.indexOf(a.subType) - subTypes.indexOf(b.subType) || (a.code ?? "").localeCompare(b.code ?? ""))
            .map(account => ({ id: account.id, code: account.code ?? "", name: account.name })),
        };
      });
    });

    return {
      groups,
    };
  },
  template: /* HTML */ `
<Picker :id="id" :groups="groups" noun="accounts" :placeholder="placeholder" :clearable="clearable" :invalid="invalid" :describedby="describedby" m-model="modelValue" />
`,
});
