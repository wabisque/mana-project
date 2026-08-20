import { defineComponent, ref } from '@ighx/mana';

export default defineComponent({
  setup() {
    const count = ref(0);

    function decrement() {
      count.value--;
    }

    return { count, decrement };
  },
  template: /*html*/`<h1>Count is: {{ count }}</h1>
  
  <button type="button" @click="decrement">Decrement -1</button>
  <button type="button" @click="count++">Increment +1</button>`,
});
