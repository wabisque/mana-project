/*
 * Root component: whichever page the current route shows (C5), and the
 * toasts (A4). The routes and their guard are in src/router/; app-wide state
 * (the signed-in user, toasts) is in src/stores/.
 */
import { defineComponent } from "@ighx/mana";

import ToastHost from "@/components/ToastHost";

export default defineComponent({
  components: {
    ToastHost,
  },
  template: /* HTML */ `
<RouterView />
<ToastHost />
`,
});
