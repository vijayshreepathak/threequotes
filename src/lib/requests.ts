import "server-only";
import { compare, lineTotal, planTotal, type CompareQuote, type Picks } from "./compare";
import { newId, secret } from "./crypto";
import { sql, transaction, type Row, type Sql } from "./db";
import { day, listNames, moment, orderNumber, quantity, rupeesRounded } from "./format";
import {
  detailsInput, itemInput, LIMITS, normaliseEmail, normalisePhone, parse, quoteInput, vendorInput,
  type DetailsInput, type ItemInput, type QuoteInput, type VendorInput,
} from "./input";
import { UserError, type Actor, type Item, type OpenedQuote, type PastVendor, type RequestSummary, type RequestView, type Status, type VendorView } from "./types";

/*
 * Every rule about a purchase request lives in this file. The screens and the MCP server both call it,
 * so Claude can never do something the app wouldn't allow, and the other way round.
 *
 *   draft -> open -> closed -> (quotes opened) -> awarded
 *
 * "closed" is worked out from the clock, not set by a job, so a deadline can't be missed.
 */

const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
const effective = (r: Row): Status => (r.status === "open" && new Date(r.closes_at) <= new Date() ? "closed" : r.status);
const NOT_FOUND = "That request doesn't exist in this workspace.";

async function log(q: Sql, requestId: string, actor: string, body: string) {
  await q("insert into events (request_id, actor, body) values ($1,$2,$3)", [requestId, actor, body]);
}

/** Locks the row, so two people (or a person and Claude) can't change one request at the same moment. */
async function lock(q: Sql, actor: Actor, id: string): Promise<Row & { status: Status }> {
  const ref = /^rq-?0*(\d+)$/i.exec(id.trim());
  const [row] = ref
    ? await q("select * from requests where workspace_id = $1 and ref = $2 for update", [actor.workspaceId, Number(ref[1])])
    : await q("select * from requests where workspace_id = $1 and id = $2 for update", [actor.workspaceId, id]);
  if (!row) throw new UserError(NOT_FOUND, "not_found");
  return { ...row, status: effective(row) } as Row & { status: Status };
}

const bump = (q: Sql, id: string) => q("update requests set version = version + 1, updated_at = now() where id = $1", [id]);

function checkDates(d: { closesAt: Date; deliverBy: string | null }) {
  if (Number.isNaN(d.closesAt.getTime())) throw new UserError("The closing time isn't a valid date.");
  if (d.closesAt.getTime() <= Date.now()) throw new UserError(`The closing time (${moment(d.closesAt)}) has already passed. It is now ${moment(new Date())}.`);
  if (d.closesAt.getTime() > Date.now() + 366 * 86400000) throw new UserError("The closing time can be at most a year away.");
  if (d.deliverBy) {
    if (Number.isNaN(Date.parse(d.deliverBy)) || new Date(d.deliverBy).toISOString().slice(0, 10) !== d.deliverBy) throw new UserError(`${d.deliverBy} isn't a real date.`);
    const closeDay = new Date(d.closesAt.getTime() + 330 * 60000).toISOString().slice(0, 10);
    if (d.deliverBy < closeDay) throw new UserError(`Delivery (${day(d.deliverBy)}) can't be before quotes close (${moment(d.closesAt)}).`);
  }
}

/** Five in the evening IST, three days out, skipping Sunday. */
export function defaultClosing(now = new Date()): Date {
  const ist = new Date(now.getTime() + 330 * 60000);
  ist.setUTCDate(ist.getUTCDate() + 3);
  if (ist.getUTCDay() === 0) ist.setUTCDate(ist.getUTCDate() + 1);
  ist.setUTCHours(17, 0, 0, 0);
  return new Date(ist.getTime() - 330 * 60000);
}

async function writeItems(q: Sql, requestId: string, items: (ItemInput & { id?: string })[]) {
  if (items.length > LIMITS.items) throw new UserError(`A request can have up to ${LIMITS.items} items. Split this into two.`);
  const existing = new Set((await q("select id from items where request_id = $1", [requestId])).map((r) => r.id));
  const keep: string[] = [];
  for (const [position, raw] of items.entries()) {
    const item = parse(itemInput, raw);
    const values = [item.name, item.spec, Math.round(item.quantity * 1000), item.unit || "nos", position];
    if (raw.id && existing.has(raw.id)) {
      await q("update items set name=$1, spec=$2, qty_milli=$3, unit=$4, position=$5 where id=$6", [...values, raw.id]);
      keep.push(raw.id);
    } else {
      const id = newId("itm");
      await q("insert into items (name, spec, qty_milli, unit, position, id, request_id) values ($1,$2,$3,$4,$5,$6,$7)", [...values, id, requestId]);
      keep.push(id);
    }
  }
  await q("delete from items where request_id = $1 and not (id = any($2::text[]))", [requestId, keep]);
}

async function writeVendors(q: Sql, requestId: string, vendors: VendorInput[]): Promise<{ added: string[]; skipped: string[] }> {
  const rows = await q("select vendor_name, phone, email, position from invites where request_id = $1", [requestId]);
  const added: string[] = [], skipped: string[] = [];
  let position = Math.max(-1, ...rows.map((r) => r.position));
  for (const raw of vendors) {
    const v = parse(vendorInput, raw);
    const phone = normalisePhone(v.phone ?? ""), email = normaliseEmail(v.email ?? "");
    const same = rows.some((r) => r.vendor_name.toLowerCase() === v.name.toLowerCase() || (phone && r.phone === phone) || (email && r.email === email));
    if (same) { skipped.push(v.name); continue; }
    if (rows.length >= LIMITS.vendors) throw new UserError(`A request can go to up to ${LIMITS.vendors} vendors.`);
    const row = { vendor_name: v.name, phone, email, position: ++position };
    await q("insert into invites (id, request_id, position, vendor_name, phone, email, token) values ($1,$2,$3,$4,$5,$6,$7)",
      [newId("ven"), requestId, row.position, v.name, phone, email, secret(18)]);
    rows.push(row);
    added.push(v.name);
  }
  return { added, skipped };
}

