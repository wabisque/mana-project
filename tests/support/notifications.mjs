/*
 * What the app has told the signed-in user (H32), answered as hex-project's NotificationController does, for the suites: the fake API
 * (tests/support/api.mjs) is given `/api/user/notifications` — the page with its unread count (`page`, `per_page` up to 50,
 * `unread=1`), one or all marked read, one deleted — over a list the suite fills (`add()`), newest first. Every suite has the routes, with
 * none to read, so the bell in the frame has something to ask. The real API is checked by hex-project's own tests.
 */
export function useNotificationsApi({ get, post, delete: remove }) {
  let next = 1;
  const state = {
    items: [],
    // Adds a notification, as the app would have: unread, now, saying `message`.
    add(message, { type = "InviteeJoined", read = false, at = null } = {}) {
      const id = `00000000-0000-4000-8000-${String(next++).padStart(12, "0")}`;

      state.items.unshift({ id, type, data: { message }, read_at: read ? "2026-11-02T08:00:00.000Z" : null, created_at: at ?? new Date(Date.UTC(2026, 10, 2, 8, 0, 0) + next * 1000).toISOString() });

      return id;
    },
    reset() {
      state.items = [];
    },
    unread: () => state.items.filter(one => one.read_at === null).length,
  };

  get("/api/user/notifications", (_, url) => {
    const perPage = Math.min(50, Math.max(1, Number(url.searchParams.get("per_page") ?? 25) || 25));
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
    const shown = url.searchParams.get("unread") == "1" ? state.items.filter(one => one.read_at === null) : state.items;

    return { json: { notifications: shown.slice((page - 1) * perPage, page * perPage), total: shown.length, unread: state.unread(), page, page_size: perPage } };
  });
  post("/api/user/notifications/read", () => {
    for(const one of state.items)
      one.read_at ??= "2026-11-02T09:00:00.000Z";

    return { status: 204 };
  });
  post("/api/user/notifications/{notification}/read", (_, __, params) => {
    const one = state.items.find(each => each.id == params.notification);

    if(!one)
      return { status: 404, json: { message: "That notification isn't there." } };

    one.read_at ??= "2026-11-02T09:00:00.000Z";

    return { status: 204 };
  });
  remove("/api/user/notifications/{notification}", (_, __, params) => {
    const index = state.items.findIndex(each => each.id == params.notification);

    if(index < 0)
      return { status: 404, json: { message: "That notification isn't there." } };

    state.items.splice(index, 1);

    return { status: 204 };
  });

  return state;
}
