import { createApp, createEvents, createStores } from "@mana-js/mana";

import App from "@/App.mana";
import router from "@/router";
// @mana:imports

import "@/assets/styles/main.css";

void setup();

async function setup() {
  const app = createApp(App);
  const events = createEvents();

  app.use(createStores());
  app.use(events);

  // @mana:setup

  app.use(router);

  // @mana:ready

  app.mount("#app");
}
