import { createApp, createEvents, createStores } from "@mana-js/mana";

import App from "@/App.mana";
import router from "@/router";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";

import "@/assets/styles/main.css";

void setup();

async function setup() {
  const app = createApp(App);
  const events = createEvents();

  app.use(createStores());
  app.use(events);

  // Who's signed in, asked of the API before the router's first page, so its guard knows (A8). If the API
  // can't be reached, Ledger starts signed out, saying so — once the router's there, which the toasts follow.
  const session = app.runWithContext(() => useSession());
  let reached = true;

  try {
    await session.load();
  } catch {
    session.$reset();
    reached = false;
  }

  app.use(router);

  if(!reached)
    app.runWithContext(() => useToasts()).error("Couldn't reach Ledger", "Check your connection, then reload the page.");

  // However the session ends, the user lands on the sign-in page.
  events.on("signedOut", () => void router.replace({ name: "login" }));

  app.mount("#app");
}
