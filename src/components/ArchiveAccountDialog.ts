/*
 * The confirmation before an account goes (G5), over the account's page or
 * its Edit page:
 * `<ArchiveAccountDialog m-model="open" :account-id="id" />`. An account
 * with entries is archived (hidden from the list and from pickers, kept in
 * the history and reports, restorable); one without is deleted for good. The
 * system's own accounts never get here.
 * It's a native <dialog> opened through m-model (C15), an alertdialog, so a
 * screen reader reads out what's about to happen. A refusal from the API
 * shows as a toast (A4). Once done it closes and emits "archived" with the
 * archived account, or "deleted" with the one that's gone.
 */
import { computed, defineComponent, ref } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import { useAccounts } from "@/stores/accounts";
import { useToasts } from "@/stores/toasts";

export default defineComponent({
  name: "ArchiveAccountDialog",
  props: {
    modelValue: { type: Boolean, model: true },
    accountId: { type: Number },
  },
  emits: ["archived", "deleted"],
  setup(props, { emit }) {
    const accountsStore = useAccounts();
    const toastStore = useToasts();
    const busy = ref(false);

    const account = computed(() => accountsStore.find(props.accountId ?? null));
    const deleting = computed(() => account.value?.hasEntries === false);
    const title = computed(() => `${deleting.value ? "Delete" : "Archive"} ${account.value?.name ?? "this account"}?`);
    const confirmLabel = computed(() => {
      if(deleting.value)
        return busy.value ? "Deleting…" : "Delete";

      return busy.value ? "Archiving…" : "Archive";
    });

    function close() {
      props.modelValue = false;
    }

    async function confirm() {
      const current = account.value;

      if(!current)
        return;

      const removing = deleting.value;

      busy.value = true;

      try {
        if(removing) {
          await accountsStore.remove(current.id);
          close();
          emit("deleted", current);
        } else {
          const archived = await accountsStore.archive(current.id);

          close();
          emit("archived", archived);
        }
      } catch(error) {
        toastStore.error(removing ? "Couldn't delete the account" : "Couldn't archive the account", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    return {
      busy,
      close,
      confirm,
      confirmLabel,
      deleting,
      title,
    };
  },
  template: /* HTML */ `
<dialog class="dialog" role="alertdialog" aria-labelledby="archive-account-title" aria-describedby="archive-account-text" m-model="modelValue">
  <div class="dialog-head">
    <h2 id="archive-account-title">{{ title }}</h2>
    <button type="button" class="close" aria-label="Close" @click="close()">×</button>
  </div>

  <div class="dialog-body">
    <p class="dialog-text" id="archive-account-text" m-if="deleting">It has no entries, so it'll be removed for good.</p>
    <p class="dialog-text" id="archive-account-text" m-else>It'll be hidden from your accounts and from account pickers. Its entries stay in your history and reports, and you can restore it from Show archived.</p>
  </div>

  <div class="dialog-foot">
    <div class="spacer"></div>
    <button type="button" class="btn" @click="close()">Cancel</button>
    <button type="button" class="btn danger" :disabled="busy" @click="confirm()">{{ confirmLabel }}</button>
  </div>
</dialog>
`,
});
