import { defineComponent, ref } from '@ighx/mana';

export default defineComponent({
  setup() {
    const count = ref(0);

    function decrement() {
      count.value--;
    }

    return { count, decrement };
  },
});
