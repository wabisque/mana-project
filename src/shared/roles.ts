/*
 * The roles a member of an organization can have (S5), with how Ledger
 * describes them: on the organization switcher, on Members and when
 * inviting someone.
 */
import type { Role } from "@/api/types";

export const ROLES: Readonly<Record<Role, { label: string; description: string }>> = {
  owner: { label: "Owner", description: "Everything, and the only one who can transfer ownership." },
  admin: { label: "Admin", description: "Everything but ownership: settings, members, accounts and entries." },
  accountant: { label: "Accountant", description: "Records and edits accounts and entries. No settings or members." },
  viewer: { label: "Viewer", description: "Sees everything and changes nothing, for an auditor or a partner." },
};
