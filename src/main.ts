import './assets/styles/base.css';

import '../tests/compilation';

import { createApp } from '@ighx/mana';
import App from './App';
import CounterComponent from './components/Counter';

const app = createApp(App);

app.component('counter', CounterComponent);

app.mount('#app');
