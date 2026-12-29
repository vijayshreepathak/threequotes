import type { Comparison, CompareQuote, Picks } from "./compare";

export type Status = "draft" | "open" | "closed" | "awarded" | "cancelled";
export interface Item { id: string; name: string; spec: string; qtyMilli: number; unit: string }
export interface QuoteEntry {
  by: string; at: string; deliveryDays: number; deliveryChargeRupees: number; note: string;
  lines: { itemId: string; unitRupees: number | null; gstBp: number; remark: string }[];
}
export interface Vendor {
  id: string; name: string; phone: string; email: string; path: string;
  sharedAt: string | null; viewedAt: string | null; quotedAt: string | null; revision: number;
  declinedAt: string | null; declineReason: string;
  /** Who typed the quote in, when the vendor sent a photo or PDF instead of using the link. */
  enteredBy: string | null;
  /** Read from a photo or PDF and waiting for a person to check it. The buyer already holds these prices. */
  entry: QuoteEntry | null;
  nudgedAt: string | null; toldAt: string | null; confirmedAt: string | null;
}
export interface Question {
  id: string; vendorName: string; body: string; suggestedAnswer: string | null; answer: string | null; createdAt: string;
}
export interface OpenedQuote extends CompareQuote { note: string; submittedAt: string; remarks: Record<string, string> }
export interface RequestView {
  id: string; ref: number; title: string; brief: string; deliverTo: string; deliverBy: string | null; paymentTerms: string;
  budgetPaise: number | null; closesAt: string; status: Status; openedAt: string | null; awardedAt: string | null;
  awardNote: string; recommendation: string | null; recommendationPicks: Picks | null; createdBy: string; version: number;
  items: Item[]; vendors: Vendor[]; questions: Question[]; events: { actor: string; body: string; at: string }[];
  /** Null until a person opens the quotes. The server never sends sealed prices to the browser or to Claude. */
  quotes: OpenedQuote[] | null;
  comparison: Comparison | null;
  award: Picks | null;
}
export interface RequestSummary {
  id: string; ref: number; title: string; status: Status; closesAt: string; openedAt: string | null; itemCount: number;
  createdBy: string; vendors: { quoted: boolean; declined: boolean }[]; awardTotalPaise: number | null; openQuestions: number; toCheck: number; isNew: boolean;
}
export interface VendorView {
  buyer: string; vendorName: string; ref: number; title: string; brief: string; deliverTo: string; deliverBy: string | null;
  paymentTerms: string; closesAt: string; status: Status; items: Item[]; declinedAt: string | null;
  quote: null | {
    enteredByBuyer: boolean;
    deliveryDays: number; deliveryChargePaise: number; note: string; revision: number; submittedAt: string;
    lines: { itemId: string; unitPaise: number | null; gstBp: number; remark: string }[];
  };
  questions: { id: string; body: string; answer: string | null; mine: boolean }[];
  won: string[] | null;
  /** Only for a winner: what they're being asked to supply, ready to confirm. */
  order: null | { number: string; totalPaise: number; confirmedAt: string | null };
}
export interface Actor { workspaceId: string; name: string }

/** A problem the person (or Claude) can fix. The message is shown as is. */
export class UserError extends Error {
  constructor(message: string, readonly code: "invalid" | "conflict" | "not_found" | "forbidden" = "invalid") { super(message); }
}

export interface PastVendor {
  name: string; phone: string; email: string; invited: number; quoted: number; won: number; spendPaise: number; replyHours: number | null; lastAsked: string;
}