// ---------------------------------------------------------------- reading

export async function listRequests(workspaceId: string): Promise<RequestSummary[]> {
  const rows = await sql(
    `select r.*,
       (select count(*)::int from items i where i.request_id = r.id) as item_count,
       (select count(*)::int from questions x where x.request_id = r.id and x.answer is null) as open_questions,
       (select count(*)::int from quote_entries e join invites v on v.id = e.invite_id where v.request_id = r.id) as to_check,
       coalesce((select json_agg(json_build_object('quoted', q.id is not null, 'declined', v.declined_at is not null) order by v.position)
          from invites v left join quotes q on q.invite_id = v.id where v.request_id = r.id), '[]'::json) as vendors
     from requests r where r.workspace_id = $1 order by r.created_at desc, r.ref desc limit 200`, [workspaceId]);
  const awarded = rows.filter((r) => r.status === "awarded").map((r) => r.id);
  const totals = new Map<string, number>();
  await Promise.all(awarded.map(async (id) => {
    const view = await load(sql, "id = $1", [id]);
    if (view?.award && view.quotes) totals.set(id, planTotal(view.award, view.items, view.quotes).totalPaise);
  }));
  return rows.map((r) => ({
    id: r.id, ref: r.ref, title: r.title, status: effective(r), closesAt: iso(r.closes_at)!, openedAt: iso(r.opened_at),
    itemCount: r.item_count, createdBy: r.created_by, vendors: r.vendors, awardTotalPaise: totals.get(r.id) ?? null, openQuestions: r.open_questions, toCheck: r.to_check, isNew: Date.now() - new Date(r.created_at).getTime() < 15_000,
  }));
}

export async function getRequest(workspaceId: string, id: string): Promise<RequestView> {
  const ref = /^rq-?0*(\d+)$/i.exec(id.trim());
  const view = ref
    ? await load(sql, "workspace_id = $1 and ref = $2", [workspaceId, Number(ref[1])])
    : await load(sql, "workspace_id = $1 and id = $2", [workspaceId, id]);
  if (!view) throw new UserError(NOT_FOUND, "not_found");
  return view;
}

/** The pool can run reads side by side. A transaction holds one connection, so it takes them in turn. */
async function inParallel(q: Sql, reads: (() => Promise<Row[]>)[]): Promise<Row[][]> {
  if (q === sql) return Promise.all(reads.map((read) => read()));
  const results: Row[][] = [];
  for (const read of reads) results.push(await read());
  return results;
}

async function load(q: Sql, where: string, params: unknown[]): Promise<RequestView | null> {
  const [r] = await q(`select * from requests where ${where}`, params);
  if (!r) return null;
  const [items, invites, questions, events, quoteRows, awards] = await inParallel(q, [
    () => q("select * from items where request_id = $1 order by position", [r.id]),
    () => q("select v.*, q.submitted_at, q.revision, q.entered_by, e.payload as entry, e.created_by as entry_by, e.created_at as entry_at from invites v left join quotes q on q.invite_id = v.id left join quote_entries e on e.invite_id = v.id where v.request_id = $1 order by v.position", [r.id]),
    () => q("select x.*, v.vendor_name from questions x join invites v on v.id = x.invite_id where x.request_id = $1 order by x.created_at", [r.id]),
    () => q("select * from events where request_id = $1 order by id desc limit 60", [r.id]),
    // Sealed means sealed: until someone opens the quotes, the prices don't leave the database.
    () => r.opened_at
      ? q("select q.*, v.vendor_name, l.item_id, l.unit_paise, l.gst_bp, l.remark from quotes q join invites v on v.id = q.invite_id left join quote_lines l on l.quote_id = q.id where q.request_id = $1 order by v.position", [r.id])
      : Promise.resolve([]),
    () => q("select * from award_lines where request_id = $1", [r.id]),
  ]);

  const itemViews: Item[] = items.map((i) => ({ id: i.id, name: i.name, spec: i.spec, qtyMilli: Number(i.qty_milli), unit: i.unit }));
  let quotes: OpenedQuote[] | null = null;
  if (r.opened_at) {
    const byVendor = new Map<string, OpenedQuote>();
    for (const row of quoteRows) {
      const quote: OpenedQuote = byVendor.get(row.invite_id) ?? {
        vendorId: row.invite_id, vendorName: row.vendor_name, deliveryDays: row.delivery_days, deliveryChargePaise: Number(row.delivery_charge_paise),
        note: row.note, submittedAt: iso(row.submitted_at)!, lines: [], remarks: {},
      };
      if (row.item_id) {
        quote.lines.push({ itemId: row.item_id, unitPaise: row.unit_paise == null ? null : Number(row.unit_paise), gstBp: row.gst_bp });
        if (row.remark) quote.remarks[row.item_id] = row.remark;
      }
      byVendor.set(row.invite_id, quote);
    }
    quotes = [...byVendor.values()];
  }
  return {
    id: r.id, ref: r.ref, title: r.title, brief: r.brief, deliverTo: r.deliver_to, deliverBy: r.deliver_by, paymentTerms: r.payment_terms,
    budgetPaise: r.budget_paise == null ? null : Number(r.budget_paise), closesAt: iso(r.closes_at)!, status: effective(r), openedAt: iso(r.opened_at),
    awardedAt: iso(r.awarded_at), awardNote: r.award_note, recommendation: r.recommendation, recommendationPicks: r.recommendation_picks,
    createdBy: r.created_by, version: r.version, items: itemViews,
    vendors: invites.map((v) => ({
      id: v.id, name: v.vendor_name, phone: v.phone, email: v.email, path: `/q/${v.token}`, sharedAt: iso(v.shared_at), viewedAt: iso(v.viewed_at),
      quotedAt: iso(v.submitted_at), revision: v.revision ?? 0, declinedAt: iso(v.declined_at), declineReason: v.decline_reason,
      enteredBy: v.entered_by, entry: v.entry ? { ...v.entry, by: v.entry_by, at: iso(v.entry_at)! } : null,
      nudgedAt: iso(v.nudged_at), toldAt: iso(v.told_at), confirmedAt: iso(v.confirmed_at),
    })),
    questions: questions.map((x) => ({ id: x.id, vendorName: x.vendor_name, body: x.body, suggestedAnswer: x.suggested_answer, answer: x.answer, createdAt: iso(x.created_at)! })),
    events: events.map((e) => ({ actor: e.actor, body: e.body, at: iso(e.created_at)! })),
    quotes, comparison: quotes ? compare(itemViews, quotes, new Date(r.closes_at), r.deliver_by) : null,
    award: awards.length ? Object.fromEntries(awards.map((a) => [a.item_id, a.invite_id])) : null,
  };
}

