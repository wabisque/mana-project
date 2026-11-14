/*
 * Root component: whichever page the current route shows (C5), the toasts
 * (A4), and the confirmation dialog any page can ask through (S4). The routes and their guard are in src/router/; app-wide state
 * (the signed-in user, toasts) is in src/stores/.
 */
import { defineComponent } from "@ighx/mana";

import ConfirmHost from "@/components/ConfirmHost.mana";
import ToastHost from "@/components/ToastHost.mana";

export default defineComponent({
  components: {
    ConfirmHost,
    ToastHost,
  },
  template: /* HTML */ `
<RouterView />
<ToastHost />
<ConfirmHost />
`,
});
