import { ref, type ComponentDefinition } from '@ighx/mana';

export default {
  setup({ attrs }) {
    const count = ref(attrs.initial as number);

    function increment() {
      count.value++;
    }

    return { count, increment };
  },
  template: `<button @click="increment">Count: {{ count }}</button>`,
} satisfies ComponentDefinition;
