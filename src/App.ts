import { type ComponentDefinition, ref } from '@ighx/mana';

export default {
  setup() {
    const count = ref(0);

    function increment() {
      count.value++;
    }

    return { count, increment };
  },
  template: `<button @click="increment">Count: {{ count }}</button>`,
} satisfies ComponentDefinition;
