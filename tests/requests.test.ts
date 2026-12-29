import { beforeAll, describe, expect, it } from "vitest";
import { sql } from "@/lib/db";
import * as rq from "@/lib/requests";
import { normalisePhone } from "@/lib/input";

const me = { workspaceId: "w1", name: "Asha" }, claude = { workspaceId: "w1", name: "Claude" }, stranger = { workspaceId: "w2", name: "Eve" };
const tomorrow = () => new Date(Date.now() + 86400000);
const basic = (title: string) => ({ title, items: [{ name: "Chair", quantity: 40 }, { name: "Desk", quantity: 12 }], vendors: [{ name: "Alpha" }, { name: "Beta" }], closesAt: tomorrow(), budgetRupees: 500000 });

async function open(title: string) {
  const { id } = await rq.createRequest(me, basic(title));
  await rq.publish(me, id);
  const view = await rq.getRequest("w1", id);
  return { id, view, tokens: view.vendors.map((v) => v.path.slice(3)) };
}
const price = (view: Awaited<ReturnType<typeof rq.getRequest>>, chair: number | null, desk: number | null) => ({
  deliveryDays: 5, deliveryChargeRupees: 0, note: "", lines: view.items.map((i, n) => ({ itemId: i.id, unitRupees: n === 0 ? chair : desk, gstBp: 1800, remark: "" })),
});

beforeAll(async () => { await sql("insert into workspaces (id, name) values ('w1','One'),('w2','Two')"); });

describe("drafts", () => {
  it("treats a retry from Claude as the same request", async () => {
    const a = await rq.createRequest(claude, basic("Retry")), b = await rq.createRequest(claude, basic("Retry"));
    expect(b).toEqual({ id: a.id, duplicate: true });
  });
  it("refuses a save based on an old version", async () => {
    const { id } = await rq.createRequest(me, basic("Race"));
    await rq.updateDraft(claude, id, { title: "Race, edited by Claude" }, 1);
    await expect(rq.updateDraft(me, id, { title: "Mine" }, 1)).rejects.toMatchObject({ code: "conflict" });
    expect((await rq.getRequest("w1", id)).title).toBe("Race, edited by Claude");
  });
  it("changes one item and leaves the rest", async () => {
    const { id } = await rq.createRequest(me, basic("Patch"));
    const before = await rq.getRequest("w1", id);
    await rq.updateDraft(claude, id, { changeItems: [{ id: before.items[0].id, quantity: 45 }] });
    const after = await rq.getRequest("w1", id);
    expect(after.items.map((i) => i.qtyMilli)).toEqual([45000, 12000]);
    expect(after.items.map((i) => i.id)).toEqual(before.items.map((i) => i.id));
  });
  it("keeps one workspace out of another", async () => {
    const { id } = await rq.createRequest(me, basic("Private"));
    await expect(rq.getRequest("w2", id)).rejects.toMatchObject({ code: "not_found" });
    await expect(rq.publish(stranger, id)).rejects.toMatchObject({ code: "not_found" });
  });
  it("won't publish with a past deadline or no vendors", async () => {
    await expect(rq.createRequest(me, { ...basic("Late"), closesAt: new Date(Date.now() - 1000) })).rejects.toThrow(/already passed/);
    const { id } = await rq.createRequest(me, { ...basic("Lonely"), vendors: [] });
    await expect(rq.publish(me, id)).rejects.toThrow(/vendor/);
  });
  it("skips vendors who are already invited", async () => {
    const { id } = await rq.createRequest(me, { ...basic("Dupes"), vendors: [{ name: "Alpha", phone: "98765 43210" }] });
    expect(await rq.addVendors(me, id, [{ name: "alpha" }, { name: "Alpha Traders", phone: "+91 9876543210" }, { name: "Gamma" }])).toEqual({ added: ["Gamma"], skipped: ["alpha", "Alpha Traders"] });
  });
});

