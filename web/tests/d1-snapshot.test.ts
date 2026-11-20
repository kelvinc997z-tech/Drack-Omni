import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { D1Like, D1StatementLike } from "@/lib/store/d1";

/** A D1 binding backed by an in-memory SQLite database with the real migration applied. */
function fakeD1() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(fs.readFileSync(path.join(__dirname, "..", "migrations", "0001_documents.sql"), "utf8"));
  const statement = (text: string, values: unknown[] = []): D1StatementLike & { exec(): void } => ({
    bind: (...v: unknown[]) => statement(text, v),
    all: async <T,>() => ({ results: sql.prepare(text).all(...(values as never[])) as T[] }),
    run: async () => sql.prepare(text).run(...(values as never[])),
    exec: () => void sql.prepare(text).run(...(values as never[])),
  });
  const d1: D1Like & { sql: DatabaseSync; batches: number } = {
    sql,
    batches: 0,
    prepare: (text) => statement(text),
    async batch(stmts) {
      d1.batches++;
      sql.exec("BEGIN");
      try {
        for (const s of stmts) (s as ReturnType<typeof statement>).exec();
        sql.exec("COMMIT");
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
      return [];
    },
  };
  return d1;
}

const CF_CONTEXT = Symbol.for("__cloudflare-context__");

/** Fresh lib modules running in "Cloudflare mode" against a fake D1 binding. */
async function cfApp(d1 = fakeD1()) {
  vi.resetModules();
  vi.stubEnv("MARKETPLACE_MODE", "demo");
  const snap = await import("@/lib/store/snapshot");
  const { d1Store } = await import("@/lib/store/d1");
  snap.setRemoteStoreForTests(d1Store(d1));
  const dbm = await import("@/lib/db");
  const erp = await import("@/lib/erp");
  const users = await import("@/lib/auth/users");
  const versions = () => Object.fromEntries((d1.sql.prepare("SELECT key, version FROM documents").all() as { key: string; version: number }[]).map((r) => [r.key, r.version]));
  return { d1, snap, dbm, erp, users, versions };
}

afterEach(() => {
  delete (globalThis as Record<symbol, unknown>)[CF_CONTEXT];
});

