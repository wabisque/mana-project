import { createApp } from "@ighx/mana";

import App from "@/App";
import router from "@/router";
import { createSession, SESSION } from "@/session";

import "@/assets/styles/main.css";

const app = createApp(App);

app.provide(SESSION, createSession());
app.use(router);

app.mount("#app");
