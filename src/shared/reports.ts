/*
 * What Ledger's reports (P) share: what a report covers, kept in the URL's
 * query (P3–P5) — `?period=last-month&compare=previous&summary=1`, or
 * `?as-at=2026-11-02`, and the general ledger's `account` — read and written here, and the rows a statement's
 * sections make, by type, sub-type and account, with Summary and Show zero
 * balances applied (P5), for ReportTable.
 */
import type { ReportCompare, ReportPeriod, StatementSection } from "@/api/stub";
import type { ReportSheet } from "@/exports/sheet";
import { percentChange } from "@/utilities/format";
import { dateParam, queryOf } from "@/utilities/query";

export const REPORT_PERIODS: readonly { value: ReportPeriod; label: string }[] = [
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "this-quarter", label: "This quarter" },
  { value: "last-quarter", label: "Last quarter" },
  { value: "this-year", label: "This year" },
  { value: "last-year", label: "Last year" },
  { value: "year-to-date", label: "Year to date" },
  { value: "custom", label: "Custom…" },
];

export const REPORT_COMPARES: readonly { value: ReportCompare; label: string }[] = [
  { value: "none", label: "Nothing" },
  { value: "previous", label: "The period before" },
  { value: "year", label: "The same period last year" },
];

// What a report covers, as its query says; anything missing or malformed is the default (last month,
// today, nothing to compare, every account, no zero balances, all accounts in the general ledger).
export interface ReportQuery {
  period: ReportPeriod;
  from: string | null;
  to: string | null;
  asAt: string | null;
  compare: ReportCompare;
  summary: boolean;
  zeros: boolean;
  account: number | null;
}

export function reportQuery(query: Readonly<Record<string, string>>): ReportQuery {
  return {
    period: REPORT_PERIODS.find(option => option.value == query.period)?.value ?? "last-month",
    from: dateParam(query.from),
    to: dateParam(query.to),
    asAt: dateParam(query["as-at"]),
    compare: REPORT_COMPARES.find(option => option.value == query.compare)?.value ?? "none",
    summary: query.summary == "1",
    zeros: query.zeros == "1",
    account: /^[1-9]\d*$/.test(query.account ?? "") ? Number(query.account) : null,
  };
}

// The query for what a report covers: only what isn't the default, and dates only for a custom period.
export function reportQueryOf(values: ReportQuery) {
  const custom = values.period == "custom";

  return queryOf({
    period: values.period == "last-month" ? null : values.period,
    from: custom ? values.from : null,
    to: custom ? values.to : null,
    "as-at": values.asAt,
    compare: values.compare == "none" ? null : values.compare,
    summary: values.summary ? "1" : null,
    zeros: values.zeros ? "1" : null,
    account: values.account,
  });
}

// One row of a report's table: a type's or a sub-type's heading, an account (or a worked-out amount, with
// no account), a sub-type's subtotal, a section's total, or a grand total such as net profit.
export type ReportRowKind = "type" | "subtype" | "account" | "subtotal" | "total" | "grand";

const ROW_KINDS: readonly string[] = ["type", "subtype", "account", "subtotal", "total", "grand"];

export interface ReportRow {
  key: string;
  kind: ReportRowKind;
  label: string;
  code: string | null;
  accountId: number | null;
  amounts: readonly number[];
}

// A section's rows (P5): its heading; each sub-type's heading, accounts and subtotal — or, with Summary,
// its subtotal alone; and its total. Accounts with nothing in any column are left out unless Show zero
// balances is on, and so is a sub-type with nothing left. A sub-type of one row named as it is (Inventory,
// Current year earnings), or a section of one sub-type named as it is (Cost of sales), shows its rows
// without a heading or subtotal of their own.
export function sectionRows(section: StatementSection, options: { summary: boolean; zeros: boolean }): ReportRow[] {
  const rows: ReportRow[] = [heading(section.label, "type")];
  const lone = section.groups.length == 1 && section.groups[0]?.label == section.label;

  for(const group of section.groups) {
    const shown = group.rows.filter(row => options.zeros || row.amounts.some(Boolean));

    if(!shown.length)
      continue;

    const plain = lone || (group.rows.length == 1 && group.rows[0]?.name == group.label);

    if(options.summary && !lone) {
      rows.push({ key: `${section.label}/${group.label}`, kind: "subtotal", label: group.label, code: null, accountId: null, amounts: group.totals });
      continue;
    }

    if(!plain)
      rows.push(heading(group.label, "subtype", section.label));

    for(const row of shown)
      rows.push({ key: `${section.label}/${group.label}/${row.accountId ?? row.name}`, kind: "account", label: row.name, code: row.code, accountId: row.accountId, amounts: row.amounts });

    if(!plain)
      rows.push({ key: `${section.label}/${group.label}/total`, kind: "subtotal", label: `Total ${group.label.toLowerCase()}`, code: null, accountId: null, amounts: group.totals });
  }

  rows.push(lineRow(`Total ${section.label.toLowerCase()}`, section.totals, "total"));

  return rows;
}

// A line of its own: a section's total, or a figure between sections (gross profit) or after them.
export function lineRow(label: string, amounts: readonly number[], kind: ReportRowKind): ReportRow {
  return { key: label, kind, label, code: null, accountId: null, amounts };
}

function heading(label: string, kind: ReportRowKind, within = ""): ReportRow {
  return { key: `${within}/${label}/heading`, kind, label, code: null, accountId: null, amounts: [] };
}

// A statement's sheet, for Export (P7): Code, the heading, a column per period and Change when compared;
// headings as headings, accounts as rows, subtotals and totals as totals.
export function statementSheet(info: Omit<ReportSheet, "columns" | "rows">, columns: readonly string[], rows: readonly ReportRow[], heading = "Account"): ReportSheet {
  const compared = columns.length > 1;

  return {
    ...info,
    columns: ["Code", heading, ...columns, ...compared ? ["Change"] : []],
    rows: rows.map(row => row.kind == "type" || row.kind == "subtype"
      ? { kind: "heading", cells: ["", row.label] }
      : { kind: row.kind == "account" ? "row" : "total", cells: [row.code ?? "", row.label, ...row.amounts, ...compared ? [percentChange(row.amounts[0] ?? 0, row.amounts[1] ?? 0)] : []] }),
  };
}

// The type guard for ReportTable's rows prop (C12).
export function isReportRow(value: unknown): value is ReportRow {
  return typeof value == "object" && value != null
    && "key" in value && typeof value.key == "string"
    && "kind" in value && typeof value.kind == "string" && ROW_KINDS.includes(value.kind)
    && "label" in value && typeof value.label == "string"
    && "code" in value && (value.code === null || typeof value.code == "string")
    && "accountId" in value && (value.accountId === null || typeof value.accountId == "number")
    && "amounts" in value && Array.isArray(value.amounts) && value.amounts.every(item => typeof item == "number");
}
