/*
 * Hex's WebSocket server (hex-project's `websockets:start`), faked for a suite: `WebSocket` is a stand-in that never opens by itself — no server
 * answering, as it is where the push isn't set up — until a suite accepts it, as the server does (`accept()`: the connection is open and
 * says who it is), pushes to it (`push(channel, event, data)`), or drops it (`drop()`). What the page sent is in `sent`, each message as
 * JSON. The API's `POST /api/broadcasting/auth` is answered for any private channel, and `authorised` says which were asked. No suite
 * makes a real connection, and none keeps Node alive.
 */
export function useFakeSocket({ post }) {
  const sockets = [];
  const authorised = [];

  class FakeSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    readyState = 0;
    sent = [];
    #listeners = new Map();

    constructor(url) {
      this.url = url;
      sockets.push(this);
    }

    addEventListener(type, listener) {
      this.#listeners.set(type, [...this.#listeners.get(type) ?? [], listener]);
    }

    send(text) {
      if(this.readyState != 1)
        throw new Error("The socket isn't open.");

      this.sent.push(JSON.parse(text));
    }

    close() {
      this.drop();
    }

    // As the server does: the connection is open and says its id and how often it wants to hear from the page.
    accept(id = "123.456", activityTimeout = 30) {
      this.readyState = 1;
      this.push(undefined, "hex:connection_established", { socket_id: id, activity_timeout: activityTimeout });
    }

    // Something the server sends: on a channel, an event and its data.
    push(channel, event, data) {
      this.#emit("message", { data: JSON.stringify({ event, ...channel === undefined ? {} : { channel }, data }) });
    }

    drop() {
      if(this.readyState == 3)
        return;

      this.readyState = 3;
      this.#emit("close", { code: 1006 });
    }

    #emit(type, event) {
      for(const listener of this.#listeners.get(type) ?? [])
        listener(event);
    }
  }

  globalThis.WebSocket = FakeSocket;
  post("/api/broadcasting/auth", body => {
    authorised.push(body.channel_name);

    return { json: { auth: `ledger:${body.socket_id}:${body.channel_name}` } };
  });

  return {
    sockets,
    authorised,
    get last() {
      return sockets.at(-1);
    },
    // The sockets still open or opening.
    get live() {
      return sockets.filter(one => one.readyState < 2);
    },
  };
}
