/*
 * The sidebar's sections that aren't built yet (Accounts, Transactions,
 * Reports, Settings): a placeholder titled by the route's meta, so the
 * sidebar has somewhere to go.
 */
import { computed, defineComponent, useRoute } from "@ighx/mana";

export default defineComponent({
  setup() {
    const route = useRoute();
    const title = computed(() => typeof route.meta.title == "string" ? route.meta.title : "This page");

    return {
      title,
    };
  },
  template: /* HTML */ `
<div class="placeholder">
  <h1>{{ title }}: not built yet</h1>
</div>
`,
});
