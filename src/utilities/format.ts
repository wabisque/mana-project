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

// A change in percent, against the period before: "▲ 12.4% vs last month", "No change from last month".
export function change(percent: number | null, against: string) {
  if(percent === null)
    return `Nothing to compare with ${against}`;

  if(Math.abs(percent) < 0.05)
    return `No change from ${against}`;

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

// A day ("2026-10-31") in full: "31 Oct 2026".
export function fullDate(date: string) {
  return new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

// The day `days` after a day ("2026-10-31"): a due date from a contact's terms (K4).
export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// A moment ("2026-10-31T14:05:00Z") as a day and a time: "31 Oct 2026 at 14:05" (in Ghana, which is UTC).
export function moment(timestamp: string) {
  const time = new Date(timestamp);
  const day = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(time);
  const clock = new Intl.DateTimeFormat("en-GH", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(time);

  return `${day} at ${clock}`;
}

// An amount as typed (T3) in minor units: commas and spaces are ignored, so "1,250.50", "1250.5" and
// " 1 250.50 " are all 125050 pesewas. Null for anything else: letters, a sign, more decimals than the
// currency has, or nothing above zero.
export function parseAmount(text: string, currency: string) {
  const digits = currencyFormat(currency).resolvedOptions().maximumFractionDigits ?? 2;
  const cleaned = text.replace(/[\s,]/g, "");
  const match = /^(\d+)(?:\.(\d*))?$/.exec(cleaned);

  if(!match || (match[2]?.length ?? 0) > digits)
    return null;

  const amount = Number(match[1]) * 10 ** digits + Number((match[2] ?? "").padEnd(digits, "0") || "0");

  return amount > 0 && Number.isSafeInteger(amount) ? amount : null;
}

// A line's quantity (I2), to the places it has (up to three): 20, 2.5, 0.125.
export function quantityText(quantity: number) {
  return new Intl.NumberFormat("en-GH", { maximumFractionDigits: 3 }).format(quantity);
}

// A tax rate (I3), kept in hundredths of a percent, as people write it: 2000 is "20%", 250 is "2.5%".
export function ratePercent(rate: number) {
  return `${new Intl.NumberFormat("en-GH", { maximumFractionDigits: 2 }).format(rate / 100)}%`;
}

// A percentage as typed ("20", "2.5", "17.50%") in hundredths of a percent (2000, 250, 1750), or null
// when it isn't one from 0 to 100 to at most two places.
export function parsePercent(text: string) {
  const match = /^(\d+)(?:\.(\d{0,2}))?%?$/.exec(text.replace(/\s/g, ""));

  if(!match)
    return null;

  const rate = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));

  return rate <= 10000 ? rate : null;
}

// An amount in minor units as a field shows it, without the symbol: 125050 is "1,250.50".
export function amountText(amount: number, currency: string) {
  const digits = currencyFormat(currency).resolvedOptions().maximumFractionDigits ?? 2;

  return new Intl.NumberFormat("en-GH", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount / 10 ** digits);
}

// An amount in a report (P): its number without the symbol, a negative one in brackets: "(1,250.00)".
export function reportAmount(amount: number, currency: string) {
  const text = amountText(Math.abs(amount), currency);

  return amount < 0 ? `(${text})` : text;
}

// The change from one amount to another in percent, for a report's Change column (P4): "+6.1%", "−7.9%",
// or "—" when there's nothing to compare with.
export function percentChange(now: number, then: number) {
  if(!then)
    return "—";

  const percent = (now - then) / Math.abs(then) * 100;

  return `${percent < 0 ? "−" : "+"}${Math.abs(percent).toFixed(1)}%`;
}

// The dates a report covers, in short (P3): a whole month as "Oct 2026", a whole year as "2026", anything
// else as "1 Jan – 2 Nov 2026"; a day (no `from`) as "2 Nov 2026".
export function rangeLabel(from: string | null, to: string) {
  if(!from)
    return fullDate(to);

  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  const lastOfMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate() == end.getUTCDate();

  if(start.getUTCDate() == 1 && lastOfMonth && start.getUTCFullYear() == end.getUTCFullYear()) {
    if(start.getUTCMonth() == end.getUTCMonth())
      return new Intl.DateTimeFormat("en-GH", { month: "short", year: "numeric", timeZone: "UTC" }).format(start);

    if(start.getUTCMonth() == 0 && end.getUTCMonth() == 11)
      return String(start.getUTCFullYear());
  }

  return `${start.getUTCFullYear() == end.getUTCFullYear() ? shortDate(from) : fullDate(from)} – ${fullDate(to)}`;
}

function currencyFormat(currency: string) {
  return new Intl.NumberFormat("en-GH", { style: "currency", currency, currencyDisplay: "narrowSymbol" });
}
