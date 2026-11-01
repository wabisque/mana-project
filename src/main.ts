import { createApp, createEvents, createStores } from "@ighx/mana";

import App from "@/App";
import { SIGNED_OUT } from "@/events";
import router from "@/router";

import "@/assets/styles/main.css";

const app = createApp(App);
const events = createEvents();

app.use(createStores());
app.use(events);
app.use(router);

// However the session ends, the user lands on the sign-in page.
events.on(SIGNED_OUT, () => void router.replace({ name: "login" }));

app.mount("#app");
