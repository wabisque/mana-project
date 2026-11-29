/*
 * The chart of accounts (G), from Ledger's API (hex-project's accounts), for the organization worked in (src/api/scope.ts):
 *   accounts             the chart with each account's balance (T12), archived ones too
 *   createAccount, updateAccount, archiveAccount, restoreAccount, deleteAccount
 *                        a change, answered with the account as it now is; 422 on the field a refusal is about
 *   markChartReviewed    ticks off the dashboard checklist's "Review your chart of accounts" (D9, G10)
 * Those who record change it; a viewer is refused, 403.
 */
import { call } from "@/api/scope";
import type { Account, AccountInput, ChartOfAccounts } from "@/api/types";

export function accounts() {
  return call<ChartOfAccounts>("GET", "/accounts");
}

export function createAccount(input: AccountInput) {
  return call<Account>("POST", "/accounts", input);
}

export function updateAccount(id: number, input: AccountInput) {
  return call<Account>("PATCH", `/accounts/${id}`, input);
}

export function archiveAccount(id: number) {
  return call<Account>("POST", `/accounts/${id}/archive`);
}

export function restoreAccount(id: number) {
  return call<Account>("POST", `/accounts/${id}/restore`);
}

export function deleteAccount(id: number) {
  return call<void>("DELETE", `/accounts/${id}`);
}

export function markChartReviewed() {
  return call<void>("POST", "/chart/review");
}
