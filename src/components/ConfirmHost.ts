/*
 * Shows confirmStore's question (S4, S10) as a native <dialog> (C15): an
 * alertdialog with its title and text, Cancel (or what the question calls
 * it) and the confirming button, red for something that can't be undone.
 * Closing it any other way (Escape, ×) answers no. It's in App, beside the
 * toasts, so any page can ask.
 */
import { defineComponent, ref, watch } from "@ighx/mana";

import { useConfirm } from "@/stores/confirm";

export default defineComponent({
  name: "ConfirmHost",
  setup() {
    const confirmStore = useConfirm();
    const open = ref(false);

    // The question opens the dialog, and the answer closes it; the dialog closing itself is a no.
    watch(() => confirmStore.current, question => open.value = question != null);
    watch(open, isOpen => {
      if(!isOpen && confirmStore.current)
        confirmStore.answer(false);
    });

    return {
      confirmStore,
      open,
    };
  },
  template: /* HTML */ `
<dialog class="dialog" role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-text" m-model="open">
  <div class="dialog-head">
    <h2 id="confirm-title">{{ confirmStore.current?.title }}</h2>
    <button type="button" class="close" aria-label="Close" @click="confirmStore.answer(false)">×</button>
  </div>

  <div class="dialog-body">
    <p class="dialog-text" id="confirm-text">{{ confirmStore.current?.text }}</p>
  </div>

  <div class="dialog-foot">
    <div class="spacer"></div>
    <button type="button" class="btn" @click="confirmStore.answer(false)">{{ confirmStore.current?.cancel ?? "Cancel" }}</button>
    <button type="button" class="btn" :class="{ danger: confirmStore.current?.danger, primary: !confirmStore.current?.danger }" @click="confirmStore.answer(true)">{{ confirmStore.current?.confirm }}</button>
  </div>
</dialog>
`,
});
