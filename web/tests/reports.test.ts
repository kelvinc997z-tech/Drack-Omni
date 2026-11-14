import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSeed } from "@/lib/seed";
import { buildReport, ordersCsv, parseRange } from "@/lib/reports";
import { dayKey, rupiah } from "@/lib/format";
import type { DB } from "@/lib/types";

afterEach(() => {
  vi.useRealTimers();
});

describe("parseRange", () => {
  it("interprets keys as whole days in Asia/Jakarta (UTC+7)", () => {
    const r = parseRange("2026-11-01", "2026-11-13");
    expect(r.fromKey).toBe("2026-11-01");
    expect(r.toKey).toBe("2026-11-13");
    expect(r.from.toISOString()).toBe("2026-10-31T17:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-11-13T16:59:59.999Z");
  });

  it("defaults to the last 30 Jakarta days ending today (Jakarta date, not UTC date)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 18:30 UTC on the 13th is already 01:30 on the 14th in Jakarta.
    vi.setSystemTime(new Date("2026-11-13T18:30:00Z"));
    const r = parseRange();
    expect(r.toKey).toBe("2026-11-14");
    expect(r.fromKey).toBe("2026-10-16");
    expect(r.to.toISOString()).toBe("2026-11-14T16:59:59.999Z");
  });

  it("ignores malformed input and falls back to defaults", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-13T05:00:00Z"));
    const r = parseRange("13/11/2026", "2026-11-13'; DROP");
    expect(r.toKey).toBe("2026-11-13");
    expect(r.fromKey).toBe("2026-10-15");
  });

  it("an order at 23:30 Jakarta is inside that day's range and outside the next", () => {
    const db = buildSeed(new Date("2026-11-13T05:00:00Z"));
    db.orders = [{ ...db.orders[0], createdAt: "2026-11-12T16:30:00.000Z", status: "completed" }];
    const day = parseRange("2026-11-12", "2026-11-12");
    const next = parseRange("2026-11-13", "2026-11-13");
    expect(buildReport(db, day.from, day.to).orders).toHaveLength(1);
    expect(buildReport(db, next.from, next.to).orders).toHaveLength(0);
  });
});

describe("ordersCsv", () => {
  function dbWith(buyerName: string, extra: Partial<DB["orders"][number]> = {}) {
    const db = buildSeed(new Date("2026-11-13T05:00:00Z"));
    db.orders = [{ ...db.orders[0], createdAt: "2026-11-13T01:00:00.000Z", buyerName, status: "completed", ...extra }];
    return db;
  }
  const range = parseRange("2026-11-13", "2026-11-13");

  // Minimal RFC 4180 parser so the test checks round-tripping, not string shapes.
  function parseCsv(text: string) {
    const rows: string[][] = [];
    let row: string[] = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c === "\r") throw new Error("bare CR outside quotes");
      else cell += c;
    }
    row.push(cell);
    rows.push(row);
    return rows;
  }

  it("starts with a UTF-8 BOM and a header row", () => {
    const csv = ordersCsv(dbWith("Ani"), range.from, range.to);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split("\n")[0].split(",")[0]).toBe("tanggal");
  });

  it.each([
    ["comma", "Wijaya, Budi"],
    ["quote", 'Budi "Bos" Wijaya'],
    ["newline", "Budi\nWijaya"],
    ["carriage return", "Budi\rWijaya"],
    ["CRLF", "Budi\r\nWijaya"],
    ["semicolon", "Budi; Wijaya"],
  ])("escapes %s so the cell round-trips", (_, name) => {
    const csv = ordersCsv(dbWith(name), range.from, range.to);
    const rows = parseCsv(csv.slice(1));
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveLength(rows[0].length);
    expect(rows[1][rows[0].indexOf("pembeli")]).toBe(name);
  });

  it("writes order-level money only on the first item line and zero profit for cancelled orders", () => {
    const db = dbWith("Ani");
    db.orders[0].items = [
      { listingId: "a", sku: "TAS-TOTE-CNV", name: "Tote", qty: 1, price: 75000 },
      { listingId: "b", sku: null, name: "Bundle", qty: 1, price: 10000 },
    ];
    db.orders[0].subtotal = 85000;
    db.orders[0].platformFee = 6800;
    let rows = parseCsv(ordersCsv(db, range.from, range.to).slice(1));
    const h = rows[0];
    expect(rows[1][h.indexOf("subtotal_pesanan")]).toBe("85000");
    expect(rows[1][h.indexOf("hpp")]).toBe("32000");
    expect(rows[1][h.indexOf("laba_kotor")]).toBe(String(85000 - 6800 - 32000));
    expect(rows[2][h.indexOf("subtotal_pesanan")]).toBe("");
    expect(rows[2][h.indexOf("sku")]).toBe("");
    db.orders[0].status = "cancelled";
    rows = parseCsv(ordersCsv(db, range.from, range.to).slice(1));
    expect(rows[1][h.indexOf("laba_kotor")]).toBe("0");
  });
});

describe("ordersCsv formula injection", () => {
  it("prefixes text cells that start with = + - @ so spreadsheets don't evaluate them", () => {
    const db = buildSeed(new Date("2026-11-13T05:00:00Z"));
    db.orders = [{ ...db.orders[0], createdAt: "2026-11-13T01:00:00.000Z", buyerName: "=HYPERLINK(\"http://x\")", buyerCity: "+62 Kota", status: "completed" }];
    const { from, to } = parseRange("2026-11-13", "2026-11-13");
    const csv = ordersCsv(db, from, to);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(csv).toContain(",'+62 Kota,");
    // Numbers (e.g. negative amounts) are left untouched.
    expect(csv).not.toContain("'-");
  });
});

describe("format helpers", () => {
  it("dayKey uses Asia/Jakarta", () => {
    expect(dayKey("2026-11-13T16:59:59Z")).toBe("2026-11-13");
    expect(dayKey("2026-11-13T17:00:00Z")).toBe("2026-11-14");
  });
  it("rupiah has no decimals", () => {
    expect(rupiah(129000).replace(/\s/g, " ")).toMatch(/^Rp\s?129\.000$/);
  });
});
