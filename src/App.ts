import type { ComponentOptions } from '@ighx/mana';
import CounterComponent from './components/CounterComponent';

export default {
  components: {
    CounterComponent,
  },
  setup() {
    const start = 5;

    return { start };
  }
} as ComponentOptions;
