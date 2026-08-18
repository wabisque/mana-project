import { reactive, ref, type ComponentDefinition } from '@ighx/mana';
import Counter from './components/Counter';

export default {
  setup() {
    const greetings = [
      { text: 'Hello', color: '#ff0000' },
      { text: 'Bonjour', color: '#00ff00' },
      { text: 'Hola', color: '#0000ff' },
      { text: 'Ciao', color: '#ffff00' },
      { text: 'Hallo', color: '#ff00ff' },
    ];

    const form = reactive({
      email: '',
      password: ''
    });
    const toggle = ref(false);

    return {
      greetings,
      form,
      toggle,
    };
  },
  template: /*html*/`<form class="card" @submit.prevent :['data-id']="'form-1'">
    <h2 class="title" m-bind="{'data-text': 'login', 'data-active': true, 'data-id': 3}">Login</h2>
    <input class="field" type="email" name="email" placeholder="Email" m-model="form.email"   >
    <input class="field" type="password" name="password" placeholder="Password" m-model="form.password"   />
    <button class="submit">Login</button>
    <button class="toggle" type="button" @click="toggle = !toggle">
      <span m-if="toggle">ON</span>
      <!--a comment--->
      <span m-else>OFF</span>
    </button>
    
    <pre>{{form}}</pre>
    <pre>{{toggle}}</pre>

    <div class="greeting" m-for="(greeting, index) in greetings" :style="{color: greeting.color}">
      {{index}} — {{greeting.text}}
    </div>

    <counter/>
  </form>`,
  components: {
    Counter,
  }
} satisfies ComponentDefinition;
