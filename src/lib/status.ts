import type { Status } from "./types";
/** One vocabulary for where a request stands, used in the list, on the page and nowhere else. */
export function stage(r: { status: Status; openedAt: string | null; quoted: number }): { label: string; tone: string } {
  if (r.status === "draft") return { label: "Draft", tone: "draft" };
  if (r.status === "open") return { label: "Collecting quotes", tone: "open" };
  if (r.status === "awarded") return { label: "Awarded", tone: "awarded" };
  if (r.status === "cancelled") return { label: "Cancelled", tone: "cancelled" };
  if (r.openedAt) return { label: "Ready to award", tone: "ready" };
  return r.quoted ? { label: "Ready to open", tone: "ready" } : { label: "No quotes came in", tone: "cancelled" };
}

/** The next thing only a person can do, or null when there's nothing to do but wait. */
export function nextAction(r: { status: Status; openedAt: string | null; quoted: number; openQuestions: number; toCheck: number }): string | null {
  if (r.status === "draft") return "Check draft";
  if (r.toCheck && (r.status === "open" || (r.status === "closed" && !r.openedAt))) return r.toCheck === 1 ? "Check a quote" : `Check ${r.toCheck} quotes`;
  if (r.status === "open") return r.openQuestions ? (r.openQuestions === 1 ? "Answer a question" : `Answer ${r.openQuestions} questions`) : null;
  if (r.status !== "closed") return null;
  return r.openedAt ? "Award the order" : r.quoted ? "Open quotes" : "Extend or cancel";
}
