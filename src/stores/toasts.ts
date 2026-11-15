/*
 * Toasts (A4): rejections that aren't about one field (wrong credentials, an
 * expired link, a request that failed) show as a toast; field errors stay
 * under their fields. ToastHost renders them, outside the page (C7).
 *
 * A toast stays until it's dismissed, the page tries again (clear()), or the
 * app moves to another page: a page's toasts are about that page.
 */
import {
  defineStore,
  reactive,
  readonly,
  useRouter,
  watch,
} from "@mana-js/mana";

// A way on from a toast, such as "Ask for a new link" on an expired one.
export interface ToastAction {
  label: string;
  to: string;
}

export interface Toast {
  id: number;
  title: string;
  text: string | null;
  action: ToastAction | null;
}

export const useToasts = defineStore("toasts", () => {
  const router = useRouter();
  const items = reactive<Toast[]>([]);
  let next = 1;

  // Shows an error and returns its id, for dismiss().
  function error(title: string, text: string | null = null, action: ToastAction | null = null) {
    const id = next++;

    items.push({ id, title, text, action });

    return id;
  }

  function dismiss(id: number) {
    const index = items.findIndex(toast => toast.id == id);

    if(index != -1)
      items.splice(index, 1);
  }

  function clear() {
    items.splice(0);
  }

  // A page's toasts go with it.
  watch(() => router.route.path, () => clear());

  return {
    items: readonly(items),
    error,
    dismiss,
    clear,
  };
});
