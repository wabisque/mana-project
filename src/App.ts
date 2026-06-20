import { reactive, type ComponentDefinition } from '@ighx/mana';
import Counter from './components/Counter';

export default {
  setup() {
    const form = reactive({
      email: '',
      password: ''
    });

    return { form };
  },
  template: /*html*/`<form class="card" @submit.prevent>
    <h2 class="title">Login</h2>
    <input class="field" type="email" placeholder="Email" m-model="form.email">
    <input class="field" type="password" placeholder="Password" m-model="form.password">
    <button class="submit">Login</button>
    {{form}}
    <counter/>
  </form>`,
  components: {
    Counter,
  }
} satisfies ComponentDefinition;
