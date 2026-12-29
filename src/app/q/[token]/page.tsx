import type { Metadata } from "next";
import { VendorDesk } from "@/components/vendor-desk";
import { vendorView } from "@/lib/requests";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const v = await vendorView((await params).token);
  // This is what WhatsApp shows under the link.
  return { title: { absolute: v ? `${v.buyer} would like your quote` : "Link not found" }, description: v ? `${v.title || "Request for quote"}. Fill in your prices, no login needed.` : undefined, robots: { index: false, follow: false } };
}

export default async function VendorPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await vendorView(token);
  if (!view) return (
    <main className="door carbon tall"><div className="sheet"><h1>This link doesn't work</h1><p>It may have been cut off when it was copied, or the buyer removed it. Ask them to send it again.</p></div></main>
  );
  return <VendorDesk token={token} initial={view} />;
}
