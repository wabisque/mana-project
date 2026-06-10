import { type ComponentDefinition, ref } from '@ighx/mana';

export default {
  setup() {
    const count = ref(0);

    return { count };
  },
  template: `
    <button v-on:click="count++">Count: {{ count }}</button>
  `,
} satisfies ComponentDefinition;
