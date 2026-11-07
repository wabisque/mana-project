/*
 * The confirmation before an entry is deleted (T5), over its page:
 * `<DeleteEntryDialog m-model="open" :entry-id="id" :reference="…" :summary="…" />`.
 * It says what deleting does — the amounts come off every account the entry
 * touches, for good — and deletes it once confirmed.
 * A native <dialog> opened through m-model (C15), an alertdialog. A refusal
 * from the API shows as a toast (A4). Once deleted, the accounts store
 * reloads (their balances changed), the dialog closes, and it emits
 * "deleted".
 */
import { computed, defineComponent, ref } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import * as api from "@/api/stub";
import { useAccounts } from "@/stores/accounts";
import { useToasts } from "@/stores/toasts";

export default defineComponent({
  name: "DeleteEntryDialog",
  props: {
    modelValue: { type: Boolean, model: true },
    entryId: { type: Number, required: true },
    reference: { type: String, required: true },
    summary: { type: String, required: true },
  },
  emits: ["deleted"],
  setup(props, { emit }) {
    const accountsStore = useAccounts();
    const toastStore = useToasts();
    const busy = ref(false);

    const label = computed(() => busy.value ? "Deleting…" : "Delete");

    function close() {
      props.modelValue = false;
    }

    async function confirm() {
      busy.value = true;

      try {
        await api.deleteEntry(props.entryId);
        accountsStore.chart.reload();
        close();
        emit("deleted");
      } catch(error) {
        toastStore.error("Couldn't delete the entry", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    return {
      busy,
      close,
      confirm,
      label,
    };
  },
  template: /* HTML */ `
<dialog class="dialog" role="alertdialog" aria-labelledby="delete-entry-title" aria-describedby="delete-entry-text" m-model="modelValue">
  <div class="dialog-head">
    <h2 id="delete-entry-title">Delete {{ reference }}?</h2>
    <button type="button" class="close" aria-label="Close" @click="close()">×</button>
  </div>

  <div class="dialog-body">
    <p class="dialog-text" id="delete-entry-text">{{ summary }}. Its amounts come off every account it touches. This can't be undone.</p>
  </div>

  <div class="dialog-foot">
    <div class="spacer"></div>
    <button type="button" class="btn" @click="close()">Cancel</button>
    <button type="button" class="btn danger" :disabled="busy" @click="confirm()">{{ label }}</button>
  </div>
</dialog>
`,
});
