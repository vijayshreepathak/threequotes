import { currentSession } from "@/lib/auth";
import { cell } from "@/lib/csv";
import { refCode } from "@/lib/format";
import { getRequest } from "@/lib/requests";
import { UserError } from "@/lib/types";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await currentSession();
  if (!s) return new Response("Sign in first.", { status: 401 });
  try {
    const r = await getRequest(s.workspaceId, (await params).id);
    if (!r.quotes || !r.comparison) return new Response("The quotes are still sealed.", { status: 409 });
    const rows: (string | number | null)[][] = [["Item", "Specification", "Quantity", "Unit", "Vendor", "Unit price", "GST %", "Line total with GST", "Vendor remark", "Awarded"]];
    for (const i of r.items) for (const q of r.quotes) {
      const l = q.lines.find((x) => x.itemId === i.id);
      const total = r.comparison.cells[i.id][q.vendorId];
      rows.push([i.name, i.spec, i.qtyMilli / 1000, i.unit, q.vendorName, l?.unitPaise == null ? "Not quoted" : l.unitPaise / 100, l ? l.gstBp / 100 : null, total == null ? null : total / 100, q.remarks[i.id] ?? "", r.award?.[i.id] === q.vendorId ? "Yes" : ""]);
    }
    for (const v of r.comparison.vendors) rows.push(["Delivery charge", "", null, "", v.vendorName, null, null, v.deliveryChargePaise / 100, "", ""]);
    return new Response("\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${refCode(r.ref)}-quotes.csv"`, "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof UserError) return new Response(err.message, { status: 404 });
    throw err;
  }
}
