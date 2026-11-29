/*
 * What Ledger knows about contacts (K1), for its pages: each kind's label.
 */
import type { ContactKind } from "@/api/types";

export const CONTACT_KINDS: Readonly<Record<ContactKind, string>> = {
  customer: "Customer",
  supplier: "Supplier",
  both: "Customer and supplier",
};
