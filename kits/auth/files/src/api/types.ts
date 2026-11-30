// What the API's users look like to the app: its UserResource, in the app's own spelling.
export interface User {
  id: number;
  name: string;
  email: string;
  verified: boolean;
  // The new email waiting for its link to be opened, if there is one.
  pendingEmail: string | null;
}

// What the register form sends.
export interface Registration {
  name: string;
  email: string;
  password: string;
  passwordConfirmation: string;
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
