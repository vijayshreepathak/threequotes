import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { closeAndOpen, draft, newCompany, publish, quote } from "./helpers";

test("one company can't reach another's requests", async ({ page, browser }) => {
  await newCompany(page);
  await draft(page);
  const { id } = await publish(page);
  const other = await (await browser.newContext()).newPage();
  expect((await other.request.get(`/api/requests/${id}`)).status()).toBe(401);
  await other.goto(`/app/r/${id}`);
  await expect(other).toHaveURL(/\/login\?next=/);
  await newCompany(other, "Someone Else");
  expect((await other.request.get(`/api/requests/${id}`)).status()).toBe(404);
  await other.goto(`/app/r/${id}`);
  await expect(other.getByRole("heading", { name: "Nothing here" })).toBeVisible();
});

test("sign-in never forwards to another site", async ({ page }) => {
  for (const next of ["https://evil.example", "//evil.example", "/\\evil.example"]) {
    await page.context().clearCookies();
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await page.getByRole("button", { name: "Open the demo account" }).click();
    await page.waitForURL("**/app");
    expect(new URL(page.url()).hostname).toBe("localhost");
  }
});

test("the Claude sign-in refuses unknown clients, odd addresses and foreign forms", async ({ page, baseURL }) => {
  const register = (uri: string) => page.request.post("/oauth/register", { data: { client_name: "x", redirect_uris: [uri] } });
  expect((await register("http://evil.example/cb")).status()).toBe(400);
  expect((await register("javascript:alert(1)")).status()).toBe(400);
  const { client_id } = await (await register("https://good.example/cb")).json();
  await page.goto(`/oauth/authorize?response_type=code&client_id=${client_id}&redirect_uri=${encodeURIComponent("https://evil.example/cb")}&code_challenge=x&code_challenge_method=S256`);
  await expect(page.getByRole("heading", { name: "This connection isn't recognised" })).toBeVisible();
  const foreign = await page.request.post("/oauth/decision", { headers: { Origin: "https://evil.example" }, form: { allow: "yes" }, maxRedirects: 0 });
  expect(foreign.status()).toBe(403);
  const naked = await page.request.post("/mcp", { data: {} });
  expect(naked.status()).toBe(401);
  expect(naked.headers()["www-authenticate"]).toContain(`${baseURL}/.well-known/oauth-protected-resource/mcp`);
});

test("vendor text can't run as code or as a spreadsheet formula", async ({ page, browser }) => {
  await newCompany(page);
  await draft(page);
  const view = await publish(page), v = await (await browser.newContext()).newPage();
  await v.goto(view.vendors[0].path);
  await v.getByLabel("Remark about Office chair").fill('=HYPERLINK("http://evil.example")');
  await v.getByLabel("Note to the buyer (optional)").fill("<img src=x onerror=\"window.hacked=1\">");
  await quote(v, view.vendors[0].path, view, ["7000", "21000"]);
  await expect(page.getByRole("button", { name: "Close bidding now" })).toBeVisible({ timeout: 10_000 });
  await closeAndOpen(page);
  await expect(page.getByText("<img src=x")).toBeVisible();
  expect(await page.evaluate(() => (window as never as { hacked?: number }).hacked)).toBeUndefined();
  const csv = await (await page.request.get(`/api/requests/${view.id}/csv`)).text();
  expect(csv).toContain("'=HYPERLINK");
});

test("wrong passwords and taken emails get the same careful answers", async ({ page }) => {
  const who = await newCompany(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/$/);
  await page.goto("/login");
  for (const [email, password] of [[who.email, "wrong-password"], ["nobody@example.com", "wrong-password"]]) {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "That email and password don't match." })).toBeVisible();
  }
});

test("pages fit a small phone and pass the accessibility checks", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await newCompany(page);
  await draft(page);
  const view = await publish(page), v = await (await browser.newContext()).newPage();
  const drafts = `/app/r/${view.id}`;
  await quote(v, view.vendors[0].path, view, ["7000", "21000"]);
  await quote(v, view.vendors[1].path, view, ["7100", null]);
  await page.goto("/app");
  const sample = await page.getByRole("link", { name: /Sample: furniture/ }).getAttribute("href");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const problems: string[] = [];
  for (const path of ["/", "/login", "/connect", "/app", "/app/vendors", drafts, sample!, view.vendors[0].path]) {
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await page.waitForTimeout(1800);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      if (wide > width) problems.push(`${path} at ${width}: ${wide - width}px too wide`);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      problems.push(...violations.map((x) => `${path} at ${width}: ${x.id} ${x.nodes.slice(0, 4).map((n) => n.target).join(" | ")}`));
    }
  }
  expect(problems).toEqual([]);
});
