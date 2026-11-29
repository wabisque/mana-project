/*
 * Timers that don't keep a process alive: in Node (a suite) an interval or a timeout does, and the suite would never end; in a browser
 * they're numbers, with nothing to do.
 */

// The timer, set not to hold a Node process open.
export function unreffed<T>(timer: T): T {
  if(typeof timer == "object" && timer !== null && "unref" in timer && typeof timer.unref == "function")
    Reflect.apply(timer.unref, timer, []);

  return timer;
}
