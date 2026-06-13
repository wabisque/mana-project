import { type ComponentDefinition } from '@ighx/mana';

export default {
  setup() {
    const count = 10;

    return { count };
  },
  template: /*html*/`
    <form class="card" @submit.prevent>
      <h2 class="title">Login</h2>
      <input class="field" type="text" placeholder="Username">
      <input class="field" type="password" placeholder="Password">
      <button class="submit">Login</button>
    </form>`
  // `<counter :initial="count"/>`,
} satisfies ComponentDefinition;
