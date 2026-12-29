import type { CSSProperties } from "react";

/** One paper colour per vendor, in the order of a carbon pad. The same vendor is the same colour on every screen. */
const PAPERS = ["var(--canary)", "var(--pink)", "var(--sky)", "var(--mint)", "var(--gold)"];
export const paper = (n: number) => PAPERS[((n % PAPERS.length) + PAPERS.length) % PAPERS.length];
export const paperVar = (n: number, name = "--c") => ({ [name]: paper(n) }) as CSSProperties;

export function Mark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <g stroke="#17204d" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M11.5 9.5h15v19h-15z" fill="#ffbfce" />
        <path d="M8.5 6.5h15v19h-15z" fill="#ffe07a" />
        <path d="M5.5 3.5h15v19h-15z" fill="#fff" />
        <path d="M9 9h8M9 13h8M9 17h5" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}

export function Lock() {
  return (
    <svg viewBox="0 0 12 12" fill="none" stroke="#17204d" strokeWidth="1.5" aria-hidden="true">
      <rect x="2" y="5.2" width="8" height="5.3" rx="1" fill="#17204d" />
      <path d="M3.8 5V3.6a2.2 2.2 0 0 1 4.4 0V5" />
    </svg>
  );
}

/** A tiny pad in the list: one sheet per vendor, filled in once they've quoted. */
export function Stack({ vendors }: { vendors: { quoted: boolean; declined: boolean }[] }) {
  const quoted = vendors.filter((v) => v.quoted).length;
  if (!vendors.length) return <span className="small soft">No vendors yet</span>;
  return (
    <span className="row" style={{ gap: ".5rem", flexWrap: "nowrap" }}>
      <span className="stack" aria-hidden="true">
        {vendors.slice(0, 6).map((v, n) => <i key={n} className={v.quoted ? "" : v.declined ? "gone" : "none"} style={paperVar(n)} />)}
      </span>
      <span className="small">{quoted} of {vendors.length} in</span>
    </span>
  );
}
