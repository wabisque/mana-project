/*
 * The organization's chart of accounts (G), as a store, so the accounts list,
 * the New and Edit account dialog and an account's page share one copy.
 *
 * It loads with resource() while someone is signed in, and again when the
 * organization they're working in changes (C19: it reads its id). After a change (a save,
 * archiving, restoring, deleting, marking it reviewed) it reloads, so every page shows the chart
 * as the API now has it; while it reloads, the last chart stays on screen.
 */
import { defineStore, resource } from "@mana-js/mana";

import * as api from "@/api/books";
import type { AccountInput } from "@/api/types";
import { useSession } from "@/stores/session";

export const useAccounts = defineStore("accounts", () => {
  const sessionStore = useSession();

  const chart = resource(() => sessionStore.organization?.id == null ? null : api.accounts());

  // The account with `id`, as the chart has it, or null.
  function find(id: number | null) {
    return chart.data?.accounts.find(account => account.id == id) ?? null;
  }

  async function create(input: AccountInput) {
    const account = await api.createAccount(input);

    chart.reload();

    return account;
  }

  async function update(id: number, input: AccountInput) {
    const account = await api.updateAccount(id, input);

    chart.reload();

    return account;
  }

  async function archive(id: number) {
    const account = await api.archiveAccount(id);

    chart.reload();

    return account;
  }

  async function restore(id: number) {
    const account = await api.restoreAccount(id);

    chart.reload();

    return account;
  }

  // Deletes an account (one with no entries).
  async function remove(id: number) {
    await api.deleteAccount(id);

    chart.reload();
  }

  // Done reviewing the chart started from a template (G10).
  async function markReviewed() {
    await api.markChartReviewed();

    chart.reload();
  }

  return {
    archive,
    chart,
    create,
    find,
    markReviewed,
    remove,
    restore,
    update,
  };
});
