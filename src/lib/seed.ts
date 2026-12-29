import "server-only";
import { hashPassword, newId, secret } from "./crypto";
import { sql, transaction, type Sql } from "./db";
import { defaultClosing } from "./requests";
import { isoDay } from "./format";

/** Shown on the sign-in page. It opens a shared workspace full of made-up vendors, nothing else. */
export const DEMO = { email: "demo@threequotes.app", password: "three-quotes-please" };

const ago = (hours: number) => new Date(Date.now() - hours * 3600000);
const inDays = (n: number) => isoDay(new Date(Date.now() + n * 86400000));

interface SeedQuote { days: number; after?: number; delivery: number; note?: string; prices: (number | null)[]; gst?: number; remarks?: Record<number, string> }
interface SeedVendor { name: string; viewed?: boolean; declined?: string; quote?: SeedQuote }
interface SeedRequest {
  title: string; brief: string; deliverTo: string; deliverBy: string; terms: string; budget: number; closesAt: Date; status: string; by: string; createdAt: Date;
  items: [name: string, spec: string, qty: number, unit: string][]; vendors: SeedVendor[]; questions?: { vendor: number; body: string; answer?: string; suggested?: string }[];
  opened?: Date; award?: Record<number, number>; note?: string; events: [actor: string, body: string, hoursAgo: number][];
}

const chairs = (): SeedRequest => ({
  title: "Furniture for the Bengaluru office",
  brief: "We're opening a second floor for 40 people and need it ready before the team moves in. Quote for new stock only. Please include installation on site and removal of packaging.",
  deliverTo: "4th floor, 80 Feet Road, Koramangala, Bengaluru 560034", deliverBy: inDays(24), terms: "50% advance, balance within 15 days of installation",
  budget: 900000, closesAt: ago(1), status: "open", by: "Claude", createdAt: ago(72),
  items: [
    ["Ergonomic office chair", "Mesh back, adjustable lumbar support and armrests, 5-year warranty", 40, "nos"],
    ["Height-adjustable desk", "1200 x 600 mm top, dual motor, white frame", 12, "nos"],
    ["Meeting table", "8 seater, laminate top, cable tray", 2, "nos"],
    ["Mobile pedestal", "3 drawers with central lock", 40, "nos"],
  ],
  vendors: [
    { name: "Kaveri Office Interiors", viewed: true, quote: { days: 14, after: 46, delivery: 18000, note: "Installation team of 6, finished in one weekend. Prices held for 30 days.", prices: [7450, 21800, 26500, 3950], remarks: { 0: "Armrests are 2D, not 4D" } } },
    { name: "Deccan Workspace Supply", viewed: true, quote: { days: 21, after: 63, delivery: 0, note: "Free delivery inside Bengaluru. Chairs ship from Hosur.", prices: [6890, 23900, 24800, 4200] } },
    { name: "Nandi Furniture Works", viewed: true, quote: { days: 28, after: 67, delivery: 9500, note: "We make the tables and pedestals ourselves. We don't stock motorised desks.", prices: [7200, null, 19900, 3480] } },
  ],
  questions: [{ vendor: 0, body: "Do the chairs need a headrest?", answer: "No headrest needed. Lumbar support matters more to us." }],
  events: [["Nandi Furniture Works", "sent a sealed quote", 5], ["Deccan Workspace Supply", "sent a sealed quote", 9], ["Kaveri Office Interiors", "sent a sealed quote", 26], ["Demo", "answered a question for all vendors", 40], ["Kaveri Office Interiors", "asked a question", 44], ["Demo", "published it to 3 vendors", 50], ["Demo", "edited the draft", 51], ["Claude", "wrote the first draft", 72]],
});

