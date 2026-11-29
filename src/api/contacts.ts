/*
 * Customers and suppliers (K), and tax rates (I3), from Ledger's API (hex-project's contacts and tax rates), for the
 * organization worked in (src/api/scope.ts):
 *   contacts, contact    the list with what each owes and is owed; one's page with their sides, ageing and lines (K2, P13),
 *                        null if they're gone
 *   createContact, updateContact, archiveContact, restoreContact, deleteContact
 *                        for those who record; a contact a line names can only be archived (K3)
 *   taxRates and its kin the rates, for the owner and admins to change
 */
import { call, callOrNone } from "@/api/scope";
import type { Contact, ContactDetail, ContactInput, ContactList, TaxRate, TaxRateInput } from "@/api/types";

export function contacts() {
  return call<ContactList>("GET", "/contacts");
}

export function contact(id: number) {
  return callOrNone<ContactDetail>("GET", `/contacts/${id}`);
}

export function createContact(input: ContactInput) {
  return call<Contact>("POST", "/contacts", input);
}

export function updateContact(id: number, input: ContactInput) {
  return call<Contact>("PATCH", `/contacts/${id}`, input);
}

export function archiveContact(id: number) {
  return call<Contact>("POST", `/contacts/${id}/archive`);
}

export function restoreContact(id: number) {
  return call<Contact>("POST", `/contacts/${id}/restore`);
}

export function deleteContact(id: number) {
  return call<void>("DELETE", `/contacts/${id}`);
}

export function taxRates() {
  return call<readonly TaxRate[]>("GET", "/tax-rates");
}

export function createTaxRate(input: TaxRateInput) {
  return call<TaxRate>("POST", "/tax-rates", input);
}

export function updateTaxRate(id: number, input: TaxRateInput) {
  return call<TaxRate>("PATCH", `/tax-rates/${id}`, input);
}

export function archiveTaxRate(id: number) {
  return call<TaxRate>("POST", `/tax-rates/${id}/archive`);
}

export function restoreTaxRate(id: number) {
  return call<TaxRate>("POST", `/tax-rates/${id}/restore`);
}

export function deleteTaxRate(id: number) {
  return call<void>("DELETE", `/tax-rates/${id}`);
}
