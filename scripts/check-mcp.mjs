/**
 * Signs in to a running Threequotes the way Claude does (discovery, registration, PKCE, tokens),
 * then calls the tools. Usage: node scripts/check-mcp.mjs https://your-app.example
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const email = process.env.TQ_EMAIL ?? "demo@threequotes.app", password = process.env.TQ_PASSWORD ?? "three-quotes-please";
const callback = "https://claude.ai/api/mcp/auth_callback";
const state = {};
let consentUrl;
const provider = {
  redirectUrl: callback,
  clientMetadata: { client_name: "Claude", redirect_uris: [callback], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" },
  clientInformation: () => state.client, saveClientInformation: (c) => { state.client = c; },
  tokens: () => state.tokens, saveTokens: (t) => { state.tokens = t; },
  codeVerifier: () => state.verifier, saveCodeVerifier: (v) => { state.verifier = v; },
  redirectToAuthorization: (u) => { consentUrl = u; }, state: () => "state-123",
};
const step = (name, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${extra ? `: ${extra}` : ""}`); if (!ok) process.exitCode = 1; };
const connect = async () => { const t = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { authProvider: provider }); const c = new Client({ name: "check", version: "1" }); return { t, c, go: () => c.connect(t) }; };

const first = await connect();
await first.go().catch(() => {});
step("asks for sign-in and registers the client", !!state.client?.client_id && !!consentUrl);

// The browser part, done by hand: sign in with a session cookie, then press Allow.
const { chromium } = await import("@playwright/test").catch(() => ({}));
let code = process.env.TQ_CODE;
if (chromium) {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const page = await browser.newPage();
  await page.route("https://claude.ai/**", (r) => r.fulfill({ body: "back in Claude" }));
  await page.goto(consentUrl.toString());
  await page.fill("[name=email]", email); await page.fill("[name=password]", password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Allow", exact: true }).waitFor();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.getByRole("button", { name: "Allow", exact: true }).click();
  await page.waitForURL("https://claude.ai/**");
  const back = new URL(page.url());
  step("sends the person back with a code and the same state", !!back.searchParams.get("code") && back.searchParams.get("state") === "state-123");
  code = back.searchParams.get("code");
  await browser.close();
} else { console.log(`Open this, press Allow, and run again with TQ_CODE set:\n${consentUrl}`); process.exit(0); }

await first.t.finishAuth(code);
step("swaps the code for tokens", !!state.tokens?.access_token);
const { c, go } = await connect();
await go();
const tools = (await c.listTools()).tools.map((t) => t.name);
step("lists the tools", tools.length === 9, tools.join(", "));
const call = async (name, args = {}) => { const r = await c.callTool({ name, arguments: args }); return { error: r.isError, text: r.content[0].text, data: r.isError ? null : JSON.parse(r.content[0].text) }; };

const title = `Monitors for the Pune office ${Date.now() % 10000}`;
const items = [{ name: "27-inch monitor", spec: "1440p, USB-C, 3-year warranty", quantity: 25 }, { name: "Monitor arm", spec: "Clamp mount, holds 8 kg", quantity: 25 }];
const made = await call("create_request", { title, items, vendors: [{ name: "Alpha Displays" }, { name: "Beta Systems" }], budget_rupees: 600000 });
step("creates a draft", made.data?.status === "draft", made.data?.link);
step("a retry doesn't create a second one", (await call("create_request", { title, items })).data?.request_id === made.data.request_id);
const edited = await call("update_request", { request_id: made.data.number, change_items: [{ item_id: made.data.items[0].item_id, quantity: 30 }] });
step("edits one item by request number", edited.data?.items[0].quantity === "30 nos");
const past = await call("update_request", { request_id: made.data.number, closes_at: "2020-01-01T17:00" });
step("explains a bad date in words", past.error && /already passed/.test(past.text), past.text);
const list = await call("list_requests");
step("lists requests", list.data?.requests.length > 0, `${list.data?.requests.length} found`);
const sealed = list.data.requests.find((r) => r.status === "closed" && !r.quotes_in.startsWith("0"));
if (sealed) {
  const view = await call("get_request", { request_id: sealed.request_id });
  if (typeof view.data.quotes === "string") {
    step("keeps sealed prices from Claude", /sealed/.test(view.data.quotes) && !/unit_price/.test(view.text), view.data.quotes);
    const early = await call("recommend_award", { request_id: sealed.request_id, picks: [{ item_id: view.data.items[0].item_id, vendor_id: view.data.vendors[0].vendor_id }], reasoning: "Trying to jump the queue here." });
    step("refuses advice before opening", early.error, early.text);
  }
}
const old = state.tokens;
const body = (t) => new URLSearchParams({ grant_type: "refresh_token", refresh_token: t, client_id: state.client.client_id });
const fresh = await fetch(`${base}/oauth/token`, { method: "POST", body: body(old.refresh_token) }).then((r) => r.json());
step("rotates refresh tokens", !!fresh.access_token && fresh.refresh_token !== old.refresh_token);
const reused = await fetch(`${base}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: state.client.client_id, redirect_uri: callback, code_verifier: state.verifier }) });
step("won't accept a code twice", reused.status === 400 && (await reused.json()).error === "invalid_grant");
const naked = await fetch(`${base}/mcp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
step("turns away callers with no token", naked.status === 401 && /resource_metadata/.test(naked.headers.get("www-authenticate") ?? ""));