/** Everyone this workspace has invited before, with how they behaved. Matched by name, ignoring case. */
export async function vendorBook(workspaceId: string): Promise<PastVendor[]> {
  const rows = await sql(
    `select (array_agg(v.vendor_name order by v.created_at desc))[1] as name,
        coalesce((array_agg(v.phone order by v.created_at desc) filter (where v.phone <> ''))[1], '') as phone,
        coalesce((array_agg(v.email order by v.created_at desc) filter (where v.email <> ''))[1], '') as email,
        count(*)::int as invited, count(q.id)::int as quoted, count(a.goods)::int as won,
        coalesce(sum(a.goods + q.delivery_charge_paise), 0)::bigint as spend,
        avg(extract(epoch from q.submitted_at - v.shared_at) / 3600) filter (where q.submitted_at > v.shared_at) as reply_hours,
        max(v.created_at) as last_asked
     from invites v join requests r on r.id = v.request_id
     left join quotes q on q.invite_id = v.id
     left join lateral (
       select sum(net.n + round(net.n * l.gst_bp / 10000.0)) as goods
       from award_lines w join items i on i.id = w.item_id join quote_lines l on l.quote_id = q.id and l.item_id = i.id
       cross join lateral (select round(i.qty_milli * l.unit_paise / 1000.0) as n) net
       where w.invite_id = v.id and r.status = 'awarded'
     ) a on true
     where r.workspace_id = $1 and r.status <> 'draft'
     group by lower(v.vendor_name) order by quoted desc, invited desc, name limit 200`, [workspaceId]);
  return rows.map((r) => ({
    name: r.name, phone: r.phone, email: r.email, invited: r.invited, quoted: r.quoted, won: r.won, spendPaise: Number(r.spend),
    replyHours: r.reply_hours == null ? null : Number(r.reply_hours), lastAsked: iso(r.last_asked)!,
  }));
}

// ---------------------------------------------------------------- writing the request

export interface NewRequest extends Partial<DetailsInput> { title: string; items: ItemInput[]; vendors?: VendorInput[] }

