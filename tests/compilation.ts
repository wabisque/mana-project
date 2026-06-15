import { Environment, Lexer, Parser } from '@ighx/mana';
import App from '../src/App';
import CounterComponent from '../src/components/Counter';

const source = App.template;
const lexer = new Lexer(source);
const tokens = lexer.tokenize();
const parser = new Parser(tokens, new Environment({ components: { 'counter': CounterComponent } }));
const nodes = parser.parse();

const output = document.createElement('pre');

output.textContent = `[source]: ${source}
[tokens]: ${JSON.stringify(tokens, null, 2)}
[nodes]: ${JSON.stringify(nodes, null, 2)}`;

output.style.fontFamily = 'monospace';

document.body.appendChild(output);
