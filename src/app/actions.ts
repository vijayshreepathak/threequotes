"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { actorOf, limit, requireSession, safeNext, signIn, signOut, signUp } from "@/lib/auth";
import type { Picks } from "@/lib/compare";
import type { QuoteInput } from "@/lib/input";
import { disconnect } from "@/lib/oauth";
import * as rq from "@/lib/requests";
import { resetDemo } from "@/lib/seed";
import { UserError, type RequestView } from "@/lib/types";
import type { DraftPatch } from "@/lib/requests";

export type Result<T = null> = { ok: true; data: T } | { ok: false; message: string; code: string };

async function attempt<T>(work: () => Promise<T>): Promise<Result<T>> {
  try { return { ok: true, data: await work() }; } catch (err) {
    if (err instanceof UserError) return { ok: false, message: err.message, code: err.code };
    if (err && typeof err === "object" && "digest" in err) throw err; // Next's own redirects
    console.error(err);
    return { ok: false, message: "That didn't go through. Check your connection and try again.", code: "server" };
  }
}

/** Runs a change, then hands back the fresh request so the screen is never guessing. */
async function change(id: string, work: (actor: ReturnType<typeof actorOf>) => Promise<unknown>): Promise<Result<RequestView>> {
  const s = await requireSession(`/app/r/${id}`);
  return attempt(async () => { await work(actorOf(s)); return rq.getRequest(s.workspaceId, id); });
}

export async function signInAction(_: unknown, form: FormData): Promise<{ message: string; email: string }> {
  const email = String(form.get("email") ?? "");
  const r = await attempt(() => signIn(email, String(form.get("password") ?? "")));
  if (!r.ok) return { message: r.message, email };
  redirect(safeNext(form.get("next")));
}

export async function signUpAction(_: unknown, form: FormData): Promise<{ message: string; values: Record<string, string> }> {
  const get = (k: string) => String(form.get(k) ?? "");
  const values = { name: get("name"), company: get("company"), email: get("email") };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  const r = await attempt(async () => { await limit(`signup:${ip}`, 60, 60); await signUp({ ...values, password: get("password") }); });
  if (!r.ok) return { message: r.message, values };
  redirect(safeNext(form.get("next")));
}

export async function signOutAction() { await signOut(); redirect("/"); }

export async function newRequestAction() {
  const s = await requireSession();
  const { id } = await rq.createRequest(actorOf(s), { title: "Untitled request", items: [] });
  redirect(`/app/r/${id}`);
}
export async function resetDemoAction() { const s = await requireSession(); await resetDemo(s.workspaceId); redirect("/app"); }
export async function disconnectAction(form: FormData) { const s = await requireSession(); await disconnect(s.userId, String(form.get("grant"))); redirect("/connect"); }

export async function saveDraft(id: string, patch: Omit<DraftPatch, "closesAt"> & { closesAt?: string }, version: number) {
  return change(id, (a) => rq.updateDraft(a, id, { ...patch, closesAt: patch.closesAt ? new Date(patch.closesAt) : undefined }, version));
}
export const addVendor = async (id: string, vendor: { name: string; phone: string; email: string }) =>
  change(id, async (a) => { const r = await rq.addVendors(a, id, [vendor]); if (r.skipped.length) throw new UserError(`${vendor.name} is already on this request.`); });
export const dropVendor = async (id: string, vendorId: string) => change(id, (a) => rq.removeVendor(a, id, vendorId));
export const markSent = async (id: string, vendorId: string, what: rq.Sent) => change(id, (a) => rq.markSent(a, id, vendorId, what === "nudge" || what === "result" ? what : "link"));
export const publishRequest = async (id: string) => change(id, (a) => rq.publish(a, id));
export const unpublishRequest = async (id: string) => change(id, (a) => rq.backToDraft(a, id));
export const extendRequest = async (id: string, closesAt: string) => change(id, (a) => rq.extendDeadline(a, id, new Date(closesAt)));
export const closeRequest = async (id: string) => change(id, (a) => rq.closeNow(a, id));
export const openRequest = async (id: string) => change(id, (a) => rq.openQuotes(a, id));
export const enterQuote = async (id: string, vendorId: string, input: QuoteInput) => change(id, (a) => rq.enterQuote(a, id, vendorId, input));
export const discardEntry = async (id: string, vendorId: string) => change(id, (a) => rq.discardEntry(a, id, vendorId));
export const awardRequest = async (id: string, picks: Picks, note: string) => change(id, (a) => rq.award(a, id, picks, note));
export const answerVendor = async (id: string, questionId: string, answer: string) => change(id, (a) => rq.answerQuestion(a, id, questionId, answer));

export async function cancelRequest(id: string): Promise<Result> {
  const s = await requireSession();
  const r = await attempt(() => rq.cancel(actorOf(s), id));
  if (!r.ok) return r;
  redirect("/app");
}
export async function copyRequest(id: string): Promise<Result> {
  const s = await requireSession();
  const r = await attempt(() => rq.duplicateRequest(actorOf(s), id));
  if (!r.ok) return r;
  redirect(`/app/r/${r.data}`);
}
