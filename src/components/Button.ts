/*
 * A plain button.
 *
 * Its template uses the native <button>. Lowercase tags look for an element
 * before a component, so that tag can't resolve back to this component.
 *
 * Receives from its parent (C2 pending):
 *   type       "button" | "submit"
 *   label      string; a prop for now, since there's no way yet to pass markup into a component (C9)
 *   disabled   boolean
 */
export default {
  template: /* HTML */ `<button class="btn primary" :type="type" :disabled="disabled">{{ label }}</button>`,
};
