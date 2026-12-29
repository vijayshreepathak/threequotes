import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUp } from "@/components/door";
import { TopBar } from "@/components/top-bar";
import { currentSession, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Create an account" };
export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await currentSession()) redirect(next);
  return <div className="carbon tall"><TopBar session={null} tone="ink" /><main className="door"><div className="sheet"><h1>Create an account</h1><p className="soft">Free while we're in beta. No card needed.</p><SignUp next={next} /></div></main></div>;
}
