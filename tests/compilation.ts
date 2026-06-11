import { Lexer, Parser } from '@ighx/mana';
import App from '../src/App';

const source = App.template;
const lexer = new Lexer(source);
const tokens = lexer.tokenize();
const parser = new Parser(tokens, { registry: {} });
const nodes = parser.parse();

const output = document.createElement('pre');

output.textContent = `[source]: ${source}
[tokens]: ${JSON.stringify(tokens, null, 2)}
[nodes]: ${JSON.stringify(nodes, null, 2)}`;

document.body.appendChild(output);
