import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import { MotionSettings } from "@/components/motion-settings";

const site = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Threequotes: vendor quotes without the chasing", template: "%s | Threequotes" },
  description: "Tell Claude what you need to buy. Threequotes collects sealed prices from your vendors, lines them up, and keeps the record.",
};
export const viewport: Viewport = { themeColor: "#2134ab" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN"><body><MotionSettings>{children}</MotionSettings></body></html>;
}
