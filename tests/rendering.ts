import { Environment, Lexer, Parser } from '@ighx/mana';

const template = `Hello world! My name is {{ name }}
<!-- Here's a comment -->
<a :class="activeClass" href="https://google.com" disabled>Visit Google</a>`;
const environment = new Environment(
  {
    components: {},
    directives: {},
  },
  {
    components: {},
    directives: {},
  },
);
const lexer = new Lexer(template, environment);
const tokens = lexer.execute();

console.log('[TOKENS]:', tokens);

const parser = new Parser(tokens);
const nodes = parser.execute();

console.log('[NODES]:', nodes);
