import "server-only";
import { newId, secret, sha256 } from "./crypto";
import { sql, transaction, type Sql } from "./db";
import type { Actor } from "./types";

/*
 * A small OAuth 2.1 server, so connecting Claude is "paste a link, sign in" with no keys to copy.
 * Public clients, PKCE (S256) required, codes work once, refresh tokens rotate.
 */
const ACCESS_HOURS = 8;
const REFRESH_DAYS = 60;

export class OAuthError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function validRedirect(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.hash || u.username || u.password) return false;
    return u.protocol === "https:" || (u.protocol === "http:" && LOOPBACK.has(u.hostname));
  } catch { return false; }
}

/** Exact match, except that desktop clients pick a new local port each time (RFC 8252, 7.3). */
export function redirectMatches(registered: string[], asked: string): boolean {
  if (registered.includes(asked)) return true;
  if (!validRedirect(asked)) return false;
  const a = new URL(asked);
  return LOOPBACK.has(a.hostname) && registered.some((r) => {
    const b = new URL(r);
    return b.protocol === a.protocol && b.hostname === a.hostname && b.pathname === a.pathname && b.search === a.search;
  });
}

export async function registerClient(body: any) {
  const uris = body?.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every((u) => typeof u === "string" && u.length < 500 && validRedirect(u)))
    throw new OAuthError("invalid_redirect_uri", "redirect_uris must be https, or http on localhost.");
  const id = newId("cli");
  const name = String(body.client_name ?? "An AI assistant").slice(0, 80);
  await sql("insert into oauth_clients (id, name, redirect_uris) values ($1,$2,$3)", [id, name, JSON.stringify(uris)]);
  return {
    client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name, redirect_uris: uris,
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none",
  };
}

export async function getClient(id: string) {
  const [c] = await sql("select * from oauth_clients where id = $1", [id]);
  return c ? { id: c.id as string, name: c.name as string, redirectUris: c.redirect_uris as string[] } : null;
}

export async function issueCode(userId: string, clientId: string, redirectUri: string, challenge: string) {
  const code = secret();
  await sql("insert into oauth_codes (code_hash, client_id, user_id, redirect_uri, challenge, expires_at) values ($1,$2,$3,$4,$5, now() + interval '5 minutes')",
    [sha256(code), clientId, userId, redirectUri, challenge]);
  return code;
}

async function issueTokens(q: Sql, userId: string, clientId: string, grantId: string) {
  const access = secret(), refresh = secret();
  await q(
    `insert into oauth_tokens (token_hash, kind, client_id, user_id, grant_id, expires_at) values
       ($1,'access',$3,$4,$5, now() + interval '${ACCESS_HOURS} hours'), ($2,'refresh',$3,$4,$5, now() + interval '${REFRESH_DAYS} days')`,
    [sha256(access), sha256(refresh), clientId, userId, grantId]);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_HOURS * 3600, refresh_token: refresh, scope: "requests" };
}

export async function exchangeCode(p: { code: string; clientId: string; redirectUri: string; verifier: string }) {
  const tokens = await transaction(async (q) => {
    // Deleting it is the claim: of two callers with one code, only one gets a row back.
    const [c] = await q("delete from oauth_codes where code_hash = $1 returning *", [sha256(p.code)]);
    const ok = c && c.client_id === p.clientId && c.redirect_uri === p.redirectUri && new Date(c.expires_at) > new Date() && sha256(p.verifier) === c.challenge;
    return ok ? issueTokens(q, c.user_id, c.client_id, newId("grt")) : null;
  });
  if (!tokens) throw new OAuthError("invalid_grant", "That code is invalid, expired or already used.");
  return tokens;
}

export async function refreshTokens(refresh: string, clientId: string) {
  const tokens = await transaction(async (q) => {
    const [t] = await q("select * from oauth_tokens where token_hash = $1 and kind = 'refresh' for update", [sha256(refresh)]);
    if (!t || t.client_id !== clientId || new Date(t.expires_at) <= new Date()) return null;
    if (t.used_at) {
      // A client may resend a refresh if it lost our reply. Past that window, reuse means the token leaked: end the grant.
      if (Date.now() - new Date(t.used_at).getTime() > 60_000) {
        await q("delete from oauth_tokens where grant_id = $1", [t.grant_id]);
        return null;
      }
    } else await q("update oauth_tokens set used_at = now() where token_hash = $1", [t.token_hash]);
    await q("delete from oauth_tokens where grant_id = $1 and kind = 'access' and expires_at < now()", [t.grant_id]);
    return issueTokens(q, t.user_id, t.client_id, t.grant_id);
  });
  if (!tokens) throw new OAuthError("invalid_grant", "That refresh token is no longer valid. Connect again.");
  return tokens;
}

export async function actorForToken(token: string): Promise<(Actor & { workspaceName: string }) | null> {
  const [row] = await sql(
    `select u.workspace_id, w.name from oauth_tokens t join users u on u.id = t.user_id join workspaces w on w.id = u.workspace_id
     where t.token_hash = $1 and t.kind = 'access' and t.expires_at > now()`, [sha256(token)]);
  // Work done over MCP is always signed "Claude" in the history, so a person can tell who did what.
  return row ? { workspaceId: row.workspace_id, name: "Claude", workspaceName: row.name } : null;
}

export async function connections(userId: string) {
  const rows = await sql(
    `select t.grant_id, c.name, min(t.created_at) as since, max(t.created_at) as last_used from oauth_tokens t join oauth_clients c on c.id = t.client_id
     where t.user_id = $1 and t.expires_at > now() group by t.grant_id, c.name order by since desc`, [userId]);
  return rows.map((r) => ({ grantId: r.grant_id as string, name: r.name as string, since: new Date(r.since).toISOString() }));
}

export const disconnect = (userId: string, grantId: string) => sql("delete from oauth_tokens where user_id = $1 and grant_id = $2", [userId, grantId]);
