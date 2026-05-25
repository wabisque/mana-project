import { ref, type ComponentOptions } from '@ighx/mana';

export default {
  setup(props) {
    const count = ref(props.initialCount);

    function increment() {
      count.value++;
    }

    return { count, increment };
  },
  template: `
    <div class="counter-component">
      <button @click="increment">Count is {{ count.value }}</button>
    </div>
  `
} as ComponentOptions;
