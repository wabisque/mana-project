/*
 * Stands in for Ledger's API until it exists. Every call waits a moment, like
 * a request would, then answers:
 *   signIn          only the password "password" works
 *   register        "taken@ledger.test" is already in use
 *   requestReset    always says it sent a link (it never says whether the
 *                   email has an account)
 *   resetPassword   the token "expired" has expired; any other works
 */

export interface User {
  email: string;
  name: string;
  organization: string;
}

export interface Registration extends User {
  password: string;
}

// Raised for an answer the page shows as it is (`message`), on the field it's about, if any.
export class ApiError extends Error {
  readonly field: string | null;

  constructor(message: string, field: string | null = null) {
    super(message);

    this.field = field;
  }
}

function respond<TResult>(answer: () => TResult) {
  return new Promise<TResult>((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(answer());
      } catch(error) {
        reject(error);
      }
    }, 600);
  });
}

export function signIn(email: string, password: string) {
  return respond(() => {
    if(password != "password")
      throw new ApiError("Wrong email or password.");

    return { email, name: email.split("@")[0] ?? email, organization: "Your organization" };
  });
}

export function register(registration: Registration) {
  return respond((): User => {
    if(registration.email == "taken@ledger.test")
      throw new ApiError("An account with this email already exists.", "email");

    if(registration.password.length < 8)
      throw new ApiError("Use at least 8 characters.", "password");

    return { email: registration.email, name: registration.name, organization: registration.organization };
  });
}

export function requestReset(_email: string) {
  return respond(() => undefined);
}

export function resetPassword(token: string, password: string) {
  return respond(() => {
    if(token == "expired")
      throw new ApiError("This reset link has expired.");

    if(password.length < 8)
      throw new ApiError("Use at least 8 characters.", "password");
  });
}
