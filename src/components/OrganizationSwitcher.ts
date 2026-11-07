/*
 * The organization you're working in, in the top bar (S12): its name opens a
 * menu of your organizations, with your role in each (S5, S6), then New
 * organization. Choosing another opens its dashboard; AppLayout keys its pages
 * by organization (C19), so nothing of the last one stays. The dashboard is
 * reached first, so a page with unsaved changes can ask before anything goes
 * (S4).
 *
 * It follows the ARIA menu button pattern: the button says it has a menu and
 * whether it's open; opening it (a click, Enter, Space or the arrow keys)
 * focuses the current organization (or the last item, for the up arrow); the
 * arrow keys move between the items, Home and End go to the first and last,
 * Escape closes it and returns to the button, and Tab or a click elsewhere
 * closes it.
 */
import { defineComponent, onUnmounted, ref, useRoute, useRouter, useTemplateRef, watch } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import { ROLES } from "@/shared/roles";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";

export default defineComponent({
  name: "OrganizationSwitcher",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const sessionStore = useSession();
    const toastStore = useToasts();
    const root = useTemplateRef("root", HTMLElement);
    const button = useTemplateRef("button", HTMLElement);
    const menu = useTemplateRef("menu", HTMLElement);

    const open = ref(false);
    const switching = ref(false);
    // The item to focus once the menu is on the page: the current organization's, or one at an index.
    let wanted: number | null = null;

    function items() {
      return [...menu.value?.querySelectorAll("button") ?? []];
    }

    // A click outside the switcher closes it.
    function outside(event: PointerEvent) {
      if(event.target instanceof Node && !root.value?.contains(event.target))
        close(false);
    }

    // Opens the menu, to focus the current organization, or the item at `index`, once it's on the page
    // (after the handler that opened it, R5).
    function show(index: number | null = null) {
      wanted = index;
      open.value = true;
      document.addEventListener("pointerdown", outside);
    }

    watch(menu, element => {
      if(!element)
        return;

      const all = items();
      const current = all.findIndex(item => item.getAttribute("aria-checked") == "true");

      all.at(wanted ?? Math.max(current, 0))?.focus();
    });

    function close(refocus: boolean) {
      open.value = false;
      document.removeEventListener("pointerdown", outside);

      if(refocus)
        button.value?.focus();
    }

    function toggle() {
      if(open.value)
        close(true);
      else
        show();
    }

    // The keys inside the open menu.
    function move(event: KeyboardEvent) {
      const all = items();
      const index = all.findIndex(item => item == document.activeElement);
      const target = {
        ArrowDown: (index + 1) % all.length,
        ArrowUp: (index - 1 + all.length) % all.length,
        Home: 0,
        End: all.length - 1,
      }[event.key];

      if(target !== undefined) {
        event.preventDefault();
        all[target]?.focus();
      } else if(event.key == "Escape") {
        event.preventDefault();
        close(true);
      } else if(event.key == "Tab") {
        close(false);
      }
    }

    // Opens the organization's dashboard: the dashboard first, so a page with unsaved changes can ask, then
    // the switch, which starts the pages afresh (C19).
    async function choose(id: number) {
      close(true);

      if(id == sessionStore.organization?.id || switching.value)
        return;

      if(route.name != "dashboard" && !await router.push({ name: "dashboard" }))
        return;

      switching.value = true;

      try {
        await sessionStore.switchOrganization(id);
      } catch(error) {
        toastStore.error("Couldn't switch organization", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        switching.value = false;
      }
    }

    function create() {
      close(false);
      void router.push({ name: "organizations.create" });
    }

    onUnmounted(() => document.removeEventListener("pointerdown", outside));

    return {
      ROLES,
      choose,
      create,
      move,
      open,
      sessionStore,
      show,
      switching,
      toggle,
    };
  },
  template: /* HTML */ `
<div class="switcher" ref="root">
  <button type="button" class="switcher-button" ref="button" aria-haspopup="menu" aria-controls="switcher-menu" :aria-expanded="open ? 'true' : 'false'" :aria-busy="switching ? 'true' : 'false'" @click="toggle()" @keydown.down.prevent="show()" @keydown.up.prevent="show(-1)">
    <span>{{ sessionStore.organization?.name }}</span>
    <span class="caret" aria-hidden="true">▾</span>
  </button>
  <ul class="switcher-menu" id="switcher-menu" role="menu" aria-label="Your organizations" ref="menu" m-if="open" @keydown="move">
    <li role="none" m-for="organization in sessionStore.user?.organizations ?? []" :key="organization.id">
      <button type="button" role="menuitemradio" tabindex="-1" :aria-checked="organization.id == sessionStore.organization?.id ? 'true' : 'false'" @click="choose(organization.id)">
        <span>{{ organization.name }}</span>
        <span class="role">{{ ROLES[organization.role].label }}</span>
      </button>
    </li>
    <li class="sep" role="separator"></li>
    <li role="none">
      <button type="button" role="menuitem" tabindex="-1" @click="create()">New organization</button>
    </li>
  </ul>
</div>
`,
});
