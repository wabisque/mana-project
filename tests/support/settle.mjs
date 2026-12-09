/*
 * Waits until the app has settled: no answer from the faked API on its way, and still none a moment later (an answer often sets off the next request), so the page shows what came back. Exact however
 * busy the machine is, where a fixed wait is a guess. Gives up after `timeout` ms without failing: the next check then fails, saying what it found.
 */
import { pending } from "./api.mjs";

export async function settle(timeout = 5000) {
  const end = Date.now() + timeout;
  let quiet = 0;

  while(quiet < 2 && Date.now() < end) {
    await new Promise(resolve => setTimeout(resolve, 5));
    quiet = pending.count == 0 ? quiet + 1 : 0;
  }
}