const laptops = (): SeedRequest => ({
  title: "Laptops for the January joiners", brief: "Eleven people start on the first Monday of the month. Sealed boxes with a GST invoice, please. No refurbished units.",
  deliverTo: "4th floor, 80 Feet Road, Koramangala, Bengaluru 560034", deliverBy: inDays(16), terms: "Net 30 from delivery", budget: 950000,
  closesAt: defaultClosing(), status: "open", by: "Claude", createdAt: ago(30),
  items: [["14-inch business laptop", "16 GB RAM, 512 GB SSD, 3-year on-site warranty", 11, "nos"], ["USB-C dock", "Dual display, 90 W charging", 11, "nos"], ["Laptop sleeve", "14 inch, water resistant", 11, "nos"]],
  vendors: [
    { name: "Silicon Lane Computers", viewed: true, quote: { days: 5, after: 24, delivery: 0, prices: [61500, 7900, 650], note: "In stock today." } },
    { name: "Meridian IT Mart", viewed: true },
    { name: "Cubbon Systems", viewed: true, declined: "We're out of 14-inch stock until February." },
    { name: "Palmgrove Technologies" },
  ],
  questions: [{ vendor: 1, body: "Would a 13.5-inch model with the same spec work? We have those in stock now." }],
  events: [["Meridian IT Mart", "asked a question", 2], ["Silicon Lane Computers", "sent a sealed quote", 6], ["Cubbon Systems", "declined to quote", 11], ["Demo", "published it to 4 vendors", 28], ["Claude", "wrote the first draft", 30]],
});

const pantry = (): SeedRequest => ({
  title: "Pantry supplies, first quarter", brief: "Monthly delivery for a team of 60. Quote for one month. We'll repeat the order for three.", deliverTo: "4th floor, 80 Feet Road, Koramangala, Bengaluru 560034",
  deliverBy: inDays(-6), terms: "Net 15", budget: 60000, closesAt: ago(24 * 12), status: "awarded", by: "Claude", createdAt: ago(24 * 17), opened: ago(24 * 12 - 2),
  items: [["Filter coffee powder", "80:20 blend, 500 g packs", 24, "packs"], ["Tea bags", "Assam, box of 100", 18, "boxes"], ["Digestive biscuits", "250 g packs", 90, "packs"], ["Paper cups", "150 ml, compostable", 4000, "nos"]],
  vendors: [
    { name: "Malnad Provisions", viewed: true, quote: { days: 4, delivery: 600, prices: [310, 265, 48, 2.1], gst: 500 } },
    { name: "Brigade Wholesale", viewed: true, quote: { days: 3, delivery: 450, prices: [345, 240, 44, 1.65], gst: 500 } },
    { name: "Jayanagar Stores", viewed: true, quote: { days: 6, delivery: 0, prices: [360, 280, 52, 1.9], gst: 500 } },
  ],
  award: { 0: 0, 1: 1, 2: 1, 3: 1 },
  events: [["Brigade Wholesale", "confirmed the order", 24 * 12 - 7], ["Malnad Provisions", "confirmed the order", 24 * 12 - 6], ["Demo", "awarded the order to Malnad Provisions and Brigade Wholesale", 24 * 12 - 4], ["Demo", "opened 3 quotes", 24 * 12 - 2], ["Demo", "published it to 3 vendors", 24 * 16], ["Claude", "wrote the first draft", 24 * 17]],
});

const cameras = (): SeedRequest => ({
  title: "Cameras and door access for the Pune office", brief: "Two floors, 38 people. We need cameras at the entrances and server room, and card access on four doors. Quote for supply, cabling and setup. The site is open for a survey on any weekday.",
  deliverTo: "Level 2, Baner Road, Pune 411045", deliverBy: inDays(32), terms: "40% advance, 50% on installation, 10% after 30 days", budget: 425000,
  closesAt: defaultClosing(), status: "draft", by: "Claude", createdAt: ago(1),
  items: [["Dome camera", "4 MP, night vision, PoE, indoor", 14, "nos"], ["Network video recorder", "16 channels, 4 TB, 30 days of recording", 1, "nos"], ["Door access reader", "Card and PIN, with electromagnetic lock and exit button", 4, "doors"], ["Access cards", "Printable, 13.56 MHz", 50, "nos"], ["Cabling and installation", "Cat 6 in conduit, tested and labelled", 420, "metres"]],
  vendors: [{ name: "Sahyadri Security Systems" }, { name: "Mula Networks" }, { name: "Deccan Workspace Supply" }],
  events: [["Claude", "wrote the first draft", 1]],
});

