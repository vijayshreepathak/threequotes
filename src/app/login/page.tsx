import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignIn } from "@/components/door";
import { TopBar } from "@/components/top-bar";
import { currentSession, safeNext } from "@/lib/auth";
import { DEMO } from "@/lib/seed";

export const metadata: Metadata = { title: "Sign in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await currentSession()) redirect(next);
  return <div className="carbon tall"><TopBar session={null} tone="ink" /><main className="door"><div className="sheet"><h1>{next.startsWith("/oauth/") ? "Sign in to connect Claude" : "Sign in"}</h1><SignIn next={next} demo={DEMO} /></div></main></div>;
}
