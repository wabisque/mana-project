/*
 * How many notifications the signed-in user hasn't read, and has in all (H32), for the bell: asked of the API when the frame of the signed-in
 * pages shows, when the user goes to another page, every minute and when the tab comes back to the front, so one that arrives while they
 * work is counted soon enough — there's no push, and one a minute is cheap. A failure is quiet: the bell keeps the last count, and the page of notifications
 * says if it can't load. Reading and deleting from the page tell it, so the count doesn't wait for the next ask.
 */
import { defineStore, ref } from "@mana-js/mana";

import * as api from "@/api/notifications";

export const useNotifications = defineStore("notifications", () => {
  const unread = ref(0);
  const total = ref(0);

  async function refresh() {
    try {
      const { unread: count, total: all } = await api.notifications({ perPage: 1 });

      unread.value = count;
      total.value = all;
    } catch {
      // The bell isn't worth an error toast: the count stays as it was.
    }
  }

  // The counts as a page has just seen them.
  function set(count: number, all: number) {
    unread.value = count;
    total.value = all;
  }

  return { unread, total, refresh, set };
});
