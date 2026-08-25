import { Scrambler } from '@ighx/mana';
import App from '../src/App.mana?raw';

const output = new Scrambler(App, source => source).execute();

console.log('[@tests/compile]:', output);
