import { moment } from "./format";

/** What a buyer sends from their own WhatsApp or email. Short, and written the way people write to a vendor they know. */
interface Common { vendor: string; buyer: string; title: string; link: string }

export const inviteText = (m: Common & { closesAt: string }) =>
  `Hello ${m.vendor}, ${m.buyer} would like your quote for "${m.title}". Please fill in your prices here before ${moment(m.closesAt)}. No login needed: ${m.link}`;
export const nudgeText = (m: Common & { closesAt: string }) =>
  `Hello ${m.vendor}, a reminder about our request for "${m.title}". Quotes close on ${moment(m.closesAt)}. If you can't quote this time, you can tell us on the same page: ${m.link}`;
export const wonText = (m: Common & { order: string }) =>
  `Hello ${m.vendor}, we'd like to go ahead with your quote for "${m.title}". The order (${m.order}) is here. Please open it and press Confirm: ${m.link}`;
export const lostText = (m: Common) =>
  `Hello ${m.vendor}, thank you for quoting on "${m.title}". We've gone with another vendor this time. We'll ask you again on the next one.`;
