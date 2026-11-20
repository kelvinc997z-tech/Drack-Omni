/**
 * Document store on Cloudflare D1: one row per document (`users`, `tenants`, `db`, `db:<tenantId>`) holding gzip-compressed JSON.
 * Schema and the version trigger: migrations/0001_documents.sql.
 *
 * A D1 row (and a bound BLOB) is limited to about 2 MB, so the compressed document must stay below
 * that. MAX_COMPRESSED_BYTES fails a save early with a clear message instead of a D1 error.
 */

/** The part of the D1 binding this store uses (same shape as the `D1Database` workers type). */
export interface D1Like {
  prepare(sql: string): D1StatementLike;
  batch(statements: D1StatementLike[]): Promise<unknown[]>;
}
export interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

/** `users`, `tenants`, `db` (tenant #1) or `db:<tenantId>` (lib/tenant.ts). */
export type DocKey = "users" | "tenants" | "db" | `db:${string}`;
export type StoredDoc = { value: unknown; version: number };

export interface DocStore {
  /** The stored documents among `keys` (missing ones are absent from the map). */
  load(keys: DocKey[]): Promise<Map<DocKey, StoredDoc>>;
  /** Create a document at version 1 unless it exists (seeding is safe to race). */
  insertIfMissing(key: DocKey, value: unknown): Promise<void>;
  /** Save all documents atomically, each at `expectedVersion + 1`; false when any was changed meanwhile. */
  save(docs: { key: DocKey; value: unknown; expectedVersion: number }[]): Promise<boolean>;
}

export const MAX_COMPRESSED_BYTES = 1_900_000;

async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function encodeDoc(value: unknown) {
  return pipe(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream("gzip"));
}

export async function decodeDoc(data: unknown): Promise<unknown> {
  const bytes = data instanceof Uint8Array ? data : data instanceof ArrayBuffer ? new Uint8Array(data) : Array.isArray(data) ? Uint8Array.from(data as number[]) : null;
  if (!bytes) throw new Error("Format data D1 tidak dikenal");
  return JSON.parse(new TextDecoder().decode(await pipe(new Uint8Array(bytes), new DecompressionStream("gzip"))));
}

export function d1Store(db: D1Like): DocStore {
  return {
    async load(keys) {
      const placeholders = keys.map(() => "?").join(",");
      const { results } = await db.prepare(`SELECT key, version, data FROM documents WHERE key IN (${placeholders})`).bind(...keys).all<{ key: DocKey; version: number; data: unknown }>();
      const out = new Map<DocKey, StoredDoc>();
      for (const r of results) out.set(r.key, { value: await decodeDoc(r.data), version: Number(r.version) });
      return out;
    },
    async insertIfMissing(key, value) {
      const data = await encodeDoc(value);
      await db.prepare("INSERT OR IGNORE INTO documents (key, version, data, updated_at) VALUES (?, 1, ?, ?)").bind(key, data, new Date().toISOString()).run();
    },
    async save(docs) {
      const now = new Date().toISOString();
      const statements: D1StatementLike[] = [];
      for (const d of docs) {
        const data = await encodeDoc(d.value);
        if (data.byteLength > MAX_COMPRESSED_BYTES) {
          throw new Error(`Data "${d.key}" terlalu besar untuk satu baris D1 (${Math.round(data.byteLength / 1024)} KB terkompresi, batas ~1,9 MB). Pindahkan ke tabel per entitas, lihat docs/deploy-cloudflare.md.`);
        }
        statements.push(db.prepare("UPDATE documents SET data = ?, version = ?, updated_at = ? WHERE key = ?").bind(data, d.expectedVersion + 1, now, d.key));
      }
      try {
        // batch() is one transaction: the trigger aborting any statement rolls back all of them.
        await db.batch(statements);
        return true;
      } catch (e) {
        if (String((e as Error)?.message ?? e).includes("version_conflict")) return false;
        throw e;
      }
    },
  };
}
