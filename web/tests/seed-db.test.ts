import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildSeed } from "@/lib/seed";
import { dailyByChannel, summarize, topProducts } from "@/lib/analytics";
import { freshApp } from "./helpers";

describe("seed", () => {
  it("is deterministic for a given clock", () => {
    const now = new Date("2026-11-13T05:00:00Z");
    expect(JSON.stringify(buildSeed(now))).toBe(JSON.stringify(buildSeed(now)));
  });

  it("produces consistent analytics", () => {
    const now = new Date("2026-11-13T05:00:00Z");
    const db = buildSeed(now);
    const s = summarize(db, db.orders);
    expect(s.orders + s.cancelled + db.orders.filter((o) => o.status === "unpaid").length).toBe(db.orders.length);
    expect(s.profit).toBe(s.revenue - s.fees - s.cogs);
    // Seed orders reach back up to 29 days + 20 hours, i.e. 31 Jakarta calendar days.
    const daily = dailyByChannel(db, 31, now);
    expect(daily).toHaveLength(31);
    expect(daily.reduce((a, d) => a + d.shopee + d.tiktok + d.tokopedia + d.manual, 0)).toBe(s.revenue);
    const top = topProducts(db, db.orders, 3);
    expect(top).toHaveLength(3);
    expect(top[0].revenue).toBeGreaterThanOrEqual(top[1].revenue);
  });
});

describe("JSON file store", () => {
  it("uses ERP_DATA_FILE, never data/db.json", async () => {
    const real = path.join(process.cwd(), "data", "db.json");
    const mtime = fs.existsSync(real) ? fs.statSync(real).mtimeMs : null;
    const app = await freshApp();
    expect(app.file).not.toBe(real);
    expect(fs.existsSync(app.file)).toBe(true);
    app.dbm.writeDB((db) => (db.settings.lowStockThreshold = 77));
    expect(JSON.parse(fs.readFileSync(app.file, "utf8")).settings.lowStockThreshold).toBe(77);
    expect(fs.existsSync(real) ? fs.statSync(real).mtimeMs : null).toBe(mtime);
  });

  it("seeds a missing file on first read and reloads persisted data in a fresh module", async () => {
    const app = await freshApp();
    app.dbm.writeDB((db) => (db.settings.lowStockThreshold = 5));
    const { vi } = await import("vitest");
    vi.resetModules();
    const again = await import("@/lib/db");
    expect(again.readDB().settings.lowStockThreshold).toBe(5);
    again.resetDB();
    expect(again.readDB().settings.lowStockThreshold).toBe(10);
  });

  it("newId is unique across rapid calls", async () => {
    const app = await freshApp();
    const ids = new Set(Array.from({ length: 5000 }, () => app.dbm.newId("x")));
    expect(ids.size).toBe(5000);
  });
});
