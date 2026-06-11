import { type ComponentDefinition } from '@ighx/mana';

export default {
  setup() {
    const count = 10;

    return { count };
  },
  template: `<counter :initial="count"/>`,
} satisfies ComponentDefinition;
