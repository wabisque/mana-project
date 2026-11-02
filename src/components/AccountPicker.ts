/*
 * A searchable account picker (C16): type a name or code, choose from the
 * matches, grouped by type. `<AccountPicker id="line-1-account" m-model="accountId" />`
 * fills a number, the chosen account's id (undefined for none). It lists the
 * accounts in the accounts store, archived ones left out (G5).
 *
 * It follows the ARIA combobox pattern: focus stays in the text field
 * (role="combobox"), and the list is a listbox with a group per type. Arrow
 * keys open it and move the active option (aria-activedescendant), Enter picks
 * it, Escape closes it. Typing only filters: leaving the field without picking
 * puts back the account that was chosen (or nothing). `clearable` adds a ×
 * that clears the choice, for a filter.
 *
 * The list is teleported to <body> (C7), so no container clips it, and placed
 * over the field from the field's box (a template ref, C17), under it, or
 * above it when there isn't room below; it follows scrolling and resizing
 * while it's open.
 *
 * Props: id (the field's, required), modelValue, placeholder, clearable, and
 * invalid (marks the field aria-invalid) with describedby (its hint or error).
 */
import { computed, defineComponent, onUnmounted, ref, useTemplateRef, watch } from "@ighx/mana";

import { ACCOUNT_TYPE_ORDER, ACCOUNT_TYPES, accountLabel } from "@/accounts";
import type { Account } from "@/api";
import { useAccounts } from "@/stores/accounts";

// The list's height at most, its width at least, and the gap between it and the field (or the window's
// edge), in pixels.
const LIST_HEIGHT = 260;
const MIN_WIDTH = 260;
const GAP = 4;

