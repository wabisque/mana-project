// How the app writes dates, for its pages: a day ("2026-10-31") in full, and a moment as a day and a time. In UTC, as the API's are.

// A day ("2026-10-31") in full: "31 Oct 2026".
export function fullDate(date: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

// A moment ("2026-10-31T14:05:00Z") as a day and a time: "31 Oct 2026 at 14:05".
export function moment(timestamp: string) {
  const time = new Date(timestamp);
  const day = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(time);
  const clock = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(time);

  return `${day} at ${clock}`;
}
