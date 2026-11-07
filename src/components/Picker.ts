/*
 * A searchable picker (C16): type a name or code, choose from the matches,
 * grouped. `<Picker id="line-1-account" :groups="groups" noun="accounts" m-model="accountId" />`
 * fills a number, the chosen option's id (undefined for none). What it
 * chooses from is its `groups` (src/shared/picker.ts); AccountPicker and
 * ContactPicker pass them.
 *
 * It follows the ARIA combobox pattern: focus stays in the text field
 * (role="combobox"), and the list is a listbox with a group per group. Arrow
 * keys open it and move the active option (aria-activedescendant), Enter picks
 * it, Escape closes it. Typing only filters, by name or the start of a code:
 * leaving the field without picking puts back the option that was chosen (or
 * nothing). `clearable` adds a × that clears the choice, for a filter.
 *
 * The list is teleported to <body> (C7), so no container clips it, and placed
 * over the field from the field's box (a template ref, C17), under it, or
 * above it when there isn't room below; it follows scrolling and resizing
 * while it's open.
 *
 * Props: id (the field's, required), groups (required), noun (what "No …
 * match" names), modelValue, placeholder, clearable, and invalid (marks the
 * field aria-invalid) with describedby (its hint or error).
 */
import { computed, defineComponent, onUnmounted, ref, useTemplateRef, watch } from "@ighx/mana";

import { isPickerGroup, optionLabel } from "@/shared/picker";
import type { PickerOption } from "@/shared/picker";

// The list's height at most, its width at least, and the gap between it and the field (or the window's
// edge), in pixels.
const LIST_HEIGHT = 260;
const MIN_WIDTH = 260;
const GAP = 4;

export default defineComponent({
  name: "Picker",
  props: {
    id: { type: String, required: true },
    groups: { type: Array, items: isPickerGroup, required: true },
    noun: { type: String, default: "options" },
    modelValue: { type: Number, model: true },
    placeholder: { type: String },
    clearable: { type: Boolean },
    invalid: { type: Boolean },
    describedby: { type: String },
  },
  setup(props) {
    const field = useTemplateRef("field", HTMLInputElement);

    const open = ref(false);
    const typing = ref(false);
    const text = ref("");
    const active = ref(0);
    const place = ref<Record<string, string>>({});

    const chosen = computed(() => props.groups.flatMap(group => group.options).find(option => option.id == props.modelValue) ?? null);
    const query = computed(() => typing.value ? text.value.trim().toLowerCase() : "");

    // The matches, in their groups and order; each option's id, and its name in three parts around what
    // matched, so the template can mark it.
    const matches = computed(() => {
      let index = 0;

      return props.groups.map(group => ({
        key: group.key,
        label: group.label,
        options: group.options
          .filter(option => !query.value || option.name.toLowerCase().includes(query.value) || (option.code ?? "").startsWith(query.value))
          .map(option => {
            const at = query.value ? option.name.toLowerCase().indexOf(query.value) : -1;

            return {
              option,
              index: index++,
              id: `${props.id}-option-${option.id}`,
              code: option.code,
              before: at < 0 ? option.name : option.name.slice(0, at),
              match: at < 0 ? "" : option.name.slice(at, at + query.value.length),
              after: at < 0 ? "" : option.name.slice(at + query.value.length),
            };
          }),
      })).filter(group => group.options.length);
    });

    const options = computed(() => matches.value.flatMap(group => group.options));
    const activeId = computed(() => open.value ? options.value[active.value]?.id ?? null : null);

    // What the field shows when nobody's typing: the chosen option.
    watch(chosen, option => {
      if(!typing.value)
        text.value = option ? optionLabel(option) : "";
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
      active.value = Math.max(0, options.value.findIndex(match => match.option.id == props.modelValue));
      measure();
      window.addEventListener("scroll", measure, true);
      window.addEventListener("resize", measure);
    }

    function hide() {
      open.value = false;
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    }

    // Leaving without picking: the chosen option again.
    function revert() {
      typing.value = false;
      text.value = chosen.value ? optionLabel(chosen.value) : "";
      hide();
    }

    function pick(option: PickerOption) {
      props.modelValue = option.id;
      typing.value = false;
      text.value = optionLabel(option);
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
      const match = options.value[active.value];

      if(open.value && match)
        pick(match.option);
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
      hide,
      input,
      matches,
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
      <div role="group" m-for="group in matches" :key="group.key" :aria-labelledby="id + '-group-' + group.key">
        <div class="group" role="presentation" :id="id + '-group-' + group.key">{{ group.label }}</div>
        <div
          role="option"
          m-for="match in group.options"
          :key="match.id"
          :id="match.id"
          :aria-selected="match.id == activeId ? 'true' : 'false'"
          @click="pick(match.option)"
        ><span class="code" m-if="match.code !== null">{{ match.code }}</span><span>{{ match.before }}<mark m-if="match.match">{{ match.match }}</mark>{{ match.after }}</span></div>
      </div>
      <div class="none" role="presentation" m-if="!matches.length">No {{ noun }} match “{{ text }}”.</div>
    </div>
  </Teleport>
</div>
`,
});