describe("sealed quotes", () => {
  it("hides prices until a person opens them, then never lets bidding restart", async () => {
    const { id, view, tokens } = await open("Sealed");
    await rq.submitQuote(tokens[0], price(view, 5000, 20000));
    expect(await rq.submitQuote(tokens[0], price(view, 4800, 20000))).toBe(2);
    const sealed = await rq.getRequest("w1", id);
    expect(sealed.quotes).toBeNull();
    expect(JSON.stringify(sealed)).not.toContain("480000");
    await expect(rq.openQuotes(me, id)).rejects.toThrow(/sealed/);
    await rq.closeNow(me, id);
    await expect(rq.submitQuote(tokens[1], price(view, 1, 1))).rejects.toThrow(/closed/);
    await rq.openQuotes(me, id);
    expect((await rq.getRequest("w1", id)).quotes?.[0].lines.find((l) => l.itemId === view.items[0].id)?.unitPaise).toBe(480000);
    await expect(rq.extendDeadline(me, id, tomorrow())).rejects.toThrow(/opened/);
  });
  it("closes by the clock, with no job running", async () => {
    const { id, view, tokens } = await open("Clock");
    await sql("update requests set closes_at = now() - interval '1 second' where id = $1", [id]);
    expect((await rq.getRequest("w1", id)).status).toBe("closed");
    await expect(rq.submitQuote(tokens[0], price(view, 1, 1))).rejects.toThrow(/closed/);
    await rq.extendDeadline(me, id, tomorrow());
    expect((await rq.getRequest("w1", id)).status).toBe("open");
  });
  it("locks the items once a vendor has priced them", async () => {
    const { id, view, tokens } = await open("Locked");
    await rq.submitQuote(tokens[0], price(view, 10, null));
    await expect(rq.updateDraft(me, id, { title: "x" })).rejects.toMatchObject({ code: "conflict" });
    await expect(rq.backToDraft(me, id)).rejects.toThrow(/locked/);
  });
  it("shows vendors nothing about the budget or each other", async () => {
    const { tokens } = await open("Discreet");
    const text = JSON.stringify(await rq.vendorView(tokens[0]));
    expect(text).not.toMatch(/Beta|50000000|budget/i);
    expect(await rq.vendorView("made-up")).toBeNull();
  });
  it("rejects empty, negative and out-of-date quotes", async () => {
    const { view, tokens } = await open("Bad input");
    await expect(rq.submitQuote(tokens[0], price(view, null, null))).rejects.toThrow(/at least one/);
    await expect(rq.submitQuote(tokens[0], price(view, -5, 1))).rejects.toThrow(/more than zero/);
    const stale = price(view, 1, 1); stale.lines.pop();
    await expect(rq.submitQuote(tokens[0], stale)).rejects.toThrow(/changed/);
  });
});

