/** Everything a person reads goes through here, so amounts and dates look the same on every screen. */
const ZONE = "Asia/Kolkata";

export function rupees(paise: number | null | undefined): string {
  if (paise == null) return "";
  const whole = paise % 100 === 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR",
    minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2,
  }).format(paise / 100);
}

/** Totals drop the paise. Nobody compares a six-figure order on the last 40 paise. */
export const rupeesRounded = (paise: number) => rupees(Math.round(paise / 100) * 100);

export const quantity = (milli: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(milli / 1000);

export const refCode = (ref: number) => `RQ-${String(ref).padStart(3, "0")}`;

/** One purchase order per winning vendor: PO-003-A, PO-003-B. The letter is the vendor's place on the request. */
export const orderNumber = (ref: number, position: number) =>
  `PO-${String(ref).padStart(3, "0")}-${position < 26 ? String.fromCharCode(65 + position) : position + 1}`;

export const possessive = (name: string) => name + (/s$/i.test(name) ? "'" : "'s");

const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: ZONE, ...options });
const dayFormat = part({ weekday: "short", day: "numeric", month: "short" });
const timeFormat = part({ hour: "numeric", minute: "2-digit", hour12: true });
const stampFormat = part({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

const yearFormat = part({ year: "numeric" });
/** The year only appears when it isn't this one. */
export const moment = (d: string | Date) => {
  const at = new Date(d), year = yearFormat.format(at);
  return `${dayFormat.format(at)}${year === yearFormat.format(new Date()) ? "" : ` ${year}`}, ${timeFormat.format(at)} IST`;
};
export const stamp = (d: string | Date) => stampFormat.format(new Date(d));

/** For a calendar day. Noon UTC is the same day in India, so the date can never slip. */
export const day = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`)) : "";

export function timeLeft(closesAt: string | Date, now = Date.now()): string {
  const mins = Math.floor((new Date(closesAt).getTime() - now) / 60000);
  if (mins < 0) return "Closed";
  if (mins < 1) return "Closes in under a minute";
  if (mins < 60) return `Closes in ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Closes in ${hours} hr ${mins % 60} min`;
  const days = Math.floor(hours / 24);
  return `Closes in ${days} ${days === 1 ? "day" : "days"}`;
}

/** Days are fine from a distance. In the last day people want the seconds. */
export function countdown(closesAt: string | Date, now: number): { text: string; urgent: boolean } {
  const left = Math.max(0, Math.floor((new Date(closesAt).getTime() - now) / 1000));
  const d = Math.floor(left / 86400), h = Math.floor(left / 3600) % 24, m = Math.floor(left / 60) % 60, s = left % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  if (d > 0) return { text: `${d} ${d === 1 ? "day" : "days"} ${h} hr`, urgent: false };
  return { text: `${two(h)}:${two(m)}:${two(s)}`, urgent: true };
}

/** "2026-01-20" in Indian time for a moment. */
export const isoDay = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** <input type="datetime-local"> has no zone, so both directions are pinned to IST. */
export const toLocalInput = (d: string | Date) => new Date(new Date(d).getTime() + 330 * 60000).toISOString().slice(0, 16);
export const fromLocalInput = (v: string) => new Date(`${v}:00+05:30`);

/** "Kaveri, Deccan and Nandi" */
export const listNames = (names: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);
