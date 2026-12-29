import { expect, test } from "@playwright/test";
import { closeAndOpen, draft, newCompany, publish, quote, read } from "./helpers";

test.beforeEach(async ({ page }) => { await newCompany(page); await draft(page); });

test("a quote can't go out half filled, and survives a closed tab", async ({ page, browser }) => {
  const view = await publish(page), phone = await browser.newContext({ viewport: { width: 390, height: 800 } });
  let v = await phone.newPage();
  await v.goto(view.vendors[0].path);
  await v.getByRole("button", { name: "Seal and send" }).click();
  await expect(v.getByRole("alert").filter({ hasText: "Add a price, or tick that you can't supply it." })).toBeVisible();
  await v.locator(`#f-${view.items[0].id}`).fill("-5");
  await expect(v.getByText("Enter a price above zero.").first()).toBeVisible();
  await v.locator(`#f-${view.items[0].id}`).fill("7,250.50");
  await v.close();
  v = await phone.newPage();
  await v.goto(view.vendors[0].path);
  await expect(v.locator(`#f-${view.items[0].id}`)).toHaveValue("7,250.50");
  for (const box of await v.getByLabel("I can't supply this").all()) await box.check();
  await v.locator("#f-days").fill("5");
  await v.getByRole("button", { name: "Seal and send" }).click();
  await expect(v.getByRole("alert").filter({ hasText: "Price at least one item, or decline the request." })).toBeVisible();
});

test("revising a quote replaces it, and the final version is the one that counts", async ({ page, browser }) => {
  const view = await publish(page), v = await (await browser.newContext()).newPage();
  await quote(v, view.vendors[0].path, view, ["7000", "21000"]);
  await v.getByRole("button", { name: "Change my prices" }).click();
  await v.locator(`#f-${view.items[0].id}`).fill("6000");
  await v.getByRole("button", { name: "Seal new prices" }).click();
  await expect(v.getByText(/version 2/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "1 sealed quote on your desk" })).toBeVisible({ timeout: 10_000 });
  await closeAndOpen(page);
  expect((await read(page)).quotes![0].lines.find((l) => l.itemId === view.items[0].id)!.unitPaise).toBe(600_000);
});

test("a vendor who is still typing when bidding closes is told, and nothing is saved", async ({ page, browser }) => {
  const view = await publish(page), context = await browser.newContext(), a = await context.newPage(), b = await context.newPage();
  await b.goto(view.vendors[1].path);
  for (const i of view.items) await b.locator(`#f-${i.id}`).fill("100");
  await b.locator("#f-days").fill("3");
  await quote(a, view.vendors[0].path, view, ["7000", "21000"]);
  await expect(page.getByRole("button", { name: "Close bidding now" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Close bidding now" }).click();
  await page.getByRole("button", { name: "Close bidding", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open quotes" })).toBeVisible();
  await b.getByRole("button", { name: "Seal and send" }).click();
  await expect(b.getByRole("alert").filter({ hasText: "Bidding has closed, so this quote wasn't saved." })).toBeVisible();
  expect((await read(page)).vendors[1].quotedAt).toBeNull();
});

test("a question is answered for everyone without naming who asked", async ({ page, browser }) => {
  const view = await publish(page), context = await browser.newContext(), a = await context.newPage(), b = await context.newPage();
  await a.goto(view.vendors[0].path);
  await a.getByLabel("Your question").fill("Is a headrest needed?");
  await a.getByRole("button", { name: "Ask the buyer" }).click();
  await expect(a.getByText("Waiting for the buyer.")).toBeVisible();
  await b.goto(view.vendors[1].path);
  await expect(b.getByText("Is a headrest needed?")).toHaveCount(0);
  await page.getByLabel("Your answer").fill("No headrest.");
  await page.getByRole("button", { name: "Send to all vendors" }).click();
  await expect(page.getByText("Answer sent to all vendors")).toBeVisible();
  await b.reload();
  await expect(b.getByText("No headrest.")).toBeVisible();
  expect(await b.content()).not.toContain("Alpha");
});

test("declining, then changing their mind", async ({ page, browser }) => {
  const view = await publish(page), v = await (await browser.newContext()).newPage();
  await v.goto(view.vendors[0].path);
  await v.getByRole("button", { name: "I can't quote on this" }).click();
  await v.getByLabel(/Reason/).fill("Out of stock");
  await v.getByRole("button", { name: "Tell the buyer" }).click();
  await expect(v.getByText(/won't be quoting/)).toBeVisible();
  await expect(page.getByText("Out of stock")).toBeVisible({ timeout: 10_000 });
  await quote(v, view.vendors[0].path, view, ["7000", "21000"]);
  await expect(page.getByRole("heading", { name: "1 sealed quote on your desk" })).toBeVisible({ timeout: 10_000 });
});

test("a broken link says so", async ({ page }) => {
  await page.goto("/q/not-a-real-link");
  await expect(page.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
});
