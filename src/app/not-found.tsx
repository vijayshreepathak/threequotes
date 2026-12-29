import Link from "next/link";
export default function NotFound() {
  return <main className="door"><div className="sheet"><h1>Nothing here</h1><p>The page was moved or deleted, or it belongs to another workspace.</p><Link href="/app" className="btn">Go to requests</Link></div></main>;
}
