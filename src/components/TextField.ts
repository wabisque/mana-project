/*
 * A labelled input with its error message underneath. With type="password"
 * it adds a Show/Hide toggle; each instance keeps its own revealed state, so
 * two password fields on one page toggle independently.
 *
 * Receives from its parent (C2 pending):
 *   id, name, label, type, autocomplete, placeholder   string
 *   error                                               string | undefined
 *   a two-way binding for the input's value (m-model on a component, C4)
 *
 * Bindings this template expects from setup() (R3 pending):
 *   value      the input's value; how it connects to the parent's m-model is C4
 *   revealed   boolean, owned by this component; only matters for passwords
 */
export default {
  template: /* HTML */ `
<div class="field">
  <label :for="id">{{ label }}</label>
  <div :class="{ pw: type === 'password' }">
    <input :id="id" :name="name" :type="revealed ? 'text' : type" :autocomplete="autocomplete" :placeholder="placeholder" :spellcheck="type === 'text'" :aria-describedby="id + '-error'" :aria-invalid="!!error" m-model="value">
    <button type="button" class="pw-toggle" m-if="type === 'password'" :aria-pressed="revealed" :aria-label="revealed ? 'Hide password' : 'Show password'" @click="revealed = !revealed;">{{ revealed ? 'Hide' : 'Show' }}</button>
  </div>
  <p class="error" :id="id + '-error'" m-if="error">{{ error }}</p>
</div>
`,
};
