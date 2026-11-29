/*
 * The organization's tax rates (I3), as a store, so Settings › Tax rates, its
 * dialog, and the invoice and bill forms share one copy.
 *
 * It loads with resource() while someone is signed in, and again when the
 * organization they're working in changes (C19: it reads its id). After a
 * change it reloads, so every page shows the rates as the API now has them;
 * while it reloads, the last list stays on screen.
 */
import { defineStore, resource } from "@mana-js/mana";

import * as api from "@/api/books";
import type { TaxRateInput } from "@/api/types";
import { useSession } from "@/stores/session";

export const useTaxRates = defineStore("taxRates", () => {
  const sessionStore = useSession();

  const list = resource(() => sessionStore.organization?.id == null ? null : api.taxRates());

  // The rate with `id`, as the list has it, or null.
  function find(id: number | null) {
    return list.data?.find(rate => rate.id == id) ?? null;
  }

  async function create(input: TaxRateInput) {
    const rate = await api.createTaxRate(input);

    list.reload();

    return rate;
  }

  async function update(id: number, input: TaxRateInput) {
    const rate = await api.updateTaxRate(id, input);

    list.reload();

    return rate;
  }

  async function archive(id: number) {
    const rate = await api.archiveTaxRate(id);

    list.reload();

    return rate;
  }

  async function restore(id: number) {
    const rate = await api.restoreTaxRate(id);

    list.reload();

    return rate;
  }

  // Deletes a rate (one no line uses).
  async function remove(id: number) {
    await api.deleteTaxRate(id);

    list.reload();
  }

  return {
    archive,
    create,
    find,
    list,
    remove,
    restore,
    update,
  };
});
