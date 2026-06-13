import { ref, type ComponentDefinition } from '@ighx/mana';

export default {
  setup({ attrs }) {
    const count = ref<number>(attrs.initial);

    function increment() {
      count.value++;
    }

    return { count, increment };
  },
  template: /*html*/`<button @click="increment">Count: {{ count }}</button>`,
} satisfies ComponentDefinition;