export async function createRequest(actor: Actor, input: NewRequest): Promise<{ id: string; duplicate: boolean }> {
  const details = parse(detailsInput, {
    title: input.title, brief: input.brief ?? "", deliverTo: input.deliverTo ?? "", deliverBy: input.deliverBy ?? null,
    paymentTerms: input.paymentTerms ?? "", budgetRupees: input.budgetRupees ?? null, closesAt: input.closesAt ?? defaultClosing(),
  });
  checkDates(details);
  return transaction(async (q) => {
    // Locks the workspace, which also makes the duplicate check below safe.
    const [ws] = await q("update workspaces set next_ref = next_ref + 1 where id = $1 returning next_ref - 1 as ref", [actor.workspaceId]);
    if (actor.name === "Claude") {
      // Chat clients retry when a reply is slow. The same request twice in two minutes is a retry, not a second order.
      const [twin] = await q("select id from requests where workspace_id = $1 and title = $2 and created_by = 'Claude' and status = 'draft' and created_at > now() - interval '2 minutes'", [actor.workspaceId, details.title]);
      if (twin) {
        await q("update workspaces set next_ref = next_ref - 1 where id = $1", [actor.workspaceId]);
        return { id: twin.id, duplicate: true };
      }
    }
    const id = newId("req");
    await q(
      `insert into requests (id, workspace_id, ref, title, brief, deliver_to, deliver_by, payment_terms, budget_paise, closes_at, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [id, actor.workspaceId, ws.ref, details.title, details.brief, details.deliverTo, details.deliverBy, details.paymentTerms,
        details.budgetRupees == null ? null : Math.round(details.budgetRupees * 100), details.closesAt, actor.name]);
    await writeItems(q, id, input.items);
    await writeVendors(q, id, input.vendors ?? []);
    await log(q, id, actor.name, "wrote the first draft");
    return { id, duplicate: false };
  });
}

export interface DraftPatch extends Partial<DetailsInput> {
  items?: (ItemInput & { id?: string })[];
  addItems?: ItemInput[];
  changeItems?: ({ id: string } & Partial<ItemInput>)[];
  removeItemIds?: string[];
}

/** `version` is what the editor last saw. If someone else saved since, nothing is overwritten. */
export async function updateDraft(actor: Actor, id: string, patch: DraftPatch, version?: number): Promise<number> {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status !== "draft") throw new UserError("Vendors already have this request, so it's locked. Move it back to draft first, which is possible until the first quote arrives.", "conflict");
    if (version != null && version !== r.version) throw new UserError("This request changed while you were editing.", "conflict");
    const details = parse(detailsInput, {
      title: patch.title ?? r.title, brief: patch.brief ?? r.brief, deliverTo: patch.deliverTo ?? r.deliver_to,
      deliverBy: patch.deliverBy !== undefined ? patch.deliverBy : r.deliver_by, paymentTerms: patch.paymentTerms ?? r.payment_terms,
      budgetRupees: patch.budgetRupees !== undefined ? patch.budgetRupees : r.budget_paise == null ? null : Number(r.budget_paise) / 100,
      closesAt: patch.closesAt ?? new Date(r.closes_at),
    });
    // An old draft may have a closing time in the past. That only blocks publishing, not typing.
    if (patch.closesAt || patch.deliverBy) checkDates(details);
    await q("update requests set title=$1, brief=$2, deliver_to=$3, deliver_by=$4, payment_terms=$5, budget_paise=$6, closes_at=$7 where id=$8",
      [details.title, details.brief, details.deliverTo, details.deliverBy, details.paymentTerms, details.budgetRupees == null ? null : Math.round(details.budgetRupees * 100), details.closesAt, r.id]);

    if (patch.items) await writeItems(q, r.id, patch.items);
    else if (patch.addItems || patch.changeItems || patch.removeItemIds) {
      const current = await q("select * from items where request_id = $1 order by position", [r.id]);
      const known = new Set(current.map((i) => i.id));
      for (const ref of [...(patch.changeItems ?? []).map((c) => c.id), ...(patch.removeItemIds ?? [])])
        if (!known.has(ref)) throw new UserError(`There is no item ${ref} on this request. Read the request again for current item ids.`, "not_found");
      const changes = new Map((patch.changeItems ?? []).map((c) => [c.id, c]));
      const next = current.filter((i) => !patch.removeItemIds?.includes(i.id)).map((i) => {
        const c = changes.get(i.id);
        return { id: i.id, name: c?.name ?? i.name, spec: c?.spec ?? i.spec, quantity: c?.quantity ?? Number(i.qty_milli) / 1000, unit: c?.unit ?? i.unit };
      });
      await writeItems(q, r.id, [...next, ...(patch.addItems ?? [])]);
    }
    await bump(q, r.id);
    // Typing autosaves, so a person's edits collapse into one line in the history.
    const [last] = await q("select actor, body from events where request_id = $1 order by id desc limit 1", [r.id]);
    if (!(last?.actor === actor.name && last.body === "edited the draft")) await log(q, r.id, actor.name, "edited the draft");
    return r.version + 1;
  });
}

export async function addVendors(actor: Actor, id: string, vendors: VendorInput[]) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status !== "draft" && r.status !== "open") throw new UserError("This request is closed, so it can't take new vendors.", "conflict");
    const result = await writeVendors(q, r.id, vendors);
    if (result.added.length) { await bump(q, r.id); await log(q, r.id, actor.name, `added ${listNames(result.added)}`); }
    return result;
  });
}

export async function removeVendor(actor: Actor, id: string, vendorId: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status !== "draft" && r.status !== "open") throw new UserError("This request is closed, so its vendor list is final.", "conflict");
    const [v] = await q("select v.vendor_name, q.id as quote_id from invites v left join quotes q on q.invite_id = v.id where v.id = $1 and v.request_id = $2", [vendorId, r.id]);
    if (!v) return;
    if (v.quote_id) throw new UserError(`${v.vendor_name} has already quoted, so they stay on the list.`, "conflict");
    await q("delete from invites where id = $1", [vendorId]);
    await bump(q, r.id);
    await log(q, r.id, actor.name, `removed ${v.vendor_name}`);
  });
}

export type Sent = "link" | "nudge" | "result";

/** Records what the buyer sent from their own WhatsApp or email. Sending the same thing twice is noted once. */
export async function markSent(actor: Actor, id: string, vendorId: string, what: Sent) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (what === "result" ? r.status !== "awarded" && r.status !== "cancelled" : r.status !== "open") return;
    const column = { link: "shared_at", nudge: "nudged_at", result: "told_at" }[what];
    // A second reminder a day later is worth recording. A double click isn't.
    const again = what === "nudge" ? "or nudged_at < now() - interval '10 minutes'" : "";
    const [v] = await q(`update invites set ${column} = now() where id = $1 and request_id = $2 and (${column} is null ${again}) returning vendor_name`, [vendorId, r.id]);
    if (!v) return;
    await bump(q, r.id);
    await log(q, r.id, actor.name, { link: `sent the link to ${v.vendor_name}`, nudge: `reminded ${v.vendor_name}`, result: `told ${v.vendor_name} the result` }[what]);
  });
}

// ---------------------------------------------------------------- moving it along

export async function publish(actor: Actor, id: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status === "open") return; // a double click
    if (r.status !== "draft") throw new UserError("Only a draft can be published.", "conflict");
    const [{ n: items }] = await q("select count(*)::int as n from items where request_id = $1", [r.id]);
    const [{ n: vendors }] = await q("select count(*)::int as n from invites where request_id = $1", [r.id]);
    if (!items) throw new UserError("Add at least one item before publishing.");
    if (!vendors) throw new UserError("Add at least one vendor before publishing.");
    checkDates({ closesAt: new Date(r.closes_at), deliverBy: r.deliver_by });
    await q("update requests set status = 'open' where id = $1", [r.id]);
    await bump(q, r.id);
    await log(q, r.id, actor.name, `published it to ${vendors} ${vendors === 1 ? "vendor" : "vendors"}`);
  });
}

export async function backToDraft(actor: Actor, id: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status !== "open") throw new UserError("Only an open request can go back to draft.", "conflict");
    const [{ n }] = await q("select count(*)::int as n from quotes where request_id = $1", [r.id]);
    if (n) throw new UserError("A vendor has already quoted on this version, so the items are locked.", "conflict");
    await q("update requests set status = 'draft' where id = $1", [r.id]);
    await bump(q, r.id);
    await log(q, r.id, actor.name, "moved it back to draft");
  });
}

/** Works while open, and also after closing if nobody has seen a price yet. */
export async function extendDeadline(actor: Actor, id: string, closesAt: Date) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.opened_at) throw new UserError("The quotes have been opened, so bidding can't restart.", "conflict");
    if (r.status !== "open" && r.status !== "closed") throw new UserError("There is no deadline to extend.", "conflict");
    checkDates({ closesAt, deliverBy: r.deliver_by });
    if (closesAt <= new Date(r.closes_at)) throw new UserError("Pick a time later than the current one. To finish sooner, close it now.");
    await q("update requests set status = 'open', closes_at = $1 where id = $2", [closesAt, r.id]);
    await bump(q, r.id);
    await log(q, r.id, actor.name, `moved the deadline to ${moment(closesAt)}`);
  });
}

export async function closeNow(actor: Actor, id: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status === "closed") return;
    if (r.status !== "open") throw new UserError("Only an open request can be closed.", "conflict");
    const [{ n }] = await q("select count(*)::int as n from quotes where request_id = $1", [r.id]);
    const [{ n: waiting }] = await q("select count(*)::int as n from quote_entries e join invites v on v.id = e.invite_id where v.request_id = $1", [r.id]);
    if (!n && !waiting) throw new UserError("No quotes have come in yet. Cancel the request if you don't need it any more.");
    await q("update requests set status = 'closed', closes_at = now() where id = $1", [r.id]);
    await bump(q, r.id);
    await log(q, r.id, actor.name, "closed it early");
  });
}

export async function openQuotes(actor: Actor, id: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.opened_at) return;
    if (r.status !== "closed") throw new UserError("Quotes stay sealed until the request closes.", "conflict");
    const [{ n }] = await q("select count(*)::int as n from quotes where request_id = $1", [r.id]);
    const waiting = await q("select v.vendor_name from quote_entries e join invites v on v.id = e.invite_id where v.request_id = $1 order by v.position", [r.id]);
    if (waiting.length) throw new UserError(`Check the quote from ${listNames(waiting.map((v) => v.vendor_name))} first, so it's counted with the others.`, "conflict");
    if (!n) throw new UserError("Nobody quoted. Extend the deadline and nudge your vendors.");
    await q("update requests set status = 'closed', opened_at = now() where id = $1", [r.id]);
    await bump(q, r.id);
    await log(q, r.id, actor.name, `opened ${n} ${n === 1 ? "quote" : "quotes"}`);
  });
}

function checkPicks(view: RequestView, picks: Picks): Picks {
  const clean: Picks = {};
  for (const [itemId, vendorId] of Object.entries(picks)) {
    const item = view.items.find((i) => i.id === itemId);
    if (!item) throw new UserError(`There is no item ${itemId} on this request.`, "not_found");
    const quote = view.quotes?.find((q) => q.vendorId === vendorId);
    if (!quote) throw new UserError(`${vendorId} didn't quote on this request.`, "not_found");
    if (view.comparison!.cells[itemId][vendorId] == null) throw new UserError(`${quote.vendorName} didn't price "${item.name}".`);
    clean[itemId] = vendorId;
  }
  if (!Object.keys(clean).length) throw new UserError("Pick a vendor for at least one item.");
  return clean;
}

export async function award(actor: Actor, id: string, picks: Picks, note: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status === "awarded") throw new UserError("This request has already been awarded.", "conflict");
    if (r.status !== "closed" || !r.opened_at) throw new UserError("Open the quotes before awarding.", "conflict");
    const view = (await load(q, "id = $1", [r.id]))!;
    const chosen = checkPicks(view, picks);
    const plan = planTotal(chosen, view.items, view.quotes as CompareQuote[]);
    const orderedItems = view.items.filter((i) => chosen[i.id]);
    const cheapest = compare(orderedItems, view.quotes as CompareQuote[], new Date(view.closesAt), view.deliverBy).bestSplit!;
    const reason = note.trim().slice(0, 1000);
    if (plan.totalPaise > cheapest.totalPaise && reason.length < 5)
      throw new UserError(`This costs ${rupeesRounded(plan.totalPaise - cheapest.totalPaise)} more than the cheapest option. Add a reason, so finance has it on record.`);
    await q("delete from award_lines where request_id = $1", [r.id]);
    for (const [itemId, vendorId] of Object.entries(chosen))
      await q("insert into award_lines (request_id, item_id, invite_id) values ($1,$2,$3)", [r.id, itemId, vendorId]);
    await q("update requests set status = 'awarded', awarded_at = now(), award_note = $1 where id = $2", [reason, r.id]);
    await bump(q, r.id);
    const names = listNames(view.quotes!.filter((x) => plan.vendorIds.includes(x.vendorId)).map((x) => x.vendorName));
    await log(q, r.id, actor.name, `awarded ${rupeesRounded(plan.totalPaise)} to ${names}`);
  });
}

