/*
 * The roles a member of an organisation can have, with how the app describes them: on the organisation switcher, on Members and when inviting someone.
 */
import type { Role } from "@/api/types";

export const ROLES: Readonly<Record<Role, { label: string; description: string }>> = {
  owner: { label: "Owner", description: "Everything, and the only one who can transfer ownership." },
  admin: { label: "Admin", description: "Everything but ownership: settings and members." },
  member: { label: "Member", description: "Works in the organisation. No settings or members." },
};
