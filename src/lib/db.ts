import "server-only";
import { SCHEMA } from "./schema";
import { UserError } from "./types";

export type Row = Record<string, any>;
export interface Sql {
  <T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]>;
}
interface Database {
  query: Sql;
  transaction<T>(work: (q: Sql) => Promise<T>): Promise<T>;
}

/** Hosted: Postgres over a small pool. */
async function connectPostgres(url: string): Promise<Database> {
  const { default: pg } = await import("pg");
  pg.types.setTypeParser(20, Number); // bigint. Our largest values are paise totals, far below 2^53.
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 });
  pool.on("error", (err) => console.error("Idle database connection dropped:", err.message));

  // Several serverless instances can boot at once, so only one may run the migration at a time.
  const boot = await pool.connect();
  try {
    await boot.query("begin");
    await boot.query("select pg_advisory_xact_lock(730511)");
    await boot.query(SCHEMA);
    await boot.query("commit");
  } catch (err) {
    await boot.query("rollback").catch(() => {});
    throw err;
  } finally {
    boot.release();
  }

  return {
    query: async (text, params) => (await pool.query(text, params as any[])).rows as any,
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await work(async (t, p) => (await client.query(t, p as any[])).rows as any);
        await client.query("commit");
        return result;
      } catch (err) {
        await client.query("rollback").catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

/** Local development and tests: the same SQL against an embedded Postgres. */
async function connectEmbedded(): Promise<Database> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? "./.data";
  const lite = await PGlite.create({ dataDir: dir, parsers: { 20: Number } });
  await lite.exec(SCHEMA);
  return {
    query: async (text, params) => (await lite.query(text, params as any[])).rows as any,
    transaction: (work) =>
      lite.transaction((tx) => work(async (t, p) => (await tx.query(t, p as any[])).rows as any)) as any,
  };
}

const store = globalThis as unknown as { __threequotesDb?: Promise<Database> };

function database(): Promise<Database> {
  if (!store.__threequotesDb) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url && process.env.VERCEL) throw new UserError("This app isn't connected to a database yet. In Vercel, open Storage, connect a Neon database, then redeploy.");
    store.__threequotesDb = url ? connectPostgres(url) : connectEmbedded();
    // A failed first connection must not poison every later request.
    store.__threequotesDb.catch(() => (store.__threequotesDb = undefined));
  }
  return store.__threequotesDb;
}

export const sql: Sql = async (text, params) => (await database()).query(text, params) as any;
export const transaction = async <T>(work: (q: Sql) => Promise<T>): Promise<T> => (await database()).transaction(work);
