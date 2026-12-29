/** Vendors type some of this text. A cell that starts with = + - @ would run as a formula in Excel, so it gets a leading quote. */
export function cell(value: string | number | null): string {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
