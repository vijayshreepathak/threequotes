"use client";
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="door"><div className="sheet"><h1>This page didn't load</h1><p>Your data is safe. Try again, and if it keeps happening, mention code {error.digest ?? "unknown"} to support.</p><button className="btn" onClick={reset}>Try again</button></div></main>;
}
