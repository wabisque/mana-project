/*
 * The reports (P) and the dashboard (D), from Ledger's API (hex-project's reports and dashboard), for the organization worked
 * in (src/api/scope.ts), worked out from the entries and read by anyone in it:
 *   profitAndLoss, cashFlow, vatSummary
 *                        for a period — a preset following the fiscal year, or a custom `from` and `to` — and, if asked, the
 *                        one before or a year earlier beside it (P3, P4)
 *   balanceSheet, trialBalance
 *                        as at a day, with a month or a year earlier beside it
 *   generalLedger        a period's lines for each account, or one (`accountId`)
 *   ageing               what's owed on a side of the books, by how overdue, as at a day (P13)
 *   dashboard            the month's, quarter's or year's figures, six months, what's owed and the latest entries (D)
 */
import { call } from "@/api/scope";
import type { AgeingReport, AgeingSide, AsAtOptions, BalanceSheet, CashFlow, Dashboard, GeneralLedger, Period, ProfitAndLoss, RangeOptions, TrialBalance, VatSummary } from "@/api/types";

// What a period report is asked with.
function range(options: RangeOptions) {
  return { period: options.period, from: options.from, to: options.to, compare: options.compare == "none" ? null : options.compare };
}

export function profitAndLoss(options: RangeOptions) {
  return call<ProfitAndLoss>("GET", "/reports/profit-and-loss", undefined, range(options));
}

export function balanceSheet(options: AsAtOptions) {
  return call<BalanceSheet>("GET", "/reports/balance-sheet", undefined, { as_at: options.asAt, compare: options.compare == "none" ? null : options.compare });
}

export function trialBalance(options: AsAtOptions) {
  return call<TrialBalance>("GET", "/reports/trial-balance", undefined, { as_at: options.asAt, compare: options.compare == "none" ? null : options.compare });
}

// The general ledger of a period, or one account's; a page of its lines if `page` is given, all of them if not (the whole of it is
// what a file made of the ledger needs).
export function generalLedger(options: RangeOptions & { accountId: number | null; page?: number | null }) {
  return call<GeneralLedger>("GET", "/reports/general-ledger", undefined, { ...range({ ...options, compare: "none" }), account: options.accountId, page: options.page ?? null });
}

export function cashFlow(options: RangeOptions) {
  return call<CashFlow>("GET", "/reports/cash-flow", undefined, range(options));
}

export function vatSummary(options: RangeOptions) {
  return call<VatSummary>("GET", "/reports/vat-summary", undefined, range(options));
}

export function ageing(options: { side: AgeingSide; asAt: string | null }) {
  return call<AgeingReport>("GET", "/reports/ageing", undefined, { side: options.side, as_at: options.asAt });
}

export function dashboard(period: Period) {
  return call<Dashboard>("GET", "/dashboard", undefined, { period });
}
