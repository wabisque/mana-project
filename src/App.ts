/*
 * Root component: whichever page the current route shows (C5). The routes
 * and their guard are in src/router/; the signed-in user is in
 * src/session.ts.
 */
import { defineComponent } from "@ighx/mana";

export default defineComponent({
  template: /* HTML */ `<RouterView />`,
});
