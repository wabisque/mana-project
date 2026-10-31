/*
 * Where toasts show (A4): the top right of the window, over everything. It
 * sits in App, but renders into <body> through <Teleport> (C7), so no page's
 * overflow or stacking can hide it.
 */
import { defineComponent } from "@ighx/mana";

import { useToasts } from "@/stores/toasts";

export default defineComponent({
  setup() {
    return {
      toastStore: useToasts(),
    };
  },
  template: /* HTML */ `
<Teleport to="body">
  <div class="toasts" role="region" aria-label="Notifications">
    <div class="toast" role="alert" m-for="toast in toastStore.items" :key="toast.id">
      <div>
        <strong>{{ toast.title }}</strong>
        <p m-if="toast.text">{{ toast.text }}</p>
        <RouterLink m-if="toast.action" :to="toast.action.to">{{ toast.action.label }}</RouterLink>
      </div>
      <button type="button" aria-label="Dismiss" @click="toastStore.dismiss(toast.id)">×</button>
    </div>
  </div>
</Teleport>
`,
});