export async function cancel(actor: Actor, id: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status === "awarded") throw new UserError("An awarded request can't be cancelled.", "conflict");
    if (r.status === "draft") { await q("delete from requests where id = $1", [r.id]); return; }
    await q("update requests set status = 'cancelled' where id = $1", [r.id]);
    await bump(q, r.id);
    await log(q, r.id, actor.name, "cancelled it");
  });
}

export async function duplicateRequest(actor: Actor, id: string): Promise<string> {
  const v = await getRequest(actor.workspaceId, id);
  const { id: copy } = await createRequest(actor, {
    title: v.title, brief: v.brief, deliverTo: v.deliverTo, paymentTerms: v.paymentTerms, budgetRupees: v.budgetPaise == null ? null : v.budgetPaise / 100,
    items: v.items.map((i) => ({ name: i.name, spec: i.spec, quantity: i.qtyMilli / 1000, unit: i.unit })),
    vendors: v.vendors.map((x) => ({ name: x.name, phone: x.phone, email: x.email })),
  });
  return copy;
}

export async function answerQuestion(actor: Actor, id: string, questionId: string, answer: string) {
  const body = answer.trim();
  if (!body) throw new UserError("Write an answer first.");
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status !== "open") throw new UserError("Bidding has closed, so vendors won't see new answers.", "conflict");
    const [x] = await q("update questions set answer = $1, answered_at = now() where id = $2 and request_id = $3 returning id", [body.slice(0, 2000), questionId, r.id]);
    if (!x) throw new UserError("That question no longer exists.", "not_found");
    await bump(q, r.id);
    await log(q, r.id, actor.name, "answered a question for all vendors");
  });
}

