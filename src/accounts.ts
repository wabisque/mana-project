/*
 * Ledger's account types and their sub-types (G1): a fixed list, in the order
 * the chart of accounts shows them. The dashboard's figures lean on them
 * (D4): cash and bank is the asset sub-type, income and expenses the types.
 */
import type { Account, AccountType } from "@/api";

export interface AccountTypeInfo {
  // The type's group in the list ("Assets"), and one account of it ("Asset").
  label: string;
  one: string;
  subTypes: readonly string[];
  // Whether its accounts may have their own currency (G7).
  foreignCurrency: boolean;
}

export const ACCOUNT_TYPES: Readonly<Record<AccountType, AccountTypeInfo>> = {
  asset: { label: "Assets", one: "Asset", subTypes: ["Cash and bank", "Receivables", "Inventory", "Fixed assets", "Other assets"], foreignCurrency: true },
  liability: { label: "Liabilities", one: "Liability", subTypes: ["Payables", "Credit card", "Tax", "Loans", "Other liabilities"], foreignCurrency: true },
  equity: { label: "Equity", one: "Equity", subTypes: ["Owner's equity", "Retained earnings", "Other equity"], foreignCurrency: false },
  income: { label: "Income", one: "Income", subTypes: ["Operating income", "Other income"], foreignCurrency: false },
  expense: { label: "Expenses", one: "Expense", subTypes: ["Cost of sales", "Operating expenses", "Other expenses"], foreignCurrency: false },
};

// The types in the list's order.
export const ACCOUNT_TYPE_ORDER: readonly AccountType[] = ["asset", "liability", "equity", "income", "expense"];

// The first digit of each type's codes (G2): 1xxx assets, 2xxx liabilities, 3xxx equity, 4xxx income,
// 5xxx and 6xxx expenses.
const FIRST_CODE: Readonly<Record<AccountType, number>> = { asset: 1000, liability: 2000, equity: 3000, income: 4000, expense: 5000 };

// The code Ledger suggests for a new account (G2): ten on from the highest code among the sub-type's
// accounts (or, with none, the type's), skipping any that are taken.
export function suggestCode(accounts: readonly Account[], type: AccountType, subType: string) {
  const codes = (list: readonly Account[]) => list.map(account => Number(account.code)).filter(code => Number.isInteger(code) && code > 0);
  const taken = new Set(accounts.map(account => account.code));
  const own = codes(accounts.filter(account => account.type == type && account.subType == subType));
  const typed = codes(accounts.filter(account => account.type == type));
  let next = own.length ? Math.max(...own) + 10 : typed.length ? Math.max(...typed) + 10 : FIRST_CODE[type];

  while(taken.has(String(next)))
    next += 10;

  return String(next);
}

// How a picker shows an account: "1010 · GCB current account".
export function accountLabel(account: Account) {
  return account.code ? `${account.code} · ${account.name}` : account.name;
}

