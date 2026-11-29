/*
 * The books' calls together, as the pages import them (`import * as api from "@/api/books"`): the chart of accounts, the
 * journal and the books' settings, customers, suppliers and tax rates, invoices, bills, payments and credit notes, and the
 * reports and the dashboard, each from its own module over src/api/client.ts for the organization worked in.
 */
export * from "@/api/accounts";
export * from "@/api/contacts";
export * from "@/api/documents";
export * from "@/api/entries";
export * from "@/api/reports";
export type * from "@/api/types";
