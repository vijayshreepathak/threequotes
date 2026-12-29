"use server";

import { limit } from "@/lib/auth";
import type { QuoteInput } from "@/lib/input";
import * as rq from "@/lib/requests";
import { UserError, type VendorView } from "@/lib/types";
import type { Result } from "./actions";

/** No session here: holding the link is what lets a vendor act, and only on their own quote. */
async function change(token: string, work: () => Promise<unknown>): Promise<Result<VendorView>> {
  try {
    await limit(`vendor:${token}`, 60, 10);
    await work();
    const view = await rq.vendorView(token);
    if (!view) throw new UserError("This link is no longer valid.", "not_found");
    return { ok: true, data: view };
  } catch (err) {
    if (err instanceof UserError) return { ok: false, message: err.message, code: err.code };
    console.error(err);
    return { ok: false, message: "That didn't go through. Your prices are still here, so try again.", code: "server" };
  }
}

export async function noteView(token: string) { await rq.recordView(token).catch(() => {}); }
export const sendQuote = async (token: string, input: QuoteInput) => change(token, () => rq.submitQuote(token, input));
export const declineQuote = async (token: string, reason: string) => change(token, () => rq.declineRequest(token, reason));
export const askBuyer = async (token: string, body: string) => change(token, () => rq.askQuestion(token, body));
export const confirmOrder = async (token: string) => change(token, () => rq.confirmOrder(token));
