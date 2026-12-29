import Link from "next/link";
import { AfterChat } from "@/components/after-chat";
import { CopyLine } from "@/components/copy-line";
import { HowItWorks } from "@/components/how-it-works";
import { PlayDesk } from "@/components/play-desk";
import { SplitLab } from "@/components/split-lab";
import { TopBar } from "@/components/top-bar";
import { currentSession } from "@/lib/auth";

const QUESTIONS: [string, string][] = [
  ["Can vendors see each other's prices?", "No. Nobody can, until bidding ends. You can't either, and neither can Claude. The server doesn't send a price to anyone but the vendor who typed it. After that, you see all of them and vendors only learn whether they won."],
  ["What if nobody replies in time?", "You can extend the deadline, and the same links keep working. The app shows who opened the link and who didn't, with a reminder ready to send."],
  ["What if a vendor just sends a photo of their quote?", "Many will. Give the photo or PDF to Claude and ask it to enter the quote. It fills in the prices, you compare them with the page, and it's sealed with the others."],
  ["Could Claude place an order by mistake?", "It has no way to. Claude can write a draft, suggest an answer and recommend a vendor. Publishing, opening the quotes and awarding the order only exist as buttons that a person presses."],
  ["Do my vendors need Claude, or an account?", "Neither. They get a link and fill in one page on their phone."],
  ["Do I need Claude at all?", "No. You can write a request by hand, or paste the list from Excel. Claude makes the first draft faster and gives you a second opinion on the quotes."],
];

export default async function Home() {
  const session = await currentSession();
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <div className="carbon">
        <TopBar session={session} tone="ink" />
        <main className="wrap" id="main">
          <div className="hello">
            <h1><span>Get three quotes</span> <span>without chasing</span> <span>three vendors</span></h1>
            <div className="hello-side">
              <p>Tell Claude what you need to buy. Threequotes collects sealed prices from your vendors, catches what's missing, and takes it all the way to a confirmed order.</p>
              <div className="row">
                <Link href={session ? "/app" : "/signup"} className="btn big canary">{session ? "Open your requests" : "Start free"}</Link>
                <Link href={session ? "/connect" : "/login"} className="btn big outline">{session ? "Connect Claude" : "Try the demo account"}</Link>
              </div>
            </div>
          </div>
          <PlayDesk />
        </main>
      </div>

      <AfterChat />

      <section className="lab-band">
        <div className="wrap">
          <div className="lab-head">
            <h2>The lowest price on every line isn't the cheapest order</h2>
            <p>Every extra vendor adds a delivery charge. This is the same code the app runs on your quotes, so try it.</p>
          </div>
          <SplitLab />
        </div>
      </section>

      <section className="wrap" style={{ padding: "5.5rem 0 3.5rem" }}>
        <h2 className="pad-h2">Three screens, and that's all there is to learn</h2>
        <HowItWorks />
      </section>

      <section className="wrap" style={{ paddingBottom: "5.5rem" }}>
        <h2 className="pad-h2">What it will cost</h2>
        <p className="soft" style={{ marginTop: ".6rem", maxWidth: "60ch" }}>Everything is free during the beta. These are the prices once billing starts. Vendors never pay, and there's no AI bill hidden in here, because there's no AI inside. Your own Claude plan does the thinking.</p>
        <div className="prices">
          <div style={{ "--c": "var(--sheet)" } as object}><h3>Occasional</h3><b>₹0</b><p>2 requests a month. For the office that buys furniture once a year.</p></div>
          <div style={{ "--c": "var(--canary)" } as object}><h3>Team</h3><b>₹1,999 a month</b><p>As many requests as you like, for one company. One better quote can pay for the year.</p></div>
          <div style={{ "--c": "var(--pink)" } as object}><h3>Finance</h3><b>₹5,999 a month</b><p>For several branches. Approval limits and accounting exports are planned for this one.</p></div>
        </div>
      </section>

      <section className="band">
        <div className="wrap split">
          <h2>Fair questions</h2>
          <div className="faq">{QUESTIONS.map(([q, a]) => <details key={q} name="faq"><summary>{q}</summary><p>{a}</p></details>)}</div>
        </div>
      </section>

      <section className="carbon close">
        <div className="wrap split" style={{ alignItems: "center" }}>
          <h2>What do you need to buy next?</h2>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem" }}>
            <p>Connect Claude once, then paste this and change it to suit.</p>
            <CopyLine text="Set up a request in Threequotes: 30 office chairs and 10 standing desks for our Pune office, by the end of next month. Budget 6 lakh including GST." />
            <div className="row"><Link href="/connect" className="btn big canary">Connect Claude</Link></div>
          </div>
        </div>
      </section>
      <footer className="wrap foot between soft"><span>Threequotes is built by Vijayshree Vaibhav.</span><span className="row" style={{ gap: "1.25rem" }}><Link href="/connect">Connect Claude</Link><Link href="/login">Sign in</Link></span></footer>
    </>
  );
}
