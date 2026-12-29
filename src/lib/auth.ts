import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { checkPassword, hashPassword, newId, secret, sha256 } from "./crypto";
import { sql, transaction } from "./db";
import { DEMO, ensureDemo, seedStarter, topUpDemo } from "./seed";
import { UserError, type Actor } from "./types";

const COOKIE = "tq_session";
const DAYS = 30;

export interface Session { userId: string; name: string; email: string; workspaceId: string; workspaceName: string; isDemo: boolean }

/** Sliding window kept in Postgres, because serverless instances don't share memory. */
export async function limit(key: string, max: number, minutes: number) {
  const hashed = sha256(key);
  await sql("delete from attempts where at < now() - interval '1 day'");
  const [{ n }] = await sql("select count(*)::int as n from attempts where key = $1 and at > now() - ($2 || ' minutes')::interval", [hashed, String(minutes)]);
  if (n >= max) throw new UserError("Too many tries. Wait a few minutes and try again.", "forbidden");
  await sql("insert into attempts (key) values ($1)", [hashed]);
}

async function startSession(userId: string) {
  const token = secret();
  const expires = new Date(Date.now() + DAYS * 86400000);
  await sql("delete from sessions where expires_at < now()");
  await sql("insert into sessions (token_hash, user_id, expires_at) values ($1,$2,$3)", [sha256(token), userId, expires]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES, path: "/", expires });
}

const DUMMY_HASH = hashPassword("nobody");

export async function signIn(email: string, password: string) {
  const address = email.trim().toLowerCase();
  await limit(`login:${address}`, address === DEMO.email ? 200 : 10, 15);
  await ensureDemo();
  if (address === DEMO.email) await topUpDemo().catch((err) => console.error("Demo top-up failed:", err));
  const [user] = await sql("select id, password_hash from users where email = $1", [address]);
  // Check a hash either way, so the response time doesn't reveal which emails exist.
  const ok = await checkPassword(password, user?.password_hash ?? (await DUMMY_HASH));
  if (!user || !ok) throw new UserError("That email and password don't match.");
  await startSession(user.id);
}

export async function signUp(input: { name: string; company: string; email: string; password: string }) {
  const name = input.name.trim().slice(0, 80), company = input.company.trim().slice(0, 80), email = input.email.trim().toLowerCase();
  if (!name || !company) throw new UserError("Fill in your name and your company.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new UserError("That email address doesn't look right.");
  if (input.password.length < 8 || input.password.length > 200) throw new UserError("Use a password of at least 8 characters.");
  const password = await hashPassword(input.password);
  const userId = newId("usr"), workspaceId = newId("wsp");
  await transaction(async (q) => {
    await q("insert into workspaces (id, name) values ($1,$2)", [workspaceId, company]);
    const [made] = await q("insert into users (id, workspace_id, email, name, password_hash) values ($1,$2,$3,$4,$5) on conflict (email) do nothing returning id", [userId, workspaceId, email, name, password]);
    if (!made) throw new UserError("There is already an account with that email. Sign in instead.");
    await seedStarter(q, workspaceId, name.split(" ")[0]);
  });
  await startSession(userId);
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await sql("delete from sessions where token_hash = $1", [sha256(token)]);
  jar.delete(COOKIE);
}

export const currentSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await sql(
    `select u.id, u.name, u.email, w.id as workspace_id, w.name as workspace_name, w.is_demo
     from sessions s join users u on u.id = s.user_id join workspaces w on w.id = u.workspace_id
     where s.token_hash = $1 and s.expires_at > now()`, [sha256(token)]);
  return row ? { userId: row.id, name: row.name, email: row.email, workspaceId: row.workspace_id, workspaceName: row.workspace_name, isDemo: row.is_demo } : null;
});

export async function requireSession(next = "/app"): Promise<Session> {
  const session = await currentSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  return session;
}

export const actorOf = (s: Session): Actor => ({ workspaceId: s.workspaceId, name: s.name.split(" ")[0] });

/** Only ever send people to a path on this site. "//evil.com" and "/\evil.com" are not paths. */
export const safeNext = (next: unknown) => (typeof next === "string" && /^\/(?![/\\])/.test(next) ? next : "/app");
