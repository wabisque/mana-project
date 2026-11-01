/*
 * How Ledger writes numbers for people.
 */

// An amount in minor units (pesewas) as money in `currency`: 4231875 in GHS is "GH₵ 42,318.75". A
// negative amount takes a minus sign (−), not a hyphen.
export function money(amount: number, currency: string) {
  const parts = currencyFormat(currency).formatToParts(Math.abs(major(amount, currency)));
  const symbol = parts.filter(part => part.type == "currency").map(part => part.value).join("");
  const number = parts.filter(part => part.type != "currency" && part.type != "literal").map(part => part.value).join("");

  return `${amount < 0 ? "−" : ""}${symbol} ${number}`;
}

// A currency's symbol, as Ledger writes it: "GH₵" for GHS, "₦" for NGN.
export function currencySymbol(currency: string) {
  return currencyFormat(currency).formatToParts(0).find(part => part.type == "currency")?.value ?? currency;
}

// A change in percent, against the period before: "▲ 12.4% vs last month".
export function change(percent: number | null, against: string) {
  if(percent === null)
    return `Nothing to compare with ${against}`;

  return `${percent < 0 ? "▼" : "▲"} ${Math.abs(percent).toFixed(1)}% vs ${against}`;
}

// An amount in minor units in the currency's main unit: 4231875 pesewas is 42318.75 cedis.
export function major(amount: number, currency: string) {
  return amount / 10 ** (currencyFormat(currency).resolvedOptions().maximumFractionDigits ?? 2);
}

// A number in short: 20000 is "20K".
export function compact(value: number) {
  return new Intl.NumberFormat("en-GH", { notation: "compact" }).format(value);
}

// A month ("2026-05") by its short name: "May".
export function monthName(month: string) {
  return new Intl.DateTimeFormat("en-GH", { month: "short", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
}

// A day ("2026-10-31") written short: "31 Oct".
export function shortDate(date: string) {
  return new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

function currencyFormat(currency: string) {
  return new Intl.NumberFormat("en-GH", { style: "currency", currency, currencyDisplay: "narrowSymbol" });
}
