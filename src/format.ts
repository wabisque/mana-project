/*
 * How Ledger writes numbers for people.
 */

// An amount in minor units (pesewas) as money in `currency`: 4231875 in GHS is "GH₵ 42,318.75". A
// negative amount takes a minus sign (−), not a hyphen.
export function money(amount: number, currency: string) {
  const format = new Intl.NumberFormat("en-GH", { style: "currency", currency, currencyDisplay: "narrowSymbol" });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  const parts = format.formatToParts(Math.abs(amount) / 10 ** digits);
  const symbol = parts.filter(part => part.type == "currency").map(part => part.value).join("");
  const number = parts.filter(part => part.type != "currency" && part.type != "literal").map(part => part.value).join("");

  return `${amount < 0 ? "−" : ""}${symbol} ${number}`;
}

// A change in percent, against the period before: "▲ 12.4% vs last month".
export function change(percent: number | null, against: string) {
  if(percent === null)
    return `Nothing to compare with ${against}`;

  return `${percent < 0 ? "▼" : "▲"} ${Math.abs(percent).toFixed(1)}% vs ${against}`;
}