async function insert(q: Sql, workspaceId: string, seed: SeedRequest, owner: string) {
  const [{ ref }] = await q("update workspaces set next_ref = next_ref + 1 where id = $1 returning next_ref - 1 as ref", [workspaceId]);
  const id = newId("req");
  await q(
    `insert into requests (id, workspace_id, ref, title, brief, deliver_to, deliver_by, payment_terms, budget_paise, closes_at, status, created_by, created_at, opened_at, awarded_at, award_note)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [id, workspaceId, ref, seed.title, seed.brief, seed.deliverTo, seed.deliverBy, seed.terms, seed.budget * 100, seed.closesAt, seed.status, seed.by, seed.createdAt, seed.opened ?? null, seed.award ? seed.opened : null, seed.note ?? ""]);
  const items: string[] = [], vendors: string[] = [];
  for (const [n, [name, spec, qty, unit]] of seed.items.entries()) {
    items.push(newId("itm"));
    await q("insert into items (id, request_id, position, name, spec, qty_milli, unit) values ($1,$2,$3,$4,$5,$6,$7)", [items[n], id, n, name, spec, qty * 1000, unit]);
  }
  for (const [n, v] of seed.vendors.entries()) {
    vendors.push(newId("ven"));
    await q("insert into invites (id, request_id, position, vendor_name, email, token, shared_at, viewed_at, declined_at, decline_reason, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
      [vendors[n], id, n, v.name, `quotes@${v.name.split(" ")[0].toLowerCase()}.example`, secret(18), seed.status === "draft" ? null : seed.createdAt, v.viewed ? seed.createdAt : null, v.declined ? ago(11) : null, v.declined ?? "", seed.createdAt]);
    if (!v.quote) continue;
    const quoteId = newId("quo");
    await q("insert into quotes (id, invite_id, request_id, delivery_days, delivery_charge_paise, note, submitted_at) values ($1,$2,$3,$4,$5,$6,$7)",
      [quoteId, vendors[n], id, v.quote.days, v.quote.delivery * 100, v.quote.note ?? "", new Date(seed.createdAt.getTime() + (v.quote.after ?? 20 + n * 6) * 3600000)]);
    for (const [k, price] of v.quote.prices.entries())
      await q("insert into quote_lines (quote_id, item_id, unit_paise, gst_bp, remark) values ($1,$2,$3,$4,$5)",
        [quoteId, items[k], price == null ? null : Math.round(price * 100), v.quote.gst ?? 1800, v.quote.remarks?.[k] ?? ""]);
  }
  for (const x of seed.questions ?? [])
    await q("insert into questions (id, request_id, invite_id, body, answer, answered_at) values ($1,$2,$3,$4,$5,$6)", [newId("qst"), id, vendors[x.vendor], x.body, x.answer ?? null, x.answer ? ago(40) : null]);
  for (const [item, vendor] of Object.entries(seed.award ?? {}))
    await q("insert into award_lines (request_id, item_id, invite_id) values ($1,$2,$3)", [id, items[Number(item)], vendors[vendor]]);
  if (seed.award) await q("update invites set told_at = $2, confirmed_at = $2 where request_id = $1 and id in (select invite_id from award_lines where request_id = $1)", [id, ago(24 * 12 - 6)]);
  for (const [actor, body, hours] of [...seed.events].reverse())
    await q("insert into events (request_id, actor, body, created_at) values ($1,$2,$3,$4)", [id, actor === "Demo" ? owner : actor, body, ago(hours)]);
}

/** A new account gets one worked example, ready to open, so the first screen isn't blank. */
export async function seedStarter(q: Sql, workspaceId: string, owner: string) {
  const sample = chairs();
  await insert(q, workspaceId, { ...sample, title: "Sample: furniture for a new office" }, owner);
}

async function seedDemo(q: Sql, workspaceId: string) {
  for (const seed of [pantry(), laptops(), chairs(), cameras()]) await insert(q, workspaceId, seed, "Demo");
}

export async function resetDemo(workspaceId: string) {
  await transaction(async (q) => {
    const [ws] = await q("select is_demo from workspaces where id = $1 for update", [workspaceId]);
    if (!ws?.is_demo) return;
    await q("delete from requests where workspace_id = $1", [workspaceId]);
    await q("update workspaces set next_ref = 1 where id = $1", [workspaceId]);
    await seedDemo(q, workspaceId);
  });
}

export async function ensureDemo() {
  const [found] = await sql("select id from users where email = $1", [DEMO.email]);
  if (found) return;
  const hash = await hashPassword(DEMO.password);
  await transaction(async (q) => {
    await q("select pg_advisory_xact_lock(730512)");
    const [again] = await q("select id from users where email = $1", [DEMO.email]);
    if (again) return;
    const workspaceId = newId("wsp");
    await q("insert into workspaces (id, name, is_demo) values ($1,$2,true)", [workspaceId, "Northbridge Labs"]);
    await q("insert into users (id, workspace_id, email, name, password_hash) values ($1,$2,$3,$4,$5)", [newId("usr"), workspaceId, DEMO.email, "Demo Buyer", hash]);
    await seedDemo(q, workspaceId);
  });
}

/**
 * Several people share the demo account, days apart. On each sign-in, whatever earlier visitors used up is put back:
 * a request with sealed quotes, one that's still open, and a draft. Nothing a visitor made is touched.
 */
export async function topUpDemo() {
  const [user] = await sql("select workspace_id from users where email = $1", [DEMO.email]);
  if (!user) return;
  const id = user.workspace_id as string;
  const ready = await demoGuide(id);
  if (ready.sealed && ready.vendor && ready.draft) return;
  await transaction(async (q) => {
    await q("select id from workspaces where id = $1 for update", [id]);
    const missing = await demoGuide(id, q);
    for (const [seed, there] of [[laptops(), missing.vendor], [chairs(), missing.sealed], [cameras(), missing.draft]] as const) {
      if (there) continue;
      // Yesterday's used copies go, so the list doesn't fill up with the same title.
      await q("delete from requests where workspace_id = $1 and title = $2 and created_by = 'Claude' and updated_at < now() - interval '12 hours'", [id, seed.title]);
      await insert(q, id, seed, "Demo");
    }
  });
}

/** Where the demo guide on the requests page points. Anything a visitor has already used up drops off the list. */
export async function demoGuide(workspaceId: string, q: Sql = sql) {
  const [sealed] = await q("select id from requests where workspace_id = $1 and title = $2 and opened_at is null and status = 'open' order by ref limit 1", [workspaceId, chairs().title]);
  const [draft] = await q("select id from requests where workspace_id = $1 and title = $2 and status = 'draft' order by ref limit 1", [workspaceId, cameras().title]);
  const [vendor] = await q("select v.token from invites v join requests r on r.id = v.request_id left join quotes qt on qt.invite_id = v.id where r.workspace_id = $1 and r.title = $2 and r.status = 'open' and r.closes_at > now() and qt.id is null and v.declined_at is null order by v.position desc limit 1", [workspaceId, laptops().title]);
  return { sealed: sealed?.id as string | undefined, draft: draft?.id as string | undefined, vendor: vendor?.token as string | undefined };
}
