import Link from "next/link";
import { newRequestAction, resetDemoAction, signOutAction } from "@/app/actions";
import type { Session } from "@/lib/auth";
import { Mark } from "./marks";

export function TopBar({ session, page, tone }: { session: Session | null; page?: "requests" | "vendors" | "connect"; tone?: "ink" }) {
  return (
    <header className={`bar ink no-print ${tone === "ink" ? "" : "carbon"}`}>
      <div className="wrap">
        <Link href={session ? "/app" : "/"} className="brand"><Mark />Threequotes</Link>
        <nav aria-label="Main">
          {session && <Link href="/app" aria-current={page === "requests" ? "page" : undefined}>Requests</Link>}
          {session && <Link href="/app/vendors" aria-current={page === "vendors" ? "page" : undefined}>Vendors</Link>}
          <Link href="/connect" aria-current={page === "connect" ? "page" : undefined}>Connect Claude</Link>
        </nav>
        <div className="end">
          {session ? (
            <>
              {session.isDemo && <form action={resetDemoAction} className="hide"><button className="link small">Reset sample data</button></form>}
              <span className="small soft hide">{session.workspaceName}</span>
              <form action={signOutAction}><button className="link small">Sign out</button></form>
            </>
          ) : (
            <>
              <Link href="/login" className="link small">Sign in</Link>
              <Link href="/signup" className="btn sm">Start free</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function NewRequest({ quiet = false }: { quiet?: boolean }) {
  return <form action={newRequestAction}><button className={quiet ? "btn quiet" : "btn"}>New request</button></form>;
}
