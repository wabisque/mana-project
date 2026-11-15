/*
 * Questions Ledger asks before it does something (S4, S10): leaving a page
 * with unsaved changes, removing someone, transferring ownership. A page
 * awaits confirmStore.ask({ title, text, confirm }), which ConfirmHost shows
 * as a dialog (C15) and settles true or false. Asking again while a question
 * is open answers the open one no.
 */
import { defineStore, ref } from "@mana-js/mana";

export interface Confirmation {
  title: string;
  text: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
}

export const useConfirm = defineStore("confirm", () => {
  const current = ref<Confirmation | null>(null);
  // The answer the open question is waiting for.
  let settle: ((answer: boolean) => void) | null = null;

  function ask(confirmation: Confirmation) {
    answer(false);
    current.value = confirmation;

    return new Promise<boolean>(resolve => {
      settle = resolve;
    });
  }

  function answer(yes: boolean) {
    const pending = settle;

    settle = null;
    current.value = null;
    pending?.(yes);
  }

  return {
    current,
    ask,
    answer,
  };
});
