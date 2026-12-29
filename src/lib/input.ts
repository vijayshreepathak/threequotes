import { z } from "zod";
import { UserError } from "./types";

export const LIMITS = { items: 60, vendors: 20 };
export const GST_RATES = [0, 500, 1800, 4000];

const text = (max: number) => z.string().trim().max(max);

export const itemInput = z.object({
  name: text(160).min(1, "Every item needs a name."),
  spec: text(1200).default(""),
  quantity: z.number().positive("Quantity must be more than zero.").max(10_000_000).refine((n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6, "Use up to 3 decimal places for quantity."),
  unit: text(24).default("nos"),
});
export type ItemInput = z.input<typeof itemInput>;

export const vendorInput = z.object({ name: text(120).min(1, "Every vendor needs a name."), phone: text(24).default(""), email: text(200).default("") });
export type VendorInput = z.input<typeof vendorInput>;

export const detailsInput = z.object({
  title: text(140).min(1, "Give the request a title."),
  brief: text(4000),
  deliverTo: text(300),
  deliverBy: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD for the delivery date.").nullable(),
  paymentTerms: text(300),
  budgetRupees: z.number().positive().max(10_000_000_000).nullable(),
  closesAt: z.date(),
});
export type DetailsInput = z.infer<typeof detailsInput>;

export const quoteInput = z.object({
  deliveryDays: z.number({ message: "Enter how many days you need to deliver." }).int("Use whole days.").min(0).max(365, "Delivery can be at most 365 days out."),
  deliveryChargeRupees: z.number().min(0, "Delivery charge can't be negative.").max(100_000_000),
  note: text(2000),
  lines: z.array(z.object({
    itemId: z.string(),
    unitRupees: z.number().positive("A price must be more than zero. If you can't supply an item, mark it as not available.").max(1_000_000_000).nullable(),
    gstBp: z.number().refine((n) => GST_RATES.includes(n), "Pick a GST rate from the list."),
    remark: text(400),
  })),
});
export type QuoteInput = z.infer<typeof quoteInput>;

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new UserError(result.error.issues[0]?.message ?? "Something in that form isn't right.");
  return result.data;
}

/** Returns digits with a country code, ready for wa.me. Ten digits are taken as an Indian mobile. */
export function normalisePhone(raw: string): string {
  if (!raw.trim()) return "";
  const international = /^\s*(\+|00)/.test(raw);
  let digits = raw.replace(/\D/g, "").replace(/^00/, "");
  if (!international && digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (!international && digits.length === 10) digits = `91${digits}`;
  if (digits.length < (international ? 9 : 11) || digits.length > 15) throw new UserError(`"${raw}" doesn't look like a phone number. Include the country code if it's outside India.`);
  return digits;
}

export function normaliseEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (email && !z.email().safeParse(email).success) throw new UserError(`"${raw}" doesn't look like an email address.`);
  return email;
}
