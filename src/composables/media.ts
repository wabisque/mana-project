/*
 * Whether a CSS media query matches, for a component that lays something out
 * in code (the dashboard's chart): a ref that follows the query until the
 * component goes. Where there's no matchMedia (tests), it never matches.
 */
import { onUnmounted, ref } from "@mana-js/mana";

export function useMediaQuery(query: string) {
  const list = typeof window.matchMedia == "function" ? window.matchMedia(query) : null;
  const matches = ref(list?.matches ?? false);
  const update = (event: MediaQueryListEvent) => {
    matches.value = event.matches;
  };

  list?.addEventListener("change", update);
  onUnmounted(() => list?.removeEventListener("change", update));

  return matches;
}