describe("awarding", () => {
  it("asks for a reason when it isn't the cheapest, and only awards once", async () => {
    const { id, view, tokens } = await open("Award");
    await rq.submitQuote(tokens[0], price(view, 100, 100));
    await rq.submitQuote(tokens[1], price(view, 200, null));
    await rq.closeNow(me, id); await rq.openQuotes(me, id);
    const [a, b] = view.vendors.map((v) => v.id), [chair, desk] = view.items.map((i) => i.id);
    await expect(rq.award(me, id, { [desk]: b }, "")).rejects.toThrow(/didn't price/);
    await expect(rq.award(me, id, { [chair]: b, [desk]: a }, "")).rejects.toThrow(/more than the cheapest/);
    await rq.award(me, id, { [chair]: b, [desk]: a }, "Better warranty");
    await expect(rq.award(me, id, { [chair]: a }, "")).rejects.toThrow(/already/);
    expect((await rq.vendorView(tokens[1]))?.won).toEqual([chair]);
  });
  it("lets Claude recommend only after quotes are opened", async () => {
    const { id, view, tokens } = await open("Advice");
    await rq.submitQuote(tokens[0], price(view, 100, 100));
    const picks = { [view.items[0].id]: view.vendors[0].id };
    await expect(rq.recommend(claude, id, picks, "Because it is best")).rejects.toThrow(/sealed/);
    await rq.closeNow(me, id); await rq.openQuotes(me, id);
    await rq.recommend(claude, id, picks, "Because it is best");
    expect((await rq.getRequest("w1", id)).status).toBe("closed");
  });
});

describe("after the award", () => {
  it("takes one confirmation, only from the winner, and shows it in the vendor book", async () => {
    const { id, view, tokens } = await open("Order");
    await rq.markSent(me, id, view.vendors[0].id, "link");
    await rq.submitQuote(tokens[0], { ...price(view, 100, 100), deliveryChargeRupees: 50 });
    await rq.submitQuote(tokens[1], price(view, 200, 200));
    await expect(rq.confirmOrder(tokens[0])).rejects.toThrow(/no order/);
    await rq.closeNow(me, id); await rq.openQuotes(me, id);
    const [a] = view.vendors.map((v) => v.id);
    await rq.award(me, id, Object.fromEntries(view.items.map((i) => [i.id, a])), "");
    await expect(rq.confirmOrder(tokens[1])).rejects.toThrow(/another vendor/);
    await rq.confirmOrder(tokens[0]); await rq.confirmOrder(tokens[0]);
    const done = await rq.getRequest("w1", id);
    expect(done.events.filter((e) => e.body === "confirmed the order")).toHaveLength(1);
    // 52 units at 100 rupees, 18% GST, plus 50 for delivery. The page, the total and the vendor book must agree.
    const total = (5200 * 1.18 + 50) * 100;
    expect((await rq.vendorView(tokens[0]))?.order).toMatchObject({ totalPaise: total, number: expect.stringMatching(/^PO-\d{3}-A$/) });
    expect((await rq.vendorView(tokens[1]))?.order).toBeNull();
    await sql("insert into workspaces (id, name) values ('w3','Three')");
    await sql("update requests set workspace_id = 'w3' where id = $1", [id]);
    expect((await rq.vendorBook("w3")).find((v) => v.name === "Alpha")).toMatchObject({ invited: 1, quoted: 1, won: 1, spendPaise: total });
  });
  it("records a reminder once, not once per click", async () => {
    const { id, view } = await open("Nudge");
    await rq.markSent(me, id, view.vendors[0].id, "nudge"); await rq.markSent(me, id, view.vendors[0].id, "nudge");
    await rq.markSent(me, id, view.vendors[0].id, "result");
    const r = await rq.getRequest("w1", id);
    expect(r.events.filter((e) => e.body.startsWith("reminded"))).toHaveLength(1);
    expect(r.vendors[0].toldAt).toBeNull();
  });
});

it("reads phone numbers the way people write them", () => {
  expect(normalisePhone("98765 43210")).toBe("919876543210");
  expect(normalisePhone("098765-43210")).toBe("919876543210");
  expect(normalisePhone("+65 6123 4567")).toBe("6561234567");
  expect(() => normalisePhone("12345")).toThrow();
});

describe("a quote that arrives as a photo or PDF", () => {
  it("waits for a person, then is sealed like the rest", async () => {
    const { id, view, tokens } = await open("Photo");
    const [a, b] = view.vendors.map((v) => v.id), chair = view.items[0].id;
    await rq.submitQuote(tokens[1], price(view, 200, 200));
    await expect(rq.proposeQuote(claude, id, b, price(view, 1, 1))).rejects.toThrow(/own quote/);
    await expect(rq.proposeQuote(claude, id, a, { ...price(view, 1, 1), lines: [{ itemId: "itm_made_up", unitRupees: 5, gstBp: 1800, remark: "" }] })).rejects.toThrow(/no item/);
    await rq.proposeQuote(claude, id, a, { ...price(view, 1, 1), lines: [{ itemId: chair, unitRupees: 123.45, gstBp: 1800, remark: "" }] });
    const waiting = await rq.getRequest("w1", id);
    expect(waiting.vendors[0]).toMatchObject({ quotedAt: null, entry: { by: "Claude" } });
    expect(waiting.vendors[0].entry!.lines.map((l) => l.unitRupees)).toEqual([123.45, null]);
    expect(JSON.stringify(await rq.vendorView(tokens[1]))).not.toContain("123.45");
    await rq.closeNow(me, id);
    await expect(rq.openQuotes(me, id)).rejects.toThrow(/Check the quote from Alpha/);
    // It arrived before the deadline, so checking it now still counts.
    await rq.enterQuote(me, id, a, price(view, 150, 90));
    const sealed = await rq.getRequest("w1", id);
    expect(sealed.vendors[0]).toMatchObject({ entry: null, enteredBy: "Asha" });
    expect(JSON.stringify(sealed)).not.toContain("15000");
    await rq.openQuotes(me, id);
    expect((await rq.getRequest("w1", id)).quotes).toHaveLength(2);
  });
  it("gives way to the vendor's own quote, and can't be slipped in late", async () => {
    const { id, view, tokens } = await open("Own words");
    const [a, b] = view.vendors.map((v) => v.id);
    await rq.enterQuote(me, id, a, price(view, 300, 300));
    await rq.proposeQuote(claude, id, a, price(view, 310, 310));
    await rq.submitQuote(tokens[0], price(view, 250, 250));
    expect((await rq.getRequest("w1", id)).vendors[0]).toMatchObject({ enteredBy: null, entry: null, revision: 2 });
    await rq.closeNow(me, id);
    await expect(rq.enterQuote(me, id, b, price(view, 1, 1))).rejects.toThrow(/closed/);
    await expect(rq.proposeQuote(claude, id, b, price(view, 1, 1))).rejects.toThrow(/closed/);
  });
  it("can be thrown away", async () => {
    const { id, view } = await open("Wrong photo");
    await rq.proposeQuote(claude, id, view.vendors[0].id, price(view, 1, 1));
    await rq.discardEntry(me, id, view.vendors[0].id); await rq.discardEntry(me, id, view.vendors[0].id);
    expect((await rq.getRequest("w1", id)).vendors[0].entry).toBeNull();
  });
});
