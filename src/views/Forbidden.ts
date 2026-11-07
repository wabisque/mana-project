/*
 * "You don't have access to this page" (S11): /forbidden ("forbidden"),
 * inside AppLayout, where the role middleware sends someone whose role in
 * the organization can't use the page they asked for. It says which role
 * they have, and who can change it.
 */
import { computed, defineComponent } from "@ighx/mana";

import { ROLES } from "@/shared/roles";
import { useSession } from "@/stores/session";

export default defineComponent({
  name: "Forbidden",
  setup() {
    const sessionStore = useSession();

    const role = computed(() => sessionStore.role ? ROLES[sessionStore.role].label.toLowerCase() : null);

    return {
      role,
      sessionStore,
    };
  },
  template: /* HTML */ `
<div class="page-head"><h1>You don't have access to this page</h1></div>

<div class="card form-narrow">
  <p class="card-text" m-if="role">You're {{ role == "admin" || role == "accountant" || role == "owner" ? "an" : "a" }} {{ role }} in {{ sessionStore.organization?.name }}. Its owner or an admin can change your role.</p>
  <p class="card-text" m-else>Your role in this organization doesn't include this page.</p>
  <RouterLink class="btn" :to="{ name: 'dashboard' }">Go to the dashboard</RouterLink>
</div>
`,
});
