import { describe, expect, it } from "vitest";
import { compare, isLate, lineTotal, planTotal, type CompareQuote } from "@/lib/compare";

const items = [{ id: "chair", name: "Chair", qtyMilli: 40_000 }, { id: "desk", name: "Desk", qtyMilli: 12_000 }];
const quote = (vendorId: string, chair: number | null, desk: number | null, delivery = 0, days = 5): CompareQuote => ({
  vendorId, vendorName: vendorId, deliveryDays: days, deliveryChargePaise: delivery,
  lines: [{ itemId: "chair", unitPaise: chair, gstBp: 0 }, { itemId: "desk", unitPaise: desk, gstBp: 0 }],
});
const close = new Date("2026-01-10T11:30:00Z");

describe("line totals", () => {
  it("adds GST after rounding the net amount", () => expect(lineTotal(3_000, 3_333, 1800)).toBe(9_999 + 1_800));
  it("handles part quantities", () => expect(lineTotal(12_500, 10_000, 0)).toBe(125_000));
  it("stays exact at crore scale", () => expect(lineTotal(10_000_000, 99_999_99, 1800)).toBe(117_999_988_200));
});

describe("choosing vendors", () => {
  it("never calls an incomplete quote the cheapest single vendor", () => {
    const c = compare(items, [quote("a", 100, null), quote("b", 200, 200)], close, null);
    expect(c.bestSingle?.vendorIds).toEqual(["b"]);
    expect(c.vendors[0].missing).toEqual(["desk"]);
  });
  it("splits the order when that is cheaper", () => {
    const c = compare(items, [quote("a", 100, 900), quote("b", 300, 200)], close, null);
    expect(c.bestSplit?.picks).toEqual({ chair: "a", desk: "b" });
    expect(c.bestSplit?.totalPaise).toBe(40 * 100 + 12 * 200);
  });
  it("doesn't split when a second delivery charge eats the saving", () => {
    const c = compare(items, [quote("a", 100, 210), quote("b", 300, 200, 5_000)], close, null);
    expect(c.bestSplit?.vendorIds).toEqual(["a"]);
  });
  it("reports ties as ties", () => expect(compare(items, [quote("a", 100, 1), quote("b", 100, 2)], close, null).lowest.chair).toEqual(["a", "b"]));
  it("copes with an item nobody priced", () => {
    const c = compare(items, [quote("a", 100, null)], close, null);
    expect(c.bestSingle).toBeNull();
    expect(c.bestSplit?.unfilled).toEqual(["desk"]);
  });
  it("copes with no quotes at all", () => expect(compare(items, [], close, null).bestSplit).toBeNull());
  it("stays quick with 20 vendors", () => {
    const many = Array.from({ length: 20 }, (_, n) => quote(`v${n}`, 100 + n, 300 - n, n * 10));
    const start = performance.now();
    expect(compare(items, many, close, null).bestSplit).not.toBeNull();
    expect(performance.now() - start).toBeLessThan(1500);
  });
  it("ignores picks that vendor never priced", () => expect(planTotal({ chair: "a", desk: "a" }, items, [quote("a", 100, null)]).unfilled).toEqual(["desk"]));
});

describe("delivery dates", () => {
  it("counts from closing, in Indian time", () => {
    expect(isLate(close, 5, "2026-01-15")).toBe(false);
    expect(isLate(close, 6, "2026-01-15")).toBe(true);
    expect(isLate(new Date("2026-01-10T19:00:00Z"), 5, "2026-01-15")).toBe(true); // already the 11th in India
  });
  it("is never late without a date", () => expect(isLate(close, 300, null)).toBe(false));
});
