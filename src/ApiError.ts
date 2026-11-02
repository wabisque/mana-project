/*
 * What Ledger's API raises for an answer a page shows as it is (`message`),
 * on the field it's about, if any ("email" for an address already in use),
 * or as a toast otherwise (A4).
 */
export default class ApiError extends Error {
  readonly field: string | null;

  constructor(message: string, field: string | null = null) {
    super(message);

    this.field = field;
  }
}
