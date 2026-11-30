// What the API's users look like to the app: its UserResource, in the app's own spelling.

// A role in an organisation.
export type Role = "owner" | "admin" | "member";

// An organisation the signed-in user belongs to: its name, and their role in it.
export interface Membership {
  id: number;
  name: string;
  role: Role;
}

export interface User {
  id: number;
  name: string;
  email: string;
  verified: boolean;
  // The new email waiting for its link to be opened, if there is one.
  pendingEmail: string | null;
  // The organisation they're working in, if they're in any, and each of theirs.
  organisationId: number | null;
  organisations: readonly Membership[];
}

// What the register form sends: with an invitation's token, the account joins its organisation instead of starting one.
export interface Registration {
  name: string;
  email: string;
  organisation: string;
  password: string;
  passwordConfirmation: string;
  invitation: string | null;
}

// What the profile's forms send.
export interface ProfileInput {
  name: string;
  email: string;
}

export interface PasswordInput {
  current: string;
  password: string;
}

// What a new organisation is made from, and an organisation's settings.
export interface NewOrganisation {
  name: string;
}

export interface OrganisationSettings {
  name: string;
}

export type OrganisationInput = OrganisationSettings;

// What the app has told the user.
export interface AppNotification {
  id: string;
  type: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage {
  notifications: readonly AppNotification[];
  total: number;
  unread: number;
  page: number;
  pageSize: number;
}
