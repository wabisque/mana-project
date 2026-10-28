import { createApp } from "@ighx/mana";

import App from "@/App";
import router from "@/router";

import "@/assets/styles/main.css";

const app = createApp(App);

app.use(router);

app.mount("#app");
