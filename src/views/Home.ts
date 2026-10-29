/*
 * The landing page after sign-in, at /: a placeholder until the dashboard is
 * designed, inside the signed-in layout (top bar, confirmation banner).
 */
import { defineComponent } from "@ighx/mana";

import AppLayout from "@/components/AppLayout";

export default defineComponent({
  components: {
    AppLayout,
  },
  template: /* HTML */ `
<AppLayout>
  <div class="content">
    <div class="placeholder">
      <h1>Dashboard: not designed yet</h1>
    </div>
  </div>
</AppLayout>
`,
});
