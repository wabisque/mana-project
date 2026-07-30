import { reactive, ref, type ComponentDefinition } from '@ighx/mana';
import Counter from './components/Counter';

export default {
  setup() {
    const form = reactive({
      email: '',
      password: ''
    });
    const toggle = ref(false);

    return { form, toggle };
  },
  template: /*html*/`<form class="card" @submit.prevent :['data-id']="'form-1'">
    <h2 class="title" m-bind="{'data-text': 'login', 'data-active': true, 'data-id': 3}">Login</h2>
    <input class="field" type="email" name="email" placeholder="Email" m-model="form.email">
    <input class="field" type="password" name="password" placeholder="Password" m-model="form.password">
    <button class="submit">Login</button>
    <button class="toggle" type="button" @click="toggle = !toggle">
      <span m-if="toggle">ON</span>
      <span m-else>OFF</span>
    </button>
    <pre>{{form}}</pre>
    <pre>{{toggle}}</pre>
    <counter/>
  </form>`,
  components: {
    Counter,
  }
} satisfies ComponentDefinition;
