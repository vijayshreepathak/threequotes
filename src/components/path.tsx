import type { RequestView } from "@/lib/types";

const STOPS = ["Draft", "Collecting quotes", "Open and compare", "Award", "Orders confirmed"];

/** Where this request is on its way from a need to an order. The line fills as it moves. */
export function Path({ view }: { view: RequestView }) {
  const won = new Set(Object.values(view.award ?? {}));
  const at = view.status === "draft" ? 0 : view.status === "open" ? 1 : view.status === "closed" ? (view.openedAt ? 3 : 2)
    : view.vendors.filter((v) => won.has(v.id)).every((v) => v.confirmedAt) ? 5 : 4;
  if (view.status === "cancelled") return null;
  return (
    <ol className="path" aria-label="Progress" style={{ "--fill": `${(Math.min(at, 4) / 4) * 100}%` } as object}>
      {STOPS.map((s, n) => <li key={s} className={n < at ? "done" : n === at ? "now" : ""} aria-current={n === at ? "step" : undefined}><i />{s}</li>)}
    </ol>
  );
}
