import { ref, type ComponentDefinition } from '@ighx/mana';

export default {
  setup() {
    const count = ref(0);

    return { count };
  },
  template: /*html*/`<button type="button" @click="count++">Count is: {{count}}</button>`,
} satisfies ComponentDefinition;