describe("D1 snapshot backend", () => {
  it("readDB/loadUsers fail loudly when an entry point did not load the snapshot", async () => {
    const { snap, dbm, users } = await cfApp();
    expect(() => snap.withScope(() => dbm.readDB())).toThrow(/belum memanggil loadSnapshot/);
    expect(() => snap.withScope(() => users.loadUsers())).toThrow(/belum memanggil loadSnapshot/);
    // Outside any request scope too.
    expect(() => dbm.readDB()).toThrow(/belum memanggil loadSnapshot/);
  });

  it("seeds an empty database once and reads from the snapshot", async () => {
    const { snap, dbm, versions } = await cfApp();
    const products = await snap.withScope(async () => {
      await snap.loadSnapshot();
      return dbm.readDB().products.length;
    });
    expect(products).toBeGreaterThan(0);
    expect(versions()).toEqual({ db: 1, users: 1, tenants: 1 });
    await snap.withScope(() => snap.loadSnapshot());
    expect(versions()).toEqual({ db: 1, users: 1, tenants: 1 });
  });

  it("writes outside mutate() are rejected instead of silently lost", async () => {
    const { snap, dbm } = await cfApp();
    await snap.withScope(async () => {
      await snap.loadSnapshot();
      expect(() => dbm.writeDB((db) => void (db.settings.stockPushPercent = 50))).toThrow(/di luar mutate/);
    });
  });

  it("mutate() saves changed documents, compressed, with a version bump", async () => {
    const { d1, snap, dbm, erp, versions } = await cfApp();
    await snap.withScope(() => snap.loadSnapshot());
    await snap.withScope(() => snap.mutate(() => erp.updateSettings({ stockPushPercent: 70 })));
    expect(versions()).toEqual({ db: 2, users: 1, tenants: 1 });
    const pct = await snap.withScope(async () => {
      await snap.loadSnapshot();
      return dbm.readDB().settings.stockPushPercent;
    });
    expect(pct).toBe(70);
    const row = d1.sql.prepare("SELECT length(data) AS n FROM documents WHERE key = 'db'").get() as { n: number };
    const raw = await snap.withScope(async () => {
      await snap.loadSnapshot();
      return JSON.stringify(dbm.readDB()).length;
    });
    expect(row.n).toBeLessThan(raw / 3);
  });

  it("a read-only mutation writes nothing", async () => {
    const { d1, snap, dbm } = await cfApp();
    await snap.withScope(() => snap.loadSnapshot());
    const before = d1.batches;
    await snap.withScope(() => snap.mutate(() => dbm.readDB().orders.length));
    expect(d1.batches).toBe(before);
  });

  it("re-runs the mutation once on a version conflict, keeping both writers' changes", async () => {
    const { snap, dbm, versions } = await cfApp();
    await snap.withScope(() => snap.loadSnapshot());
    let runs = 0;
    await snap.withScope(() =>
      snap.mutate(async () => {
        runs++;
        if (runs === 1) {
          // Another request saves while this one is in flight.
          await snap.withScope(() => snap.mutate(() => dbm.writeDB((db) => void (db.settings.lowStockThreshold = 3))));
        }
        dbm.writeDB((db) => void (db.settings.stockPushPercent = 60));
      }),
    );
    expect(runs).toBe(2);
    expect(versions().db).toBe(3);
    const s = await snap.withScope(async () => {
      await snap.loadSnapshot();
      return dbm.readDB().settings;
    });
    expect(s).toMatchObject({ lowStockThreshold: 3, stockPushPercent: 60 });
  });

  it("gives up with a clear error after a second conflict and saves nothing of its own", async () => {
    const { snap, dbm } = await cfApp();
    await snap.withScope(() => snap.loadSnapshot());
    let n = 0;
    const attempt = snap.withScope(() =>
      snap.mutate(async () => {
        await snap.withScope(() => snap.mutate(() => dbm.writeDB((db) => void (db.settings.lowStockThreshold = ++n))));
        dbm.writeDB((db) => void (db.settings.stockPushPercent = 10));
      }),
    );
    await expect(attempt).rejects.toThrow(snap.CONFLICT_MESSAGE);
    const s = await snap.withScope(async () => {
      await snap.loadSnapshot();
      return dbm.readDB().settings;
    });
    expect(s.stockPushPercent).toBe(100);
    expect(s.lowStockThreshold).toBe(2);
  });

  it("saves nothing when the mutation throws, and the request can reload afterwards", async () => {
    const { snap, dbm, versions } = await cfApp();
    await snap.withScope(() => snap.loadSnapshot());
    await snap.withScope(async () => {
      await expect(
        snap.mutate(() => {
          dbm.writeDB((db) => void (db.settings.stockPushPercent = 1));
          throw new Error("boom");
        }),
      ).rejects.toThrow("boom");
      await snap.loadSnapshot();
      expect(dbm.readDB().settings.stockPushPercent).toBe(100);
    });
    expect(versions().db).toBe(1);
  });

  it("saves db and users atomically: a conflict on one rolls back both", async () => {
    const { d1, snap, dbm, users, versions } = await cfApp();
    await snap.withScope(() => snap.loadSnapshot());
    const { d1Store } = await import("@/lib/store/d1");
    const store = d1Store(d1);
    const loaded = await store.load(["db", "users"]);
    // Someone else bumps users first.
    expect(await store.save([{ key: "users", value: [], expectedVersion: 1 }])).toBe(true);
    const ok = await store.save([
      { key: "db", value: loaded.get("db")!.value, expectedVersion: 1 },
      { key: "users", value: [], expectedVersion: 1 },
    ]);
    expect(ok).toBe(false);
    expect(versions()).toEqual({ db: 1, users: 2, tenants: 1 });
    // And through the normal path: user accounts persist via saveUsers inside mutate().
    await snap.withScope(() => snap.mutate(() => users.saveUsers([{ id: "u1", email: "a@b.co", name: "A", passwordHash: "x", createdAt: "" }])));
    const list = await snap.withScope(async () => {
      await snap.loadSnapshot(["users"]);
      return users.loadUsers();
    });
    expect(list.map((u) => u.email)).toEqual(["a@b.co"]);
    void dbm;
  });

  it("uses the D1 binding from the Cloudflare request context, one scope per request", async () => {
    vi.resetModules();
    const d1 = fakeD1();
    const snap = await import("@/lib/store/snapshot");
    snap.setRemoteStoreForTests(undefined);
    const dbm = await import("@/lib/db");
    const g = globalThis as Record<symbol, unknown>;
    const reqA = { env: { DB: d1 } };
    g[CF_CONTEXT] = reqA;
    expect(snap.usesRemoteStore()).toBe(true);
    await snap.loadSnapshot();
    expect(dbm.readDB().products.length).toBeGreaterThan(0);
    // A new request (new context object) starts without a snapshot.
    g[CF_CONTEXT] = { env: { DB: d1 } };
    expect(() => dbm.readDB()).toThrow(/belum memanggil loadSnapshot/);
    g[CF_CONTEXT] = reqA;
    expect(dbm.readDB().products.length).toBeGreaterThan(0);
    // No context and no binding: file backend.
    delete g[CF_CONTEXT];
    expect(snap.usesRemoteStore()).toBe(false);
  });

  it("runs a real ERP flow (stock adjustment) end to end on D1", async () => {
    const { snap, dbm, erp } = await cfApp();
    const pick = await snap.withScope(async () => {
      await snap.loadSnapshot();
      const r = dbm.readDB().stock[0];
      return { sku: r.sku, wh: r.warehouseId, onHand: r.onHand };
    });
    await snap.withScope(() => snap.mutate(() => erp.adjustStock({ sku: pick.sku, warehouseId: pick.wh, mode: "in", qty: 5, note: "test" })));
    const after = await snap.withScope(async () => {
      await snap.loadSnapshot();
      return dbm.readDB().stock.find((s) => s.sku === pick.sku && s.warehouseId === pick.wh)!.onHand;
    });
    expect(after).toBe(pick.onHand + 5);
  });
});

describe("login setup message", () => {
  it("tells the owner the admin account is not configured in production", async () => {
    const { snap, users } = await cfApp();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
    vi.stubEnv("ADMIN_PASSWORD", "");
    await snap.withScope(async () => {
      await snap.loadSnapshot(["users"]);
      expect(users.demoLoginEnabled()).toBe(false);
      expect(users.loginSetupProblem()).toMatch(/Akun admin belum dikonfigurasi/);
      vi.stubEnv("ADMIN_PASSWORD", "short");
      expect(users.loginSetupProblem()).toMatch(/minimal 10 karakter/);
      vi.stubEnv("ADMIN_PASSWORD", "a-long-enough-password");
      expect(users.loginSetupProblem()).toBeNull();
    });
  });
});
