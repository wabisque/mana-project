import { Parser } from '@ighx/mana';

const tokens = new Parser(`
  Hello {{name}}! The output for [3!] is {{((num) => {
    let r = 1;
    for (let i = 2; i <= num; i++) r *= i;
    return r;
  })(3)}}

  <button type="button" :data-count="count.value" @click="increment">
    <span class="gbemi">{{count.value}}</span>
  </button>

  <CustomElement/>
`).parse();
const output = JSON.stringify(tokens, null, 2)
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

document.getElementById('app')!.innerHTML = `<pre>${output}</pre>`;
