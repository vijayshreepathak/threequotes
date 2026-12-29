/**
 * People already have the list in Excel, Google Sheets or a WhatsApp message. Pasting it should just work.
 *
 *   Chair <tab> Mesh back <tab> 40 <tab> nos      cells copied from a sheet
 *   40 x Office chair                             a list typed in a message
 *   Office chair - 40 nos
 */
export interface PastedLine { name: string; spec: string; qty: string; unit: string }

const NUMBER = /^\d[\d,]*(\.\d+)?$/;
const HEADINGS = /^(s\.?\s*no\.?|sr\.?\s*no\.?|#|item|items|description|particulars|specification|specs?|qty\.?|quantity|unit|uom|units)$/i;

function fromCells(cells: string[]): PastedLine | null {
  const text: string[] = [];
  let qty = "", unit = "";
  cells.forEach((cell, n) => {
    if (NUMBER.test(cell)) {
      // A leading 1, 2, 3 beside other numbers is a serial number, not a quantity.
      if (n === 0 && cells.slice(1).some((c) => NUMBER.test(c))) return;
      if (!qty) { qty = cell.replace(/,/g, ""); return; }
      return;
    }
    if (qty && !unit && cell.length <= 12) unit = cell;
    else text.push(cell);
  });
  return text.length ? { name: text[0], spec: text.slice(1).join(", "), qty: qty || "1", unit: unit || "nos" } : null;
}

function fromSentence(line: string): PastedLine | null {
  const clean = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim();
  if (!clean) return null;
  const before = /^(\d[\d,]*(?:\.\d+)?)\s*(?:x|×|nos\.?|pcs\.?)?\s+(.+)$/i.exec(clean);
  if (before) return { name: before[2], spec: "", qty: before[1].replace(/,/g, ""), unit: "nos" };
  const after = /^(.+?)\s*(?:[-–:,]|x|×)\s*(\d[\d,]*(?:\.\d+)?)\s*([a-z]{1,12}\.?)?$/i.exec(clean);
  if (after) return { name: after[1], spec: "", qty: after[2].replace(/,/g, ""), unit: after[3] ?? "nos" };
  return { name: clean, spec: "", qty: "1", unit: "nos" };
}

/** Null means it's ordinary text, so the browser should paste it as usual. */
export function parsePastedItems(raw: string): PastedLine[] | null {
  const lines = raw.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (!raw.includes("\t") && lines.length < 2) return null;
  const items = lines.map((line) => {
    if (!line.includes("\t")) return fromSentence(line);
    const cells = line.split("\t").map((c) => c.trim()).filter(Boolean);
    if (cells.length && cells.every((c) => HEADINGS.test(c))) return null;
    return fromCells(cells);
  }).filter((x): x is PastedLine => !!x).map((x) => ({ ...x, name: x.name.slice(0, 160), spec: x.spec.slice(0, 1200), unit: x.unit.slice(0, 24) }));
  return items.length ? items : null;
}
