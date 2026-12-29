/**
 * The arithmetic behind the comparison screen. Pure functions, no database, fully tested.
 * Every total is landed cost: unit price x quantity, plus GST, plus the vendor's delivery charge.
 */
export interface CompareItem { id: string; name: string; qtyMilli: number }
export interface CompareLine { itemId: string; unitPaise: number | null; gstBp: number }
export interface CompareQuote {
  vendorId: string; vendorName: string; deliveryDays: number; deliveryChargePaise: number; lines: CompareLine[];
}
export interface VendorTotal {
  vendorId: string; vendorName: string; goodsPaise: number; deliveryChargePaise: number; totalPaise: number;
  missing: string[]; deliveryDays: number; late: boolean;
}
export type Picks = Record<string, string>; // item id -> vendor id
export interface Plan { picks: Picks; totalPaise: number; vendorIds: string[]; unfilled: string[] }
export interface Comparison {
  vendors: VendorTotal[];
  cells: Record<string, Record<string, number>>; // item id -> vendor id -> line total with GST
  lowest: Record<string, string[]>; // item id -> vendor ids at the lowest price (ties are real)
  bestSingle: Plan | null;
  bestSplit: Plan | null;
}

export function lineTotal(qtyMilli: number, unitPaise: number, gstBp: number): number {
  const net = Math.round((qtyMilli * unitPaise) / 1000);
  return net + Math.round((net * gstBp) / 10000);
}

export function planTotal(picks: Picks, items: CompareItem[], quotes: CompareQuote[]): Plan {
  const byVendor = new Map(quotes.map((q) => [q.vendorId, q]));
  const used = new Set<string>();
  const kept: Picks = {};
  const unfilled: string[] = [];
  let total = 0;
  for (const item of items) {
    const quote = byVendor.get(picks[item.id]);
    const line = quote?.lines.find((l) => l.itemId === item.id);
    if (!quote || line?.unitPaise == null) { unfilled.push(item.id); continue; }
    kept[item.id] = quote.vendorId;
    used.add(quote.vendorId);
    total += lineTotal(item.qtyMilli, line.unitPaise, line.gstBp);
  }
  for (const id of used) total += byVendor.get(id)!.deliveryChargePaise;
  return { picks: kept, totalPaise: total, vendorIds: [...used], unfilled };
}

/** Days from close to delivery, checked against the date the buyer asked for. */
export function isLate(closesAt: Date, deliveryDays: number, deliverBy: string | null): boolean {
  if (!deliverBy) return false;
  const arrives = new Date(closesAt.getTime() + 330 * 60000 + deliveryDays * 86400000).toISOString().slice(0, 10);
  return arrives > deliverBy;
}

/** Trying every group of vendors is exact and instant up to this many. Beyond it, use the most competitive ones. */
const EXACT_LIMIT = 12;

export function compare(items: CompareItem[], quotes: CompareQuote[], closesAt: Date, deliverBy: string | null): Comparison {
  const cells: Comparison["cells"] = {};
  const lowest: Comparison["lowest"] = {};
  for (const item of items) {
    cells[item.id] = {};
    for (const q of quotes) {
      const line = q.lines.find((l) => l.itemId === item.id);
      if (line?.unitPaise != null) cells[item.id][q.vendorId] = lineTotal(item.qtyMilli, line.unitPaise, line.gstBp);
    }
    const prices = Object.values(cells[item.id]);
    const min = prices.length ? Math.min(...prices) : null;
    lowest[item.id] = Object.keys(cells[item.id]).filter((v) => cells[item.id][v] === min);
  }

  const vendors = quotes.map<VendorTotal>((q) => {
    const priced = items.filter((i) => cells[i.id][q.vendorId] != null);
    const goods = priced.reduce((sum, i) => sum + cells[i.id][q.vendorId], 0);
    return {
      vendorId: q.vendorId, vendorName: q.vendorName, goodsPaise: goods, deliveryChargePaise: q.deliveryChargePaise,
      totalPaise: goods + q.deliveryChargePaise,
      missing: items.filter((i) => cells[i.id][q.vendorId] == null).map((i) => i.id),
      deliveryDays: q.deliveryDays, late: isLate(closesAt, q.deliveryDays, deliverBy),
    };
  });

  // A vendor who skipped a line looks cheap and isn't. Only complete quotes can be the cheapest single vendor.
  const complete = vendors.filter((v) => v.missing.length === 0).sort((a, b) => a.totalPaise - b.totalPaise);
  const bestSingle = complete[0]
    ? planTotal(Object.fromEntries(items.map((i) => [i.id, complete[0].vendorId])), items, quotes)
    : null;

  return { vendors, cells, lowest, bestSingle, bestSplit: cheapestSplit(items, quotes, cells, lowest) };
}

/**
 * Picking the lowest price on each line ignores that every extra vendor adds a delivery charge.
 * So: try every group of vendors, give each line to the cheapest vendor in that group, add their
 * delivery charges, and keep the group with the lowest total.
 */
function cheapestSplit(items: CompareItem[], quotes: CompareQuote[], cells: Comparison["cells"], lowest: Comparison["lowest"]): Plan | null {
  const fillable = items.filter((i) => Object.keys(cells[i.id]).length > 0);
  if (!fillable.length) return null;
  const wins = (id: string) => fillable.filter((i) => lowest[i.id].includes(id)).length;
  const pool = quotes.length <= EXACT_LIMIT ? quotes : [...quotes].sort((a, b) => wins(b.vendorId) - wins(a.vendorId)).slice(0, EXACT_LIMIT);

  let best: Plan | null = null;
  for (let mask = 1; mask < 1 << pool.length; mask++) {
    const group = pool.filter((_, n) => mask & (1 << n));
    const picks: Picks = {};
    for (const item of fillable) {
      let choice: string | null = null;
      for (const q of group) {
        const price = cells[item.id][q.vendorId];
        if (price != null && (choice === null || price < cells[item.id][choice])) choice = q.vendorId;
      }
      if (!choice) break;
      picks[item.id] = choice;
    }
    if (Object.keys(picks).length < fillable.length) continue;
    const plan = planTotal(picks, items, quotes);
    if (!best || plan.totalPaise < best.totalPaise || (plan.totalPaise === best.totalPaise && plan.vendorIds.length < best.vendorIds.length)) best = plan;
  }
  return best;
}
