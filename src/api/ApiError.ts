/*
 * What Ledger's API raises for an answer a page shows as it is (`message`),
 * on the field it's about, if any ("email" for an address already in use),
 * or as a toast otherwise (A4). `status` is the HTTP status the API answered
 * with (401 when no one's signed in), or null for one raised in Ledger itself.
 */
export default class ApiError extends Error {
  readonly field: string | null;
  readonly status: number | null;

  constructor(message: string, field: string | null = null, status: number | null = null) {
    super(message);

    this.field = field;
    this.status = status;
  }
}
