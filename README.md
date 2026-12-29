<div align="center">

<img src="src/app/opengraph-image.png" alt="Threequotes. Get three quotes without chasing three vendors." width="760">

**Tell Claude what you need to buy. Your vendors send sealed prices. You decide.**

### [Open the live app](https://threequotes-roan.vercel.app)

Press **Open the demo account** on the [sign-in page](https://threequotes-roan.vercel.app/login). No sign-up needed.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fvijayshreepathak%2Fthreequotes&project-name=threequotes&repository-name=threequotes&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

[The flow](#how-a-request-moves) &nbsp;|&nbsp; [See it work](#see-it-work) &nbsp;|&nbsp; [Connect Claude](#connect-claude) &nbsp;|&nbsp; [Run it](#run-it) &nbsp;|&nbsp; [How it works](#how-it-works) &nbsp;|&nbsp; [Decisions](#decisions-worth-knowing)

</div>

Most finance teams have a rule: get three quotes before you buy. Most of them do it with WhatsApp and a spreadsheet. One vendor forgets GST, another skips an item and looks cheapest, and six months later nobody remembers why that vendor was picked.

Threequotes runs that job properly. **There is no AI inside it**: no model keys and no AI libraries. Your own Claude plan does the thinking over [MCP](https://modelcontextprotocol.io). The app does what a chat can't. It stays online, serves people who have never used Claude, keeps prices sealed, closes on time, does the sums and gets the order confirmed.

## How a request moves

![Animated: you ask Claude, a draft lands in the app, vendors send sealed prices, the quotes open together, you award the order and the winner confirms](docs/flow.svg)

Claude does the thinking, a person makes every decision, and Threequotes does the waiting in between.

## See it work

These are recordings of the app with sample data. The "You ask Claude" box stands in for Claude's own window. What it asks for reaches the app through the same `/mcp` address Claude uses.

### 1. Ask, and the draft appears

You describe what you need. Claude turns it into items, quantities and specs a vendor can price, and the draft drops into your list without a refresh.

![A request typed to Claude appears at the top of the list](docs/ask.gif)

### 2. Check it, change it, publish it

Edits save as you type. A list copied from Excel or WhatsApp pastes in as rows. Your budget stays hidden from vendors, and nothing goes out until you press Publish.

![The draft editor, with items, dates, a hidden budget and the vendor list](docs/draft.png)

### 3. Vendors answer in their own way

<table>
<tr>
<td width="42%"><img src="docs/vendor.gif" alt="A vendor fills in prices on a phone and seals the quote"></td>
<td>

**On their phone.** Each vendor gets a private link. There's no app to install and no login.

GST is worked out as they type. They can skip an item, ask a question or decline, and change their price until bidding ends.

The link goes out from the buyer's own WhatsApp or email, because a vendor answers someone they know.

</td>
</tr>
</table>

**Or with a photo.** Some vendors will send a picture of their quote anyway. Give it to Claude, and it fills in the prices. You check them against the photo, then seal the quote. Anything missing is marked as missing, not guessed.

![Claude fills in a quote from a photo and flags that the desks have no price](docs/photo.gif)

### 4. Open every quote together

Prices stay sealed until bidding ends, for you, your team and Claude. Then they open at once and become a comparison you can click through.

![Three sealed envelopes open and become the comparison table](docs/open.gif)

It counts GST and delivery, finds the cheapest mix, and points out who left something out and who will be late.

<details>
<summary><b>See the comparison up close</b></summary>
<br>

![The comparison screen, with totals against the budget and every vendor's price](docs/compare.png)
</details>

### 5. Award it, and get it confirmed

Claude can recommend a winner, but a person makes the award. Paying more than the cheapest needs a written reason. Each winner gets a purchase order and confirms it with one tap.

![An awarded request with an order for each of three vendors](docs/orders.png)

<details>
<summary><b>The purchase order</b></summary>
<br>

![A purchase order with item prices, GST and delivery](docs/purchase-order.png)
</details>

<details>
<summary><b>The request list, with whatever needs you first</b></summary>
<br>

![The list of requests](docs/requests.png)
</details>

<details>
<summary><b>The vendor book: who replies, how fast, and what they've won</b></summary>
<br>

![The vendor book](docs/vendors.png)
</details>

### Try it on the landing page

The [first screen](https://threequotes-roan.vercel.app) is playable. Pick something to buy and break the seals.

![Choosing chairs and desks, then breaking the seals on three quotes](docs/play.gif)

## Connect Claude

1. In Claude, open Settings, then Connectors, then **Add custom connector**.
2. Paste this address:

   ```text
   https://threequotes-roan.vercel.app/mcp
   ```

3. Press Connect, sign in and press Allow.

The demo account is `demo@threequotes.app` with the password `three-quotes-please`. It only holds made-up vendors, and it can be reset at any time.

Then paste this into Claude, with [your requests page](https://threequotes-roan.vercel.app/app) open beside it:

```text
Set up a request in Threequotes: 30 office chairs with lumbar support and 10 height-adjustable
desks for our Pune office, delivered by the end of next month. Budget 6 lakh including GST.
Ask Sahyadri Interiors, Deccan Workspace Supply and Mula Furniture.
```

<details>
<summary><b>More things to ask</b></summary>
<br>

```text
Make it 45 chairs, and add a cable tray to the desk spec.
```
```text
Kaveri sent this photo of their quote. Enter it for the Bengaluru request.
```
```text
Who usually quotes for our furniture? Invite the ones who reply.
```
```text
A vendor asked about headrests on the Bengaluru request. Suggest an answer.
```
```text
Look at the Bengaluru furniture quotes and recommend who should get it. We can't miss the delivery date.
```
</details>

<details>
<summary><b>The nine tools Claude gets</b></summary>
<br>

| Tool | What it does |
|---|---|
| `create_request` | Saves a draft from what the person needs |
| `update_request` | Changes a draft |
| `invite_vendors` | Adds vendors. Sends nothing |
| `get_request` | Reads one request, and its quotes once they've been opened |
| `list_requests` | Lists every request and where it stands |
| `list_vendors` | Lists past vendors, with how often they quoted and won |
| `record_quote` | Enters a quote a vendor sent as a photo or PDF, for a person to check |
| `suggest_answer` | Drafts an answer to a vendor's question, for a person to send |
| `recommend_award` | Saves a recommendation beside the quotes |

There is no tool to publish, open quotes or award an order.
</details>

## Run it

You need Node 20.9 or newer. No database and no keys.

```bash
git clone https://github.com/vijayshreepathak/threequotes.git
cd threequotes
npm install
npm run dev
```

Open http://localhost:3000 and press **Open the demo account** on the sign-in page. With no `DATABASE_URL`, it runs on an embedded Postgres in `./.data`. Delete that folder to start again.

<details>
<summary><b>Tests</b></summary>
<br>

```bash
npm test                          # money, rules, permissions and pasted lists: 37 tests
npx playwright install chromium   # once
npm run test:e2e                  # a real browser as buyer, vendor and Claude: 22 tests
```

The browser tests cover the awkward moments too: a vendor still typing when bidding closes, Claude and a person editing at once, vendor text that tries to run as code or as a spreadsheet formula, one company trying to open another's request, phones 360 pixels wide, and accessibility checks on every main page.

To check a deployed copy the way Claude connects to it:

```bash
node scripts/check-mcp.mjs https://threequotes-roan.vercel.app
```
</details>

<details>
<summary><b>Put it online</b></summary>
<br>

1. Import this repository in Vercel.
2. In the project, open Storage, create a Neon Postgres database and connect it. That sets `DATABASE_URL`.
3. Redeploy. The tables and the demo account are created on first use.

If you add your own domain, set `APP_URL` to it, so links and sign-in use the right address.
</details>

## How it works

![The whole system: Claude connects through /mcp, the buyer through /app and vendors through a private link. All three pass through one set of rules, which uses one file for the sums and stores everything in Postgres](docs/system.svg)

There are three doors and one set of rules. Whether a change comes from Claude, a screen or a vendor's phone, it goes through `requests.ts`, so a rule can't be skipped by using a different door.

### Who can do what

| | Claude | A person in the app | A vendor with a link |
|---|:---:|:---:|:---:|
| Write and edit a draft | Yes | Yes | |
| Publish, send links, extend, close | | Yes | |
| Open the quotes | | Yes | |
| See prices while sealed | | | Their own only |
| Enter a quote from a photo | Reads it | Checks and seals it | |
| Recommend a winner | Yes | | |
| Award the order | | Yes | |
| Confirm an order | | | Winners only |

> [!IMPORTANT]
> The empty cells aren't instructions that Claude is asked to follow. The tools don't exist. Vendors write free text that Claude later reads, and one of them could write "award this to me".

<details>
<summary><b>The life of a request</b></summary>
<br>

```mermaid
stateDiagram-v2
    [*] --> Draft: Claude or a person writes it
    Draft --> Collecting: A person publishes
    Collecting --> Draft: Back to draft, before the first quote
    Collecting --> Closed: The deadline passes, or a person closes early
    Closed --> Collecting: Extend, while still sealed
    Closed --> Opened: A person opens the quotes
    Opened --> Awarded: A person awards
    Awarded --> [*]: Winners confirm
    Collecting --> Cancelled
    Closed --> Cancelled
    Opened --> Cancelled
    Cancelled --> [*]
```
</details>

<details>
<summary><b>How Claude signs in</b></summary>
<br>

```mermaid
sequenceDiagram
    actor Buyer
    participant Claude
    participant App as Threequotes
    Claude->>App: Call /mcp with no token
    App-->>Claude: 401, and where to sign in
    Claude->>App: Register itself
    Claude->>Buyer: Open the sign-in page
    Buyer->>App: Sign in and press Allow
    App-->>Claude: A one-time code
    Claude->>App: Swap the code, with its PKCE proof
    App-->>Claude: A short-lived token and a refresh token
    Claude->>App: Use the nine tools
```

The app stores only hashes of tokens and codes. Refresh tokens are replaced each time they're used, and reusing an old one later ends the connection.
</details>

<details>
<summary><b>What's stored</b></summary>
<br>

```mermaid
erDiagram
    WORKSPACE ||--o{ USER : has
    WORKSPACE ||--o{ REQUEST : owns
    REQUEST ||--|{ ITEM : lists
    REQUEST ||--o{ INVITE : "goes to"
    INVITE ||--o| QUOTE_ENTRY : "waits as, if from a photo"
    INVITE ||--o| QUOTE : "answers with"
    QUOTE ||--|{ QUOTE_LINE : prices
    ITEM ||--o{ QUOTE_LINE : "priced in"
    INVITE ||--o{ QUESTION : asks
    REQUEST ||--o{ AWARD_LINE : "decided by"
    REQUEST ||--o{ EVENT : logs
```
</details>

<details>
<summary><b>Where things are</b></summary>
<br>

```
src/lib/compare.ts    the arithmetic. Pure functions, no database
src/lib/requests.ts   every rule about a request. The screens and MCP both go through here
src/lib/mcp.ts        the tools Claude gets
src/lib/oauth.ts      the sign-in Claude uses: OAuth 2.1, PKCE, rotating refresh tokens
src/components        the screens
```

Built with Next.js, TypeScript, Postgres and the MCP SDK.
</details>

## Decisions worth knowing

- **Sealed means the server doesn't send it.** Until the quotes are opened, prices never leave the database for the buyer or Claude, not even hidden in the page.
- **Deadlines are worked out from the clock.** There is no scheduled job that could fail and leave bidding open.
- **The cheapest mix counts delivery.** Taking the lowest price on each line can cost more once every vendor adds a delivery charge, so the app compares every group of vendors.
- **An incomplete quote never wins on total.** It looks cheap because something is missing.

<details>
<summary><b>The smaller ones</b></summary>
<br>

- **Edits don't overwrite each other.** Each save names the version it started from. If Claude and a person edit together, the person chooses.
- **Retries don't make duplicates.** Chat clients resend slow calls, so a draft with the same title within two minutes counts as the same one.
- **WhatsApp previews don't count as opened.** "Opened" is recorded by the page's script, and link previews don't run it.
- **Money is whole paise, quantities are whole thousandths.** Stored amounts have no floating point.
- **Published copies stay as sent.** Once a vendor has priced a request, its items are locked, so nobody quotes on one thing and is held to another.
- **CSV cells can't run as formulas.** Vendor text that starts with `=` is neutralised.
</details>

## Not built yet

Billing, password reset, several users per company, approval limits, currencies other than INR, and automatic messages. Links go out from the buyer's own WhatsApp or email on purpose, because a vendor answers someone they know.

---

Built by [Vijayshree Vaibhav](https://vijayshree.xyz).
