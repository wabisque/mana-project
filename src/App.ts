import { defineComponent, ref } from '@ighx/mana';

export default defineComponent({
  template: /* html */ `<h2>Count is: {{count}}</h2>
  
<button type="button" @click="decrement"/>DECREMENT (-1)</button>
<button type="button" @click="increment"/>INCREMENT (+1)</button>
`,
  setup() {
    const count = ref(0);

    function decrement() {
      count.value--;
    }

    function increment() {
      count.value++;
    }

    return {
      count,
      decrement,
      increment,
    };
  }
});
