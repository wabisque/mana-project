import { ref, type ComponentDefinition } from '@ighx/mana';

export default {
  setup({ attrs }) {
    const count = ref<number>(Number(attrs.initial) || 0);

    function increment() {
      count.value++;
    }

    return { count, increment };
  },
  template: /*html*/`<button type="button" @click="increment">Count: {{ counter.count }}</button>`,
} satisfies ComponentDefinition;
