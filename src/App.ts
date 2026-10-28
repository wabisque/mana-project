/*
 * Root component: whichever page the current route shows (C5). The routes
 * and their guard are in src/router/; app-wide state (the signed-in user)
 * is in src/stores/.
 */
import { defineComponent } from "@ighx/mana";

export default defineComponent({
  template: /* HTML */ `<RouterView />`,
});
