/*
 * A placeholder titled by the route's meta, for a route with no page of its own: /settings and
 * /reports, which redirect to their first page before it shows, and any page not built yet.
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
