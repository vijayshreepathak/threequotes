import { expect, test } from "@playwright/test";
import { addVendor, closeAndOpen, draft, newCompany, publish, quote, read } from "./helpers";

test("from a need to a confirmed order", async ({ page, browser }) => {
  await newCompany(page);
  await draft(page);
  const view = await publish(page);
  const vendor = await (await browser.newContext()).newPage();
  await quote(vendor, view.vendors[0].path, view, ["7,000", "21000"], "5", "5000");
  await quote(vendor, view.vendors[1].path, view, ["6500", null]);

  await expect(page.getByRole("heading", { name: "2 sealed quotes on your desk" })).toBeVisible({ timeout: 10_000 });
  expect((await read(page)).quotes).toBeNull();
  expect(await page.content()).not.toContain("6,500");
  await page.getByRole("button", { name: "Sealed quote from Alpha" }).click();
  await expect(page.getByText(/Sealed until bidding ends/)).toBeVisible();

  await closeAndOpen(page);
  // Alpha: (40 x 7000 + 12 x 21000) + 18% + 5000. Beta skipped the desks, so it can't be the cheapest single vendor.
  await expect(page.getByRole("button", { name: /Everything from Alpha/ })).toContainText("₹6,32,760");
  await expect(page.getByText("1 item not priced")).toBeVisible();

  await page.getByRole("button", { name: /Everything from Alpha/ }).click();
  await page.getByRole("button", { name: "Award order" }).first().click();
  const box = page.getByRole("dialog"), confirm = box.getByRole("button", { name: "Award order" });
  await expect(confirm).toBeDisabled();
  await box.getByRole("textbox").fill("One vendor, one installation date");
  await confirm.click();
  await expect(page.getByRole("heading", { name: "Now tell your vendors" })).toBeVisible();

  await vendor.goto(view.vendors[1].path);
  await expect(vendor.getByRole("heading", { name: "This one went to another vendor" })).toBeVisible();
  await expect(vendor.getByRole("button", { name: "Confirm this order" })).toHaveCount(0);
  await vendor.goto(view.vendors[0].path);
  await expect(vendor.getByText(/PO-002-A for ₹6,32,760/)).toBeVisible();
  await vendor.getByRole("button", { name: "Confirm this order" }).click();
  await expect(vendor.getByText("Confirmed", { exact: true })).toBeVisible();

  await expect(page.getByRole("heading", { name: "Alpha has confirmed" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("link", { name: "Purchase order" }).click();
  await page.waitForURL("**/po/**");
  await expect(page.getByText("₹6,32,760")).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "Award note for finance" }).click();
  await expect(page.getByText("One vendor, one installation date")).toBeVisible();
  await page.goto("/app/vendors");
  await expect(page.getByRole("row", { name: /Alpha/ })).toContainText("₹6,32,760");
});

test("a list copied from Excel becomes items, and removing one can be undone", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await newCompany(page);
  await draft(page, { items: [] });
  await page.getByRole("button", { name: "Add item" }).click();
  await page.evaluate(() => navigator.clipboard.writeText("Item\tSpec\tQty\tUnit\nDome camera\t4 MP, PoE\t14\tnos\nCat 6 cable\tIn conduit\t420.5\tmetres"));
  await page.getByLabel("Item 1 name").focus();
  await page.keyboard.press("ControlOrMeta+V");
  await expect(page.getByLabel("Item 2 name")).toHaveValue("Cat 6 cable");
  await expect(page.getByLabel("Item 2 quantity")).toHaveValue("420.5");
  await expect(page.getByLabel("Item 3 name")).toHaveCount(0);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Remove Dome camera" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByLabel("Item 1 name")).toHaveValue("Dome camera");
  await expect.poll(async () => (await read(page)).items.map((i) => i.name)).toEqual(["Dome camera", "Cat 6 cable"]);
});

test("bad input is explained and never saved", async ({ page }) => {
  await newCompany(page);
  await draft(page);
  await page.getByLabel("Item 1 quantity").fill("lots");
  await expect(page.getByText("Fix the red fields to save")).toBeVisible();
  await page.getByRole("button", { name: /^Publish to/ }).click();
  await expect(page.getByText("Fix the fields marked in red first.")).toBeVisible();
  expect((await read(page)).items[0].qtyMilli).toBe(40_000);
  await page.getByLabel("Item 1 quantity").fill("1,250.5");
  await expect.poll(async () => (await read(page)).items[0].qtyMilli).toBe(1_250_500);
  // A closing time in the past, entered in IST while the server runs in UTC.
  await page.getByLabel("Quotes close, IST").fill("2020-01-01T17:00");
  await expect(page.getByText(/has already passed/)).toBeVisible();
  await page.getByLabel("Vendor name").fill("alpha");
  await page.getByRole("button", { name: "Add vendor" }).click();
  await expect(page.getByText("alpha is already on this request.")).toBeVisible();
});

test("dates mean the same thing in the browser and on the server", async ({ page }) => {
  await newCompany(page);
  await draft(page);
  const year = new Date().getFullYear() + 1;
  await page.getByLabel("Quotes close, IST").fill(`${year}-02-10T00:30`);
  await page.getByLabel("Deliver by").fill(`${year}-02-28`);
  await expect.poll(async () => (await read(page)).closesAt).toBe(`${year}-02-09T19:00:00.000Z`);
  await page.reload();
  await expect(page.getByLabel("Quotes close, IST")).toHaveValue(`${year}-02-10T00:30`);
  await expect(page.getByLabel("Deliver by")).toHaveValue(`${year}-02-28`);
});

test("sending a request back, copying it and cancelling it", async ({ page, browser }) => {
  await newCompany(page);
  await draft(page);
  const view = await publish(page);
  const vendor = await (await browser.newContext()).newPage();
  await page.getByRole("button", { name: "Back to draft" }).click();
  await expect(page.getByRole("button", { name: "Add item" })).toBeVisible();
  await vendor.goto(view.vendors[0].path);
  await expect(vendor.getByRole("heading", { name: "Asha Interiors is updating this request" })).toBeVisible();
  await expect(vendor.getByText("Office chair")).toHaveCount(0);

  await publish(page);
  await page.getByRole("button", { name: "Copy as new request" }).click();
  await expect(page.getByLabel("Item 2 name")).toHaveValue("Standing desk");
  await page.goto(`/app/r/${view.id}`);
  await page.getByRole("button", { name: "Cancel request" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel request" }).click();
  await page.waitForURL("**/app");
  await vendor.reload();
  await expect(vendor.getByText("The buyer cancelled this request.")).toBeVisible();
});

test("asking past vendors again, and reminding a slow one", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await newCompany(page);
  await draft(page, { vendors: [] });
  // The sample request in a new account counts as history.
  await page.getByRole("button", { name: "Kaveri Office Interiors", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Kaveri Office Interiors" })).toBeVisible();
  await addVendor(page, "Gamma");
  const view = await publish(page);
  await expect(page.getByRole("link", { name: "WhatsApp Gamma" })).toHaveAttribute("href", /would%20like%20your%20quote/);
  await page.getByRole("button", { name: "Copy link for Gamma" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(view.vendors[1].path);
  await expect(page.getByText("Send a reminder:")).toBeVisible();
  await expect(page.getByRole("link", { name: "WhatsApp Gamma" })).toHaveAttribute("href", /a%20reminder%20about/);
});
