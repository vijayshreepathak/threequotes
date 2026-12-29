import { createHash, randomBytes } from "node:crypto";
import { expect, type Browser, type Page } from "@playwright/test";
import type { RequestView } from "../../src/lib/types";

let n = 0;
const unique = () => `${Date.now().toString(36)}${n++}`;

/** Every test gets its own company, so they can't affect each other. */
export async function newCompany(page: Page, company = "Asha Interiors") {
  const email = `buyer-${unique()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Asha Rao");
  await page.getByLabel("Company, as vendors should see it").fill(company);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel(/Password/).fill("correct-horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/app");
  return { email, password: "correct-horse" };
}

export const read = (page: Page, id = page.url().split("/r/")[1].split("/")[0]): Promise<RequestView> =>
  page.evaluate(async (x) => (await (await fetch(`/api/requests/${x}?seen=`)).json()).view, id);

export interface Draft { title?: string; items?: [string, string][]; vendors?: string[] }

/** Writes a request by hand, the way a person without Claude would. */
export async function draft(page: Page, { title = "Chairs for the new office", items = [["Office chair", "40"], ["Standing desk", "12"]], vendors = ["Alpha", "Beta"] }: Draft = {}) {
  await page.goto("/app");
  await page.getByRole("button", { name: "New request" }).first().click();
  await page.waitForURL("**/app/r/**");
  await page.getByRole("textbox", { name: "Title" }).fill(title);
  for (const [i, [name, qty]] of items.entries()) {
    await page.getByRole("button", { name: "Add item" }).click();
    await page.getByLabel(`Item ${i + 1} name`).fill(name);
    await page.getByLabel(`Item ${i + 1} quantity`).fill(qty);
  }
  for (const v of vendors) await addVendor(page, v);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
}

export async function addVendor(page: Page, name: string) {
  await page.getByLabel("Vendor name").fill(name);
  await page.getByRole("button", { name: "Add vendor" }).click();
  await expect(page.getByRole("button", { name: `Remove ${name}` })).toBeVisible();
}

export async function publish(page: Page) {
  await page.getByRole("button", { name: /^Publish to/ }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the first quote" })).toBeVisible();
  return read(page);
}

/** A price per item, or null for "I can't supply this". */
export async function quote(page: Page, path: string, view: RequestView, prices: (string | null)[], days = "5", delivery = "") {
  await page.goto(path);
  for (const [i, price] of prices.entries()) {
    if (price === null) await page.getByLabel("I can't supply this").nth(i).check();
    else await page.locator(`#f-${view.items[i].id}`).fill(price);
  }
  await page.locator("#f-days").fill(days);
  if (delivery) await page.locator("#f-delivery").fill(delivery);
  await page.getByRole("button", { name: /^Seal/ }).click();
  await expect(page.getByRole("heading", { name: "Your quote is sealed" })).toBeVisible();
}

export async function closeAndOpen(page: Page) {
  await page.getByRole("button", { name: "Close bidding now" }).click();
  await page.getByRole("button", { name: "Close bidding", exact: true }).click();
  await page.getByRole("button", { name: "Open quotes" }).click();
  await expect(page.getByRole("button", { name: "Award order" }).first()).toBeVisible({ timeout: 10_000 });
}

const CALLBACK = "https://claude.ai/api/mcp/auth_callback";

/** Signs in over OAuth exactly as Claude does and returns a way to call the tools. */
export async function connectClaude(browser: Browser, base: string, who: { email: string; password: string }) {
  const json = { "Content-Type": "application/json" };
  const client = await (await fetch(`${base}/oauth/register`, { method: "POST", headers: json, body: JSON.stringify({ client_name: "Claude", redirect_uris: [CALLBACK] }) })).json();
  const verifier = randomBytes(32).toString("base64url"), challenge = createHash("sha256").update(verifier).digest("base64url");
  const context = await browser.newContext(), page = await context.newPage();
  await page.route("https://claude.ai/**", (r) => r.fulfill({ body: "back" }));
  await page.goto(`${base}/oauth/authorize?${new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: CALLBACK, state: "s1", code_challenge: challenge, code_challenge_method: "S256" })}`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Allow", exact: true }).click();
  await page.waitForURL("https://claude.ai/**");
  const code = new URL(page.url()).searchParams.get("code")!;
  await context.close();
  const tokens = await (await fetch(`${base}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: client.client_id, redirect_uri: CALLBACK, code_verifier: verifier }) })).json();
  return async (name: string, args: object = {}) => {
    const res = await fetch(`${base}/mcp`, { method: "POST", headers: { ...json, Accept: "application/json, text/event-stream", Authorization: `Bearer ${tokens.access_token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
    const { result } = await res.json(), text = result.content[0].text as string;
    return { failed: !!result.isError, text, data: result.isError ? null : JSON.parse(text) };
  };
}
