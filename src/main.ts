import { createApp } from '@ighx/mana';
import App from './App';

import '../tests/compile';

const app = createApp(App);

app.mount('#app');
