/*
 * Asks before a form's changes are lost (S4): leaving its page within Ledger
 * asks in a dialog (a leave guard, C18), and reloading or closing the tab
 * gets the browser's own prompt (beforeunload, which no router sees). Called
 * in a page's setup() with what says whether there are changes:
 *   useUnsavedChanges(() => form.name != saved.name)
 */
import { onBeforeRouteLeave, onUnmounted } from "@mana-js/mana";

import { useConfirm } from "@/stores/confirm";

export function useUnsavedChanges(changed: () => boolean) {
  const confirmStore = useConfirm();

  onBeforeRouteLeave(() => !changed() || confirmStore.ask({
    title: "Leave without saving?",
    text: "Your changes on this page haven't been saved. If you leave, they're lost.",
    confirm: "Leave",
    cancel: "Stay",
  }));

  function unload(event: BeforeUnloadEvent) {
    if(changed())
      event.preventDefault();
  }

  window.addEventListener("beforeunload", unload);
  onUnmounted(() => window.removeEventListener("beforeunload", unload));
}
