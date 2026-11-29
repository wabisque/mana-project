/*
 * What Ledger's API pushes while a page is open (H38), over Hex's WebSocket server, on the page's own origin at `/ws` (Vite passes it on while
 * developing, a reverse proxy does in production): a page listens to a channel, and hears what's pushed to it.
 *   listen(channel, hear)   hears each event on a channel as (event, data), until the function it gives back is called. The first
 *                           listener opens the connection, the last one closes it.
 *   onConnect(then)         is called whenever the connection is made, again after a loss — what happened while it was down is the
 *                           page's to ask for
 *   connected()             whether the connection is up, which is when a page may stop asking now and then
 * A private channel (`private-user.7`) needs the API's say: the page asks `POST /api/broadcasting/auth` with the socket's id and the
 * channel, and what it answers goes to the server. A lost connection is made again, a little later each time (a second, two, four, up to half a
 * minute, each shortened by chance so pages don't all come back together), and the channels listened to are subscribed again. The server is
 * pinged as often as it asks, so a quiet connection isn't taken for a dead one. A browser with no WebSocket, or no server answering, hears
 * nothing — and pages go on asking, as they did.
 */
import { request } from "@/api/client";
import { unreffed } from "@/utilities/timers";

type Hear = (event: string, data: unknown) => void;

const LONGEST_WAIT = 30_000;

const listeners = new Map<string, Set<Hear>>();
const connectors = new Set<() => void>();
let socket: WebSocket | null = null;
let socketId: string | null = null;
let heartbeat: ReturnType<typeof setInterval> | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
let attempts = 0;

export function listen(channel: string, hear: Hear): () => void {
  const hearing = listeners.get(channel) ?? new Set<Hear>();
  const isNew = hearing.size == 0;

  hearing.add(hear);
  listeners.set(channel, hearing);

  if(socket === null && retry === null)
    open();
  else if(isNew && socketId !== null)
    void subscribe(channel, socketId);

  return () => {
    hearing.delete(hear);

    if(hearing.size)
      return;

    listeners.delete(channel);

    if(socketId !== null && socket?.readyState == WebSocket.OPEN)
      socket.send(JSON.stringify({ event: "hex:unsubscribe", data: { channel } }));

    if(!listeners.size)
      close();
  };
}

export function onConnect(then: () => void): () => void {
  connectors.add(then);

  return () => void connectors.delete(then);
}

export function connected(): boolean {
  return socketId !== null && socket?.readyState == WebSocket.OPEN;
}

// Closes the connection and forgets who was listening, as a suite starting over needs.
export function reset() {
  listeners.clear();
  connectors.clear();
  close();
}

function open() {
  if(typeof WebSocket == "undefined")
    return;

  const opened = new WebSocket(`${window.location.protocol == "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`);

  socket = opened;
  opened.addEventListener("message", event => {
    if(socket === opened && typeof event.data == "string")
      hear(opened, event.data);
  });
  opened.addEventListener("close", () => lost(opened));
}

// Stops, and makes no more attempts, until someone listens again.
function close() {
  const closing = socket;

  socket = null;
  stopHeartbeat();
  socketId = null;
  attempts = 0;

  if(retry !== null) {
    clearTimeout(retry);
    retry = null;
  }

  closing?.close();
}

function lost(closed: WebSocket) {
  if(socket !== closed)
    return;

  socket = null;
  socketId = null;
  stopHeartbeat();

  if(!listeners.size)
    return;

  const wait = Math.min(LONGEST_WAIT, 1000 * 2 ** attempts) * (0.5 + Math.random() / 2);

  attempts++;
  retry = unreffed(setTimeout(() => {
    retry = null;

    if(listeners.size)
      open();
  }, wait));
}

function stopHeartbeat() {
  if(heartbeat !== null) {
    clearInterval(heartbeat);
    heartbeat = null;
  }
}

function hear(from: WebSocket, text: string) {
  let message: unknown;

  try {
    message = JSON.parse(text);
  } catch {
    return;
  }

  if(typeof message != "object" || message === null || !("event" in message) || typeof message.event != "string")
    return;

  const data = "data" in message ? message.data : undefined;

  if(message.event == "hex:connection_established")
    return established(from, data);

  if(message.event.startsWith("hex:") || !("channel" in message) || typeof message.channel != "string")
    return;

  for(const each of [...listeners.get(message.channel) ?? []])
    each(message.event, data);
}

// The server has said who we are: pings as often as it asks, subscribes what's listened to, and tells those waiting that it's up.
function established(from: WebSocket, data: unknown) {
  const id = typeof data == "object" && data !== null && "socket_id" in data && typeof data.socket_id == "string" ? data.socket_id : null;
  const seconds = typeof data == "object" && data !== null && "activity_timeout" in data && typeof data.activity_timeout == "number" ? data.activity_timeout : 30;

  if(id === null)
    return;

  socketId = id;
  attempts = 0;
  stopHeartbeat();
  heartbeat = unreffed(setInterval(() => {
    if(from.readyState == WebSocket.OPEN)
      from.send(JSON.stringify({ event: "hex:ping" }));
  }, Math.max(1, seconds) * 1000));

  for(const channel of listeners.keys())
    void subscribe(channel, id);

  for(const then of [...connectors])
    then();
}

// Subscribes to a channel: a private one with what the API signs for it. One it won't sign (not theirs, or signed out) is let go.
async function subscribe(channel: string, id: string) {
  let auth: string | undefined;

  if(channel.startsWith("private-")) {
    try {
      const answer = await request("POST", "/broadcasting/auth", { socket_id: id, channel_name: channel });

      auth = typeof answer == "object" && answer !== null && "auth" in answer && typeof answer.auth == "string" ? answer.auth : undefined;
    } catch {
      return;
    }

    if(auth === undefined)
      return;
  }

  // Still the same connection, and still wanted.
  if(socketId !== id || socket?.readyState != WebSocket.OPEN || !listeners.has(channel))
    return;

  socket.send(JSON.stringify({ event: "hex:subscribe", data: auth === undefined ? { channel } : { channel, auth } }));
}
