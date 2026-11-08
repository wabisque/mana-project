/*
 * Waits until something is true of the page: `condition` is asked at once,
 * then every few milliseconds. For what settle() can't see: a page part-way
 * through loading, or a search waiting for typing to pause before it asks.
 * Gives up after `timeout` ms without failing: the next check then fails,
 * saying what it found.
 */
export async function until(condition, timeout = 2000) {
  const end = Date.now() + timeout;

  while(!condition() && Date.now() < end)
    await new Promise(resolve => setTimeout(resolve, 5));
}