// ---------------------------------------------------------------- what Claude may only suggest

export async function suggestAnswer(actor: Actor, id: string, questionId: string, answer: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    const [x] = await q("update questions set suggested_answer = $1 where id = $2 and request_id = $3 and answer is null returning id", [answer.trim().slice(0, 2000), questionId, r.id]);
    if (!x) throw new UserError("That question doesn't exist or already has an answer.", "not_found");
    await bump(q, r.id);
    await log(q, r.id, actor.name, "suggested an answer to a question");
  });
}

export async function recommend(actor: Actor, id: string, picks: Picks, reasoning: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (!r.opened_at) throw new UserError("The quotes are still sealed. A person has to open them in the app first.", "conflict");
    if (r.status !== "closed") throw new UserError("This request is already decided.", "conflict");
    const view = (await load(q, "id = $1", [r.id]))!;
    const clean = checkPicks(view, picks);
    await q("update requests set recommendation = $1, recommendation_picks = $2 where id = $3", [reasoning.trim().slice(0, 2000), JSON.stringify(clean), r.id]);
    await bump(q, r.id);
    await log(q, r.id, actor.name, "recommended an award");
    return planTotal(clean, view.items, view.quotes as CompareQuote[]);
  });
}

// ---------------------------------------------------------------- the vendor's side. A token is the only key.

async function byToken(q: Sql, token: string, forUpdate = false) {
  const [row] = await q(
    `select v.id as invite_id, v.vendor_name, v.position as vendor_position, v.declined_at, v.viewed_at, v.confirmed_at, r.*, w.name as buyer
     from invites v join requests r on r.id = v.request_id join workspaces w on w.id = r.workspace_id
     where v.token = $1 ${forUpdate ? "for update of r" : ""}`, [token]);
  return row ? { ...row, status: effective(row) } as Row & { status: Status } : null;
}

export async function vendorView(token: string): Promise<VendorView | null> {
  const r = await byToken(sql, token);
  if (!r) return null;
  const draft = r.status === "draft";
  const [items, [quote], questions, awards] = await Promise.all([
    draft ? [] : sql("select * from items where request_id = $1 order by position", [r.id]),
    sql("select * from quotes where invite_id = $1", [r.invite_id]),
    sql("select * from questions where request_id = $1 and (answer is not null or invite_id = $2) order by created_at", [r.id, r.invite_id]),
    r.status === "awarded" ? sql("select item_id from award_lines where request_id = $1 and invite_id = $2", [r.id, r.invite_id]) : null,
  ]);
  const lines = quote ? await sql("select * from quote_lines where quote_id = $1", [quote.id]) : [];
  const won = awards ? awards.map((a) => a.item_id as string) : null;
  const goods = (won ?? []).reduce((sum, id) => {
    const item = items.find((i) => i.id === id), line = lines.find((l) => l.item_id === id);
    return item && line ? sum + lineTotal(Number(item.qty_milli), Number(line.unit_paise), line.gst_bp) : sum;
  }, 0);
  // Built field by field on purpose: the budget, the other vendors and Claude's advice must never reach this page.
  return {
    buyer: r.buyer, vendorName: r.vendor_name, ref: r.ref, title: draft ? "" : r.title, brief: draft ? "" : r.brief, deliverTo: r.deliver_to, deliverBy: r.deliver_by,
    paymentTerms: r.payment_terms, closesAt: iso(r.closes_at)!, status: r.status, declinedAt: iso(r.declined_at),
    items: items.map((i) => ({ id: i.id, name: i.name, spec: i.spec, qtyMilli: Number(i.qty_milli), unit: i.unit })),
    quote: quote ? {
      enteredByBuyer: !!quote.entered_by, deliveryDays: quote.delivery_days, deliveryChargePaise: Number(quote.delivery_charge_paise), note: quote.note, revision: quote.revision, submittedAt: iso(quote.submitted_at)!,
      lines: lines.map((l) => ({ itemId: l.item_id, unitPaise: l.unit_paise == null ? null : Number(l.unit_paise), gstBp: l.gst_bp, remark: l.remark })),
    } : null,
    questions: questions.map((x) => ({ id: x.id, body: x.body, answer: x.answer, mine: x.invite_id === r.invite_id })),
    won,
    order: won?.length ? { number: orderNumber(r.ref, r.vendor_position), totalPaise: goods + Number(quote.delivery_charge_paise), confirmedAt: iso(r.confirmed_at) } : null,
  };
}

