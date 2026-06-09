import { type ComponentDefinition, ref } from '@ighx/mana';

export default {
  setup() {
    const msg = ref('Hello World!');

    return { msg };
  },
  template: `The message reads: {{ msg }}`,
} satisfies ComponentDefinition;
