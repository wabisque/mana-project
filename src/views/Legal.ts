/*
 * The terms of service and the privacy policy, at /terms and /privacy (A7):
 * placeholders until the documents are written. The route's meta gives the
 * title. Open to anyone, signed in or not.
 */
import { computed, defineComponent, useRoute } from "@ighx/mana";

import AppLogo from "@/components/AppLogo.mana";

export default defineComponent({
  components: {
    AppLogo,
  },
  setup() {
    const route = useRoute();
    const title = computed(() => typeof route.meta.title == "string" ? route.meta.title : "Legal");

    return {
      title,
    };
  },
  template: /* HTML */ `
<div class="auth">
  <AppLogo />

  <h1>{{ title }}</h1>

  <p class="lead">This document hasn't been written yet.</p>

  <p class="switch">
    <RouterLink to="/">Back to Ledger</RouterLink>
  </p>
</div>
`,
});