/** Called from the page's script, not on load, so WhatsApp's link preview doesn't count as the vendor opening it. */
export async function recordView(token: string) {
  await transaction(async (q) => {
    const r = await byToken(q, token, true);
    if (!r || r.viewed_at || r.status !== "open") return;
    await q("update invites set viewed_at = now() where id = $1", [r.invite_id]);
    await bump(q, r.id);
    await log(q, r.id, r.vendor_name, "opened the request");
  });
}

/** One way in for every quote, whoever typed it. A vendor's own quote always replaces one entered for them. */
async function saveQuote(q: Sql, request: Row, invite: { id: string; name: string }, input: QuoteInput, enteredBy: string | null): Promise<number> {
  const items = await q("select id from items where request_id = $1", [request.id]);
  const lines = new Map(input.lines.map((l) => [l.itemId, l]));
  if (items.some((i) => !lines.has(i.id)) || lines.size !== items.length)
    throw new UserError("The buyer changed this request. Reload the page to see the current items.", "conflict");
  if (![...lines.values()].some((l) => l.unitRupees != null)) throw new UserError("Price at least one item, or decline the request.");

  const [quote] = await q(
    `insert into quotes (id, invite_id, request_id, delivery_days, delivery_charge_paise, note, entered_by) values ($1,$2,$3,$4,$5,$6,$7)
     on conflict (invite_id) do update set delivery_days = excluded.delivery_days, delivery_charge_paise = excluded.delivery_charge_paise,
       note = excluded.note, entered_by = excluded.entered_by, revision = quotes.revision + 1, submitted_at = now()
     returning id, revision`,
    [newId("quo"), invite.id, request.id, input.deliveryDays, Math.round(input.deliveryChargeRupees * 100), input.note, enteredBy]);
  await q("delete from quote_lines where quote_id = $1", [quote.id]);
  for (const l of lines.values())
    await q("insert into quote_lines (quote_id, item_id, unit_paise, gst_bp, remark) values ($1,$2,$3,$4,$5)",
      [quote.id, l.itemId, l.unitRupees == null ? null : Math.round(l.unitRupees * 100), l.gstBp, l.remark]);
  await q("delete from quote_entries where invite_id = $1", [invite.id]);
  await q("update invites set declined_at = null, decline_reason = '', viewed_at = coalesce(viewed_at, now()) where id = $1", [invite.id]);
  await bump(q, request.id);
  await log(q, request.id, enteredBy ?? invite.name, enteredBy ? `entered the quote ${invite.name} sent, and sealed it` : quote.revision === 1 ? "sent a sealed quote" : "revised their sealed quote");
  return quote.revision;
}

export async function submitQuote(token: string, raw: QuoteInput): Promise<number> {
  const input = parse(quoteInput, raw);
  return transaction(async (q) => {
    const r = await byToken(q, token, true);
    if (!r) throw new UserError("This link is no longer valid. Ask the buyer for a new one.", "not_found");
    if (r.status !== "open") throw new UserError("Bidding has closed, so this quote wasn't saved.", "conflict");
    return saveQuote(q, r, { id: r.invite_id, name: r.vendor_name }, input, null);
  });
}

/** Finds the vendor and makes sure nobody types over a quote the vendor sent themselves. */
async function inviteToFill(q: Sql, r: Row, vendorId: string) {
  const [v] = await q("select v.id, v.vendor_name, q.id as quote_id, q.entered_by, e.created_at as entry_at from invites v left join quotes q on q.invite_id = v.id left join quote_entries e on e.invite_id = v.id where v.id = $1 and v.request_id = $2", [vendorId, r.id]);
  if (!v) throw new UserError("That vendor isn't on this request.", "not_found");
  if (v.quote_id && !v.entered_by) throw new UserError(`${v.vendor_name} already sent their own quote through the link, so it can't be typed over.`, "conflict");
  return v;
}

