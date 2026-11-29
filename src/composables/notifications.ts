/*
 * Keeps the unread count of the signed-in user's notifications current while a frame shows (H32): asked when it appears, every minute, and
 * whenever the browser tab comes back to the front — someone who was away may have been told a good deal. There's no push, so this is how
 * the bell hears. The timer doesn't keep a Node process alive (a test), and nothing's left running once the frame is gone.
 */
import { onMounted, onUnmounted } from "@mana-js/mana";

import { useNotifications } from "@/stores/notifications";

export function useNotificationCount() {
  const notificationsStore = useNotifications();
  const ask = () => void notificationsStore.refresh();
  const visible = () => {
    if(!document.hidden)
      ask();
  };
  const poll = setInterval(ask, 60_000);
  const timer: unknown = poll;

  // A timer in Node would keep the process alive; in a browser there's no such method, and nothing to do.
  if(typeof timer == "object" && timer !== null && "unref" in timer && typeof timer.unref == "function")
    Reflect.apply(timer.unref, timer, []);

  onMounted(() => {
    ask();
    document.addEventListener("visibilitychange", visible);
  });

  onUnmounted(() => {
    clearInterval(poll);
    document.removeEventListener("visibilitychange", visible);
  });
}
