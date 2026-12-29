"use client";
import Link from "next/link";
import { markSent } from "@/app/actions";
import { planTotal } from "@/lib/compare";
import { orderNumber, rupeesRounded, stamp } from "@/lib/format";
import { lostText, wonText } from "@/lib/messages";
import { paperVar } from "./marks";
import type { DeskProps } from "./request-desk";
import { SendButtons } from "./send-buttons";

/** After the award: an order for each winner, and a polite word for everyone else who took the time to quote. */
export function Orders({ view, run, say, origin, buyer }: DeskProps & { origin: string; buyer: string }) {
  if (!view.award || !view.quotes) return null;
  const won = new Set(Object.values(view.award));
  const winners = view.vendors.filter((v) => won.has(v.id));
  const others = view.vendors.filter((v) => v.quotedAt && !won.has(v.id));
  const confirmed = winners.filter((v) => v.confirmedAt).length;
  const order = (id: string) => orderNumber(view.ref, view.vendors.findIndex((v) => v.id === id));

  return (
    <section className="sheet tray" aria-label="Orders">
      <div className="between">
        <h2>{confirmed === winners.length ? (winners.length > 1 ? "Every vendor has confirmed" : `${winners[0].name} has confirmed`) : "Now tell your vendors"}</h2>
        <span className="small soft">{confirmed} of {winners.length} {winners.length === 1 ? "order" : "orders"} confirmed</span>
      </div>
      <div className="orders">
        {winners.map((v) => {
          const mine = Object.fromEntries(Object.entries(view.award!).filter(([, id]) => id === v.id));
          const total = planTotal(mine, view.items.filter((i) => mine[i.id]), view.quotes!).totalPaise;
          const link = origin + v.path;
          return (
            <article key={v.id} className="order" style={paperVar(view.vendors.indexOf(v))}>
              <div className="between" style={{ alignItems: "start", flexWrap: "nowrap" }}>
                <div><h3>{v.name}</h3><p className="small">{order(v.id)}, {Object.keys(mine).length} {Object.keys(mine).length === 1 ? "item" : "items"}</p></div>
                <b className="big">{rupeesRounded(total)}</b>
              </div>
              <p className={`state ${v.confirmedAt ? "awarded" : v.toldAt ? "ready" : "draft"}`}>{v.confirmedAt ? `Confirmed ${stamp(v.confirmedAt)}` : v.toldAt ? "Waiting for them to confirm" : "Not told yet"}</p>
              <div className="row" style={{ gap: ".4rem" }}>
                <Link className="btn sm" href={`/app/r/${view.id}/po/${v.id}`}>Purchase order</Link>
                {!v.confirmedAt && <SendButtons phone={v.phone} email={v.email} label={v.name} link={link} say={say} subject={`Order ${order(v.id)}: ${view.title}`} text={wonText({ vendor: v.name, buyer, title: view.title, link, order: order(v.id) })} onSent={() => void run(() => markSent(view.id, v.id, "result"))} />}
              </div>
            </article>
          );
        })}
      </div>
      {others.length > 0 && (
        <div style={{ marginTop: "1.5rem" }}>
          <h3>The others took time to quote too</h3>
          <p className="small soft">A short reply now makes them quicker to answer next time.</p>
          <ul style={{ marginTop: ".6rem" }}>
            {others.map((v) => (
              <li key={v.id} className="between" style={{ padding: ".55rem 0", borderTop: "1px solid var(--rule-soft)" }}>
                <span>{v.name}{v.toldAt && <span className="small soft">, told {stamp(v.toldAt)}</span>}</span>
                {!v.toldAt && <span className="row" style={{ gap: ".4rem" }}><SendButtons phone={v.phone} email={v.email} label={v.name} link={origin + v.path} say={say} subject={`Your quote for ${view.title}`} text={lostText({ vendor: v.name, buyer, title: view.title, link: origin + v.path })} onSent={() => void run(() => markSent(view.id, v.id, "result"))} /></span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