export default defineComponent({
  name: "AccountPicker",
  props: {
    id: { type: String, required: true },
    modelValue: { type: Number, model: true },
    placeholder: { type: String },
    clearable: { type: Boolean },
    invalid: { type: Boolean },
    describedby: { type: String },
  },
  setup(props) {
    const accountsStore = useAccounts();
    const field = useTemplateRef("field", HTMLInputElement);

    const open = ref(false);
    const typing = ref(false);
    const text = ref("");
    const active = ref(0);
    const place = ref<Record<string, string>>({});

    const chosen = computed(() => accountsStore.find(props.modelValue ?? null));
    const query = computed(() => typing.value ? text.value.trim().toLowerCase() : "");

    // The matches, by type, in the chart's order (sub-type, then code); each option's id, and its label in
    // three parts around what matched, so the template can mark it.
    const groups = computed(() => {
      const accounts = (accountsStore.chart.data?.accounts ?? []).filter(account => !account.archived);
      let index = 0;

      return ACCOUNT_TYPE_ORDER.map(type => {
        const { label, subTypes } = ACCOUNT_TYPES[type];
        const options = accounts
          .filter(account => account.type == type)
          .filter(account => !query.value || account.name.toLowerCase().includes(query.value) || (account.code ?? "").startsWith(query.value))
          .sort((a, b) => subTypes.indexOf(a.subType) - subTypes.indexOf(b.subType) || (a.code ?? "").localeCompare(b.code ?? ""))
          .map(account => {
            const at = query.value ? account.name.toLowerCase().indexOf(query.value) : -1;

            return {
              account,
              index: index++,
              id: `${props.id}-option-${account.id}`,
              code: account.code ?? "",
              before: at < 0 ? account.name : account.name.slice(0, at),
              match: at < 0 ? "" : account.name.slice(at, at + query.value.length),
              after: at < 0 ? "" : account.name.slice(at + query.value.length),
            };
          });

        return { type, label, options };
      }).filter(group => group.options.length);
    });

    const options = computed(() => groups.value.flatMap(group => group.options));
    const activeId = computed(() => open.value ? options.value[active.value]?.id ?? null : null);

    // What the field shows when nobody's typing: the chosen account.
    watch(chosen, account => {
      if(!typing.value)
        text.value = account ? accountLabel(account) : "";
    }, { immediate: true });

    // Under the field, or above it when there's more room there; fixed to the window, so it's measured
    // again as the page scrolls or resizes.
    function measure() {
      const box = field.value?.getBoundingClientRect();

      if(!box)
        return;

      const below = window.innerHeight - box.bottom;
      const above = box.top;
      // At least as wide as the field (and 260 pixels), but not past the window's right edge.
      const wide = Math.min(Math.max(box.width, MIN_WIDTH), window.innerWidth - GAP * 2);
      const left = `${Math.max(GAP, Math.min(box.left, window.innerWidth - wide - GAP))}px`;
      const width = `${wide}px`;

      place.value = below < LIST_HEIGHT + GAP && above > below
        ? { left, bottom: `${window.innerHeight - box.top + GAP}px`, width, maxHeight: `${Math.min(LIST_HEIGHT, above - GAP * 2)}px` }
        : { left, top: `${box.bottom + GAP}px`, width, maxHeight: `${Math.min(LIST_HEIGHT, Math.max(below - GAP * 2, 120))}px` };
    }

    function show() {
      if(open.value)
        return;

      open.value = true;
      active.value = Math.max(0, options.value.findIndex(option => option.account.id == props.modelValue));
      measure();
      window.addEventListener("scroll", measure, true);
      window.addEventListener("resize", measure);
    }

    function hide() {
      open.value = false;
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    }

    // Leaving without picking: the chosen account again.
    function revert() {
      typing.value = false;
      text.value = chosen.value ? accountLabel(chosen.value) : "";
      hide();
    }

    function pick(account: Account) {
      props.modelValue = account.id;
      typing.value = false;
      text.value = accountLabel(account);
      hide();
    }

    function clear() {
      props.modelValue = undefined;
      typing.value = false;
      text.value = "";
      field.value?.focus();
    }

    function input(value: string) {
      text.value = value;
      typing.value = true;
      active.value = 0;
      show();
    }

    function move(by: number) {
      if(!open.value)
        return show();

      const count = options.value.length;

      if(count)
        active.value = (active.value + by + count) % count;
    }

    function enter() {
      const option = options.value[active.value];

      if(open.value && option)
        pick(option.account);
    }

    // The active option stays in view as it moves.
    watch(activeId, id => {
      const element = id ? document.getElementById(id) : null;

      if(element && typeof element.scrollIntoView == "function")
        element.scrollIntoView({ block: "nearest" });
    });

    onUnmounted(hide);

    return {
      activeId,
      clear,
      enter,
      groups,
      hide,
      input,
      move,
      open,
      pick,
      place,
      query,
      revert,
      show,
      text,
    };
  },
  template: /* HTML */ `
<div class="picker" :class="{ open }">
  <input
    ref="field"
    type="text"
    role="combobox"
    autocomplete="off"
    aria-autocomplete="list"
    :id="id"
    :aria-expanded="open ? 'true' : 'false'"
    :aria-controls="id + '-list'"
    :aria-activedescendant="activeId"
    :aria-invalid="invalid ? 'true' : null"
    :aria-describedby="describedby"
    :placeholder="placeholder"
    :value="text"
    @input="input($event.target.value)"
    @click="show()"
    @keydown.down.prevent="move(1)"
    @keydown.up.prevent="move(-1)"
    @keydown.enter="open && $event.preventDefault(); enter()"
    @keydown.esc="open && $event.preventDefault(); revert()"
    @blur="revert()"
  >
  <button type="button" class="picker-clear" aria-label="Clear" m-if="clearable && modelValue != null" @click="clear()">×</button>
  <span class="caret" aria-hidden="true" m-else>{{ open ? "▲" : "▼" }}</span>

  <Teleport to="body">
    <div class="listbox" role="listbox" :id="id + '-list'" :style="place" m-if="open" @mousedown.prevent>
      <div role="group" m-for="group in groups" :key="group.type" :aria-labelledby="id + '-group-' + group.type">
        <div class="group" role="presentation" :id="id + '-group-' + group.type">{{ group.label }}</div>
        <div
          role="option"
          m-for="option in group.options"
          :key="option.id"
          :id="option.id"
          :aria-selected="option.id == activeId ? 'true' : 'false'"
          @click="pick(option.account)"
        ><span class="code">{{ option.code }}</span><span>{{ option.before }}<mark m-if="option.match">{{ option.match }}</mark>{{ option.after }}</span></div>
      </div>
      <div class="none" role="presentation" m-if="!groups.length">No accounts match “{{ text }}”.</div>
    </div>
  </Teleport>
</div>
`,
});
