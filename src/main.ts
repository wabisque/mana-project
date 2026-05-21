import { TemplateParser } from '@ighx/mana';

const parser = new TemplateParser(`Some preluded text! {{ foo.bar.baz }}
  <div
    :class="{ activeClass: isActive }"
    m-bind:type="default"
    m-bind:="error"
    m-bind="attributes"
  >
    Hello, World! My name is {{ name }}
  </div>`);
const tokens = parser.parse();

document.getElementById('output')!.innerText = JSON.stringify(tokens, null, 2);
