/*
 * Keeps the unread count of the signed-in user's notifications current while a frame shows (H32, H38): asked when it appears; then told as it
 * happens — the API pushes each notification to the user's private channel (`private-user.7`), and the bell asks again — and when the connection
 * to the server is made, or made again after a loss, for what came while it was down. With no connection (a server without the push, a
 * browser that can't), it asks every minute as it used to, and whenever the browser tab comes back to the front: someone who was away may have
 * been told a good deal. The timer doesn't keep a Node process alive (a test), and nothing's left running once the frame is gone.
 */
import { onMounted, onUnmounted } from "@mana-js/mana";

import { connected, listen, onConnect } from "@/api/realtime";
import { useNotifications } from "@/stores/notifications";
import { useSession } from "@/stores/session";
import { unreffed } from "@/utilities/timers";

export function useNotificationCount() {
  const notificationsStore = useNotifications();
  const sessionStore = useSession();
  const ask = () => void notificationsStore.refresh();
  const visible = () => {
    if(!document.hidden)
      ask();
  };
  const poll = unreffed(setInterval(() => {
    if(!connected())
      ask();
  }, 60_000));
  const stops: (() => void)[] = [];

  onMounted(() => {
    ask();
    document.addEventListener("visibilitychange", visible);

    const id = sessionStore.user?.id;

    if(id === undefined)
      return;

    stops.push(
      listen(`private-user.${id}`, event => {
        if(event == "notification")
          notificationsStore.arrive();
      }),
      // What came while there was no connection (or before it was made) is asked for, by the count and by a list that's showing.
      onConnect(() => notificationsStore.arrive()),
    );
  });

  onUnmounted(() => {
    clearInterval(poll);
    document.removeEventListener("visibilitychange", visible);

    for(const stop of stops.splice(0))
      stop();
  });
}