/** What Claude read from a vendor's photo or PDF. It waits here, outside the bidding, until a person has checked it. */
export async function proposeQuote(actor: Actor, id: string, vendorId: string, raw: QuoteInput) {
  const input = parse(quoteInput, raw);
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    if (r.status !== "open") throw new UserError(r.status === "draft" ? "This request isn't published yet, so it can't take quotes." : "Bidding has closed, so no more quotes can be added.", "conflict");
    const v = await inviteToFill(q, r, vendorId);
    const items = new Set((await q("select id from items where request_id = $1", [r.id])).map((i) => i.id));
    const unknown = input.lines.find((l) => !items.has(l.itemId));
    if (unknown) throw new UserError(`There is no item ${unknown.itemId} on this request. Read the request again for current item ids.`, "not_found");
    const given = new Map(input.lines.map((l) => [l.itemId, l]));
    // Anything Claude couldn't find on the page is left as "not quoted", for the person to fill in.
    const lines = [...items].map((itemId) => given.get(itemId) ?? { itemId, unitRupees: null, gstBp: 1800, remark: "" });
    if (!lines.some((l) => l.unitRupees != null)) throw new UserError("Give a unit price for at least one item.");
    await q("insert into quote_entries (invite_id, payload, created_by) values ($1,$2,$3) on conflict (invite_id) do update set payload = excluded.payload, created_by = excluded.created_by, created_at = now()", [v.id, JSON.stringify({ ...input, lines }), actor.name]);
    await bump(q, r.id);
    await log(q, r.id, actor.name, `read a quote from ${v.vendor_name}, for you to check`);
  });
}

/** A person has checked it (or typed it in from scratch). From here on it's sealed like any other quote. */
export async function enterQuote(actor: Actor, id: string, vendorId: string, raw: QuoteInput) {
  const input = parse(quoteInput, raw);
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    const v = await inviteToFill(q, r, vendorId);
    // If it arrived in time, checking it a little after the deadline is fine. Nobody has seen another price yet.
    const inTime = r.status === "open" || (r.status === "closed" && !r.opened_at && v.entry_at && new Date(v.entry_at) <= new Date(r.closes_at));
    if (!inTime) throw new UserError("Bidding has closed, so no more quotes can be added.", "conflict");
    await saveQuote(q, r, { id: v.id, name: v.vendor_name }, input, actor.name);
  });
}

export async function discardEntry(actor: Actor, id: string, vendorId: string) {
  return transaction(async (q) => {
    const r = await lock(q, actor, id);
    const [gone] = await q("delete from quote_entries e using invites v where e.invite_id = v.id and v.id = $1 and v.request_id = $2 returning v.vendor_name", [vendorId, r.id]);
    if (!gone) return;
    await bump(q, r.id);
    await log(q, r.id, actor.name, `discarded the quote read for ${gone.vendor_name}`);
  });
}

export async function declineRequest(token: string, reason: string) {
  return transaction(async (q) => {
    const r = await byToken(q, token, true);
    if (!r || r.status !== "open") throw new UserError("Bidding has closed.", "conflict");
    const [quote] = await q("select id from quotes where invite_id = $1", [r.invite_id]);
    if (quote) throw new UserError("You've already sent a quote. Revise it instead.", "conflict");
    await q("update invites set declined_at = now(), decline_reason = $1 where id = $2", [reason.trim().slice(0, 400), r.invite_id]);
    await bump(q, r.id);
    await log(q, r.id, r.vendor_name, "declined to quote");
  });
}

/** The vendor's yes to a purchase order. It closes the loop, so the buyer isn't left wondering. */
export async function confirmOrder(token: string) {
  return transaction(async (q) => {
    const r = await byToken(q, token, true);
    if (!r || r.status !== "awarded") throw new UserError("There is no order to confirm yet.", "conflict");
    const [line] = await q("select 1 as yes from award_lines where invite_id = $1 limit 1", [r.invite_id]);
    if (!line) throw new UserError("This order went to another vendor.", "forbidden");
    const [v] = await q("update invites set confirmed_at = now() where id = $1 and confirmed_at is null returning id", [r.invite_id]);
    if (!v) return;
    await bump(q, r.id);
    await log(q, r.id, r.vendor_name, "confirmed the order");
  });
}

export async function askQuestion(token: string, text: string) {
  const body = text.trim().slice(0, 1000);
  if (body.length < 3) throw new UserError("Write your question first.");
  return transaction(async (q) => {
    const r = await byToken(q, token, true);
    if (!r || r.status !== "open") throw new UserError("Bidding has closed.", "conflict");
    const [{ n }] = await q("select count(*)::int as n from questions where invite_id = $1 and answer is null", [r.invite_id]);
    if (n >= 5) throw new UserError("You have five questions waiting. The buyer will answer those first.");
    await q("insert into questions (id, request_id, invite_id, body) values ($1,$2,$3,$4)", [newId("qst"), r.id, r.invite_id, body]);
    await bump(q, r.id);
    await log(q, r.id, r.vendor_name, "asked a question");
  });
}

export const describeItem = (i: Item) => `${quantity(i.qtyMilli)} ${i.unit} ${i.name}`;

/** Cheap enough to ask every few seconds: has anything changed since the screen last looked? */
export async function peek(workspaceId: string, id: string) {
  const [r] = await sql("select version, status, closes_at from requests where workspace_id = $1 and id = $2", [workspaceId, id]);
  return r ? { version: r.version as number, status: effective(r) } : null;
}
export async function peekAll(workspaceId: string): Promise<string> {
  const [r] = await sql(
    `select count(*)::int as n, coalesce(sum(version),0)::int as v, coalesce(max(ref),0) as top,
       count(*) filter (where status = 'open' and closes_at <= now())::int as lapsed from requests where workspace_id = $1`, [workspaceId]);
  return `${r.n}.${r.v}.${r.top}.${r.lapsed}`;
}
