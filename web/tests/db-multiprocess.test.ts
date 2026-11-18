import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// Each dynamic import after vi.resetModules() is a separate module instance with its
// own in-memory cache, which stands in for a separate Node process sharing the file.
async function instance(file: string) {
  vi.resetModules();
  vi.stubEnv("ERP_DATA_FILE", file);
  return import("@/lib/db");
}

function tempFile() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), "omni-mp-")), "db.json");
}

describe("JSON store shared by several processes", () => {
  it("a process sees writes made by another process", async () => {
    const file = tempFile();
    const a = await instance(file);
    a.resetDB();
    const b = await instance(file);
    expect(b.readDB().settings.stockPushPercent).toBe(100);

    // Make sure the file's mtime moves even on coarse-resolution filesystems.
    const before = fs.statSync(file).mtimeMs;
    a.writeDB((db) => { db.settings.stockPushPercent = 80; });
    if (fs.statSync(file).mtimeMs === before) fs.utimesSync(file, new Date(), new Date(Date.now() + 1000));

    expect(b.readDB().settings.stockPushPercent).toBe(80);
  });

  it("writes from two processes don't overwrite each other", async () => {
    const file = tempFile();
    const a = await instance(file);
    a.resetDB();
    const b = await instance(file);
    b.readDB(); // b now holds a cached copy

    a.writeDB((db) => { db.settings.lowStockThreshold = 3; });
    fs.utimesSync(file, new Date(), new Date(Date.now() + 2000));
    b.writeDB((db) => { db.settings.stockPushPercent = 70; });

    const fresh = await instance(file);
    const s = fresh.readDB().settings;
    expect(s.lowStockThreshold).toBe(3);
    expect(s.stockPushPercent).toBe(70);
  });

  it("a failed mutation is not kept in memory", async () => {
    const file = tempFile();
    const a = await instance(file);
    a.resetDB();
    expect(() => a.writeDB((db) => { db.settings.stockPushPercent = 1; throw new Error("boom"); })).toThrow("boom");
    expect(a.readDB().settings.stockPushPercent).toBe(100);
  });

  it("a stale lock file left by a crashed process is broken", async () => {
    const file = tempFile();
    const a = await instance(file);
    a.resetDB();
    const lock = `${file}.lock`;
    fs.writeFileSync(lock, "");
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(lock, old, old);
    a.writeDB((db) => { db.settings.lowStockThreshold = 7; });
    expect(a.readDB().settings.lowStockThreshold).toBe(7);
    expect(fs.existsSync(lock)).toBe(false);
  });
});
