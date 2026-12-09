// What the API's users look like to the app: its UserResource, in the app's own spelling.
export interface User {
  id: number;
  name: string;
  email: string;
  verified: boolean;
}

// What the register form sends.
export interface Registration {
  name: string;
  email: string;
  password: string;
  passwordConfirmation: string;
}
