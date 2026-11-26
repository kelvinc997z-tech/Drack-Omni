import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addOrder, freshApp, orderOf, type App } from "./helpers";

// AI features (lib/ai). Gemini is never called: fetch is mocked and every test checks what would be sent.

const jar = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.store.has(k) ? { name: k, value: jar.store.get(k)! } : undefined) }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const SKU = "TAS-TOTE-CNV";
const KEY = "test-gemini-key-not-real";

type Init = { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal };

/** A generateContent reply whose JSON text is `value`. */
function reply(value: unknown, init: { status?: number; finish?: string } = {}) {
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof value === "string" ? value : JSON.stringify(value) }] }, finishReason: init.finish ?? "STOP" }], usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 40 } }), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json" },
  });
}
const bodyOf = (init: Init) => JSON.parse(init.body!) as { systemInstruction: { parts: { text: string }[] }; contents: { parts: { text: string }[] }[]; generationConfig: Record<string, unknown> };
/** The JSON data block the features put on the last line of the prompt. */
const payloadOf = (init: Init) => JSON.parse(bodyOf(init).contents[0].parts[0].text.split("\n").at(-1)!);

let app: App;
let agent: typeof import("@/lib/ai/order-agent");
let fetchMock: ReturnType<typeof vi.fn>;

async function setup(env: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-ai-"));
  app = await freshApp({ USERS_FILE: path.join(dir, "users.json"), GEMINI_API_KEY: KEY, AI_RETRY_BASE_MS: "1", ...env });
  agent = await import("@/lib/ai/order-agent");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "info").mockImplementation(() => {});
}

/** Replace the seeded orders with a controlled queue. */
function onlyOrders(build: () => void) {
  app.dbm.writeDB((db) => void (db.orders = []));
  build();
}

/** An order with a buyer identity that must never reach the model. */
function sensitiveOrder(status: "unpaid" | "to_process" = "to_process", qty = 1) {
  const id = addOrder(app, [{ sku: SKU, qty }]);
  app.dbm.writeDB((db) => {
    const o = db.orders.find((x) => x.id === id)!;
    Object.assign(o, { buyerName: "Siti Rahayu Wulandari", buyerPhone: "081234567890", buyerAddress: "Jl. Melati No. 7 RT 03", buyerCity: "Bandung" });
  });
  if (status === "to_process") app.erp.changeOrderStatus([id], "to_process");
  return id;
}

/** fetch mock answering every agent request with `decide(order)` per order. */
function agentReplies(decide: (o: { orderId: string; status: string }) => string, extra: Record<string, unknown> = {}) {
  fetchMock.mockImplementation(async (_url: string, init: Init) => {
    const p = payloadOf(init);
    return reply({ summary: "Ringkasan", riskAlert: "", actions: p.orders.map((o: { orderId: string; status: string }) => ({ orderId: o.orderId, decision: decide(o), reason: "alasan", priority: "HIGH" })), ...extra });
  });
}

beforeEach(async () => {
  await setup();
});

describe("Gemini request building", () => {
  it("sends minimal masked order fields, structured output config and the key only in the header", async () => {
    let id = "";
    onlyOrders(() => (id = sensitiveOrder()));
    app.dbm.writeDB((db) => void (db.stores[0].accessToken = "SECRET-ACCESS-TOKEN"));
    agentReplies(() => "ARRANGE_SHIPMENT");
    await agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, Init];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(init.method).toBe("POST");
    expect(init.headers!["x-goog-api-key"]).toBe(KEY);
    expect(url).not.toContain(KEY);
    const raw = init.body!;
    for (const secret of ["Siti", "Rahayu", "081234567890", "Melati", "SECRET-ACCESS-TOKEN", KEY]) expect(raw).not.toContain(secret);
    const body = bodyOf(init);
    expect(body.generationConfig).toMatchObject({ responseMimeType: "application/json", temperature: 0.2 });
    expect(body.generationConfig.responseSchema).toMatchObject({ type: "OBJECT", required: ["summary", "actions"] });
    const p = payloadOf(init);
    expect(p.orders).toHaveLength(1);
    expect(p.orders[0]).toMatchObject({ orderId: id, buyerCity: "Bandung", status: "TO_PROCESS" });
    expect(Object.keys(p.orders[0]).sort()).toEqual(["ageHours", "buyerCity", "channel", "courier", "hasTrackingNo", "items", "manual", "orderId", "orderNo", "status", "stockReserved", "warehouseId"]);
    expect(Object.keys(p.orders[0].items[0]).sort()).toEqual(["freeStock", "qty", "sku"]);
    expect(p.warehouses[0]).toEqual({ id: "wh_jkt", name: "Gudang Utama", city: "Jakarta" });
  });

  it("caps candidates at 15, oldest first, and only adds unpaid / ready orders when asked", () => {
    const db = app.db();
    const all = agent.agentCandidates(db, { includeUnpaid: true, includeReady: true });
    expect(all.length).toBeLessThanOrEqual(agent.MAX_CANDIDATES);
    expect([...all].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((o) => o.id)).toEqual(all.map((o) => o.id));
    expect(agent.agentCandidates(db, { includeUnpaid: false, includeReady: false }).every((o) => o.status === "to_process")).toBe(true);
  });

  it("uses GEMINI_MODEL_FAST when set and ignores a model name that is not a model id", async () => {
    const { modelFor } = await import("@/lib/ai/config");
    vi.stubEnv("GEMINI_MODEL_FAST", "gemini-custom-1");
    expect(modelFor("fast")).toBe("gemini-custom-1");
    vi.stubEnv("GEMINI_MODEL_FAST", "../../evil?x=1");
    expect(modelFor("fast")).toBe("gemini-3.5-flash-lite");
    expect(modelFor("balanced")).toBe("gemini-3.8-flash");
  });

  it("masks listing and SEO inputs to catalog fields only", async () => {
    const { buildMappingInput } = await import("@/lib/ai/sku-mapping");
    const { buildSeoInput } = await import("@/lib/ai/seo");
    app.dbm.writeDB((db) => void (db.stores[0].accessToken = "SECRET-ACCESS-TOKEN"));
    const m = JSON.stringify(buildMappingInput(app.db()));
    const s = JSON.stringify(buildSeoInput(app.db(), SKU, "bahan kanvas"));
    for (const t of [m, s]) {
      expect(t).not.toContain("SECRET-ACCESS-TOKEN");
      expect(t).not.toMatch(/buyer|cost/i);
    }
  });
});

describe("Gemini client", () => {
  it("retries 429 and 5xx at most twice, then reports an Indonesian error", async () => {
    const { generateJson, AiError } = await import("@/lib/ai/gemini");
    const { str, obj } = await import("@/lib/ai/schema");
    const req = { feature: "t", system: "s", prompt: "p", schema: obj({ a: str() }), temperature: 0, maxOutputTokens: 10, mock: () => ({ a: "x" }) };
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 429 })).mockResolvedValueOnce(reply({ a: "ok" }));
    expect((await generateJson(req)).value).toEqual({ a: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => new Response("{}", { status: 503 }));
    const err = await generateJson(req).catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.message).toMatch(/HTTP 503/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("times out, and rejects non-JSON or off-schema replies", async () => {
    const { generateJson, geminiConfig } = await import("@/lib/ai/gemini");
    const { str, obj } = await import("@/lib/ai/schema");
    const req = { feature: "t", system: "s", prompt: "p", schema: obj({ a: str() }), temperature: 0, maxOutputTokens: 10, mock: () => ({}) };
    geminiConfig.timeoutMs = 20;
    fetchMock.mockImplementation((_u: string, init: Init) => new Promise((_, rej) => init.signal!.addEventListener("abort", () => rej(new Error("aborted")))));
    await expect(generateJson(req)).rejects.toMatchObject({ code: "timeout" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    geminiConfig.timeoutMs = 45_000;

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(reply("not json {"));
    await expect(generateJson(req)).rejects.toMatchObject({ code: "invalid_response" });
    fetchMock.mockResolvedValueOnce(reply({ a: 5 }));
    await expect(generateJson(req)).rejects.toMatchObject({ code: "invalid_response" });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "API key not valid" } }), { status: 400 }));
    await expect(generateJson(req)).rejects.toMatchObject({ code: "auth" });
  });
});

describe("plan validation and HOLD fallback", () => {
  it("unknown, missing, mismatched and invalid decisions become HOLD; unknown ids are ignored", async () => {
    const db = app.db();
    const [a, b, c, d] = db.orders.filter((o) => o.status === "to_process");
    const r = agent.sanitizePlan(
      {
        summary: "ok",
        actions: [
          { orderId: a.id, decision: "ARRANGE_SHIPMENT", reason: "siap", priority: "HIGH" },
          { orderId: a.id, decision: "HOLD", reason: "duplikat", priority: "LOW" },
          { orderId: b.id, decision: "SHIP_NOW", reason: "x", priority: "URGENT" },
          { orderId: c.id, decision: "CONFIRM_PAYMENT", reason: "x", priority: "NORMAL" },
          { orderId: "od_not_in_queue", decision: "ARRANGE_SHIPMENT", reason: "x", priority: "HIGH" },
        ],
      },
      [a, b, c, d],
    );
    expect(r.actions.map((x) => x.decision)).toEqual(["ARRANGE_SHIPMENT", "HOLD", "HOLD", "HOLD"]);
    expect(r.actions[1]).toMatchObject({ priority: "NORMAL", reason: expect.stringMatching(/tidak dikenal/) });
    expect(r.actions[2].reason).toMatch(/tidak cocok dengan status/);
    expect(r.actions[3].reason).toMatch(/Tidak dinilai/);
    expect(r.actions.some((x) => x.orderId === "od_not_in_queue")).toBe(false);
  });

  it("an unusable reply still gives a plan, with every order on HOLD", async () => {
    fetchMock.mockImplementation(async () => reply({ summary: "x", actions: "bukan daftar" }));
    const plan = await agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner");
    expect(plan.fallback).toBe(true);
    expect(plan.actions.length).toBeGreaterThan(0);
    expect(plan.actions.every((x) => x.decision === "HOLD")).toBe(true);
    const { readAi } = await import("@/lib/ai/store");
    expect(readAi(app.db()).plans![0].id).toBe(plan.id);
  });
});

describe("approval and execution", () => {
  const owner = { name: "Bu Owner", role: "owner" as const };

  it("runs approved actions through the ERP, with audit log and order note", async () => {
    let id = "";
    onlyOrders(() => (id = sensitiveOrder()));
    agentReplies(() => "ARRANGE_SHIPMENT");
    const plan = await agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Bu Owner");
    expect(orderOf(app.db(), id).status).toBe("to_process");
    const r = await agent.executeAgentPlan(plan.id, [id], owner);
    expect(r).toEqual([expect.objectContaining({ orderId: id, ok: true })]);
    const o = orderOf(app.db(), id);
    expect(o.status).toBe("ready_to_ship");
    expect(o.trackingNo).toBeTruthy();
    expect(o.notes!.at(-1)!.text).toBe("Atur pengiriman dijalankan oleh Bu Owner atas usulan AI");
    const { readAi } = await import("@/lib/ai/store");
    const ai = readAi(app.db());
    expect(ai.audit![0]).toMatchObject({ feature: "agent", by: "Bu Owner", ok: true, planId: plan.id, at: expect.any(String) });
    expect(ai.plans![0].actions[0].execution).toMatchObject({ ok: true, by: "Bu Owner" });
    // Running it again does nothing.
    expect((await agent.executeAgentPlan(plan.id, [id], owner))[0]).toMatchObject({ ok: false, message: expect.stringMatching(/Sudah dijalankan/) });
  });

  it("refuses a stale status (order changed after the plan)", async () => {
    let id = "";
    onlyOrders(() => (id = sensitiveOrder()));
    agentReplies(() => "ARRANGE_SHIPMENT");
    const plan = await agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner");
    await app.erp.processOrders([id]);
    await app.erp.changeOrderStatus([id], "shipped");
    const [r] = await agent.executeAgentPlan(plan.id, [id], owner);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/Status sekarang "Dalam Pengiriman"/) });
    expect(orderOf(app.db(), id).status).toBe("shipped");
  });

  it("refuses when stock is no longer enough", async () => {
    let id = "";
    onlyOrders(() => (id = sensitiveOrder("unpaid", 5)));
    agentReplies((o) => (o.status === "UNPAID" ? "CONFIRM_PAYMENT" : "HOLD"));
    const plan = await agent.createAgentPlan({ includeUnpaid: true, includeReady: false }, "Owner");
    expect(plan.actions[0].decision).toBe("CONFIRM_PAYMENT");
    // Stock drops to 3 free units in the order's warehouse after the plan was made.
    app.dbm.writeDB((db) => {
      const r = db.stock.find((s) => s.sku === SKU && s.warehouseId === "wh_jkt")!;
      r.onHand = r.reserved + 3;
    });
    const before = JSON.stringify(app.db().stock);
    const [r] = await agent.executeAgentPlan(plan.id, [id], owner);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/Stok TAS-TOTE-CNV tidak cukup \(tersedia 3, perlu 5\)/) });
    expect(orderOf(app.db(), id).status).toBe("unpaid");
    expect(JSON.stringify(app.db().stock)).toBe(before);
  });

  it("refuses without the order processing permission and for unknown or expired plans", async () => {
    let id = "";
    onlyOrders(() => (id = sensitiveOrder()));
    agentReplies(() => "ARRANGE_SHIPMENT");
    const plan = await agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner");
    await expect(agent.executeAgentPlan(plan.id, [id], { name: "CS", role: "cs" })).rejects.toThrow(/Akses ditolak/);
    await expect(agent.executeAgentPlan("aip_nope", [id], owner)).rejects.toThrow(/tidak ditemukan/);
    await expect(agent.executeAgentPlan(plan.id, [id], owner, Date.now() + 25 * 3600 * 1000)).rejects.toThrow(/24 jam/);
    expect(orderOf(app.db(), id).status).toBe("to_process");
  });

  it("HOLD and decisions taken from the request are never executed", async () => {
    let id = "";
    onlyOrders(() => (id = sensitiveOrder()));
    agentReplies(() => "HOLD");
    const plan = await agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner");
    const [r] = await agent.executeAgentPlan(plan.id, [id], owner);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/tahan/) });
    expect(orderOf(app.db(), id).status).toBe("to_process");
  });
});

describe("the AI never cancels orders or changes prices", () => {
  it("has no cancel or price decision in the schema or prompt rules", () => {
    const schema = JSON.stringify(agent.AGENT_SCHEMA);
    expect(schema).not.toMatch(/CANCEL|PRICE|HARGA/i);
    expect(Object.keys(agent.EXECUTABLE)).toEqual(["CONFIRM_PAYMENT", "ARRANGE_SHIPMENT", "HAND_TO_COURIER"]);
    expect(Object.values(agent.EXECUTABLE).map((e) => e.to)).not.toContain("cancelled");
  });

  it("a CANCEL reply becomes HOLD, and a CANCEL planted in a stored plan is refused", async () => {
    let id = "";
    onlyOrders(() => (id = sensitiveOrder()));
    agentReplies(() => "CANCEL");
    const plan = await agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner");
    expect(plan.actions[0].decision).toBe("HOLD");
    const priceBefore = app.db().products.find((p) => p.sku === SKU)!.price;
    // Tampered storage: the executor still has no way to cancel.
    app.dbm.writeDB((db) => void ((db.ai!.plans![0].actions[0] as { decision: string }).decision = "CANCEL"));
    expect(agent.checkAction(app.db(), { orderId: id, decision: "CANCEL" as never, statusAtPlan: "to_process" })).toMatch(/tidak boleh/);
    const [r] = await agent.executeAgentPlan(plan.id, [id], { name: "Owner", role: "owner" });
    expect(r.ok).toBe(false);
    expect(orderOf(app.db(), id).status).toBe("to_process");
    expect(app.db().products.find((p) => p.sku === SKU)!.price).toBe(priceBefore);
  });
});

describe("cost controls", () => {
  it("limits AI calls per business per hour and logs usage counts without prompt content", async () => {
    await setup({ AI_CALLS_PER_HOUR: "2" });
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    agentReplies(() => "HOLD");
    await agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner");
    await agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner");
    await expect(agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner")).rejects.toThrow(/Batas 2 permintaan AI per jam/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const { readAi } = await import("@/lib/ai/store");
    const day = Object.values(readAi(app.db()).usage!)[0];
    expect(day.agent).toMatchObject({ calls: 2, errors: 0, inputTokens: 240, outputTokens: 80 });
    const lines = log.mock.calls.map((c) => String(c[0]));
    expect(lines.some((l) => /^\[ai\] tenant=t1 feature=agent .*ok=1/.test(l))).toBe(true);
    expect(lines.join("\n")).not.toMatch(/Ringkasan|TAS-TOTE|orderId/);

    // Another business has its own allowance.
    const { withTenant } = await import("@/lib/tenant");
    await withTenant("demo", () => agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Demo"));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("without a key: a clear disabled state, no request, no quota used", async () => {
    await setup({ GEMINI_API_KEY: "" });
    const { aiStatus } = await import("@/lib/ai/config");
    expect(aiStatus()).toEqual({ enabled: false, mock: false, message: "AI belum diaktifkan (GEMINI_API_KEY)" });
    await expect(agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner")).rejects.toThrow("AI belum diaktifkan (GEMINI_API_KEY)");
    const { aiQuotaUsed } = await import("@/lib/ai/run");
    expect((await aiQuotaUsed("t1")).used).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    // The deterministic forecast still works without AI.
    const { forecastRows } = await import("@/lib/ai/forecast");
    expect(forecastRows(app.db()).length).toBeGreaterThan(0);
  });

  it("AI_MOCK cannot be switched on in a production build", async () => {
    const { aiMockEnabled } = await import("@/lib/ai/config");
    vi.stubEnv("AI_MOCK", "1");
    expect(aiMockEnabled()).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(aiMockEnabled()).toBe(false);
  });
});

describe("tenant isolation", () => {
  it("plans, audit and executions stay in their own business", async () => {
    const { withTenant, setFallbackTenantForTests } = await import("@/lib/tenant");
    const { readAi } = await import("@/lib/ai/store");
    agentReplies(() => "ARRANGE_SHIPMENT");
    setFallbackTenantForTests(null);
    try {
      const plan = await withTenant("t1", () => agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "Owner A"));
      expect(withTenant("demo", () => readAi(app.dbm.readDB()).plans ?? [])).toHaveLength(0);
      const demoStatusBefore = withTenant("demo", () => JSON.stringify(app.dbm.readDB().orders.map((o) => o.status)));
      await expect(withTenant("demo", () => agent.executeAgentPlan(plan.id, [plan.actions[0].orderId], { name: "B", role: "owner" }))).rejects.toThrow(/tidak ditemukan/);
      expect(withTenant("demo", () => JSON.stringify(app.dbm.readDB().orders.map((o) => o.status)))).toBe(demoStatusBefore);
      // Without a tenant context nothing is read at all.
      await expect(agent.createAgentPlan({ includeUnpaid: false, includeReady: false }, "X")).rejects.toThrow(/konteks tenant/);
    } finally {
      setFallbackTenantForTests("t1");
    }
  });
});

describe("SKU mapping", () => {
  it("keeps only known unmapped listings and existing SKUs; accepting re-checks and uses mapListing", async () => {
    const mapping = await import("@/lib/ai/sku-mapping");
    const unmapped = app.db().listings.filter((l) => !l.sku && l.status === "active");
    expect(unmapped.length).toBeGreaterThan(0);
    fetchMock.mockImplementation(async () =>
      reply({
        summary: "ok",
        suggestions: [
          { listingId: unmapped[0].id, suggestedSku: "kmj-oxf-pth-m", matchType: "EXACT_MATCH", confidencePct: 140, reason: "judul sama" },
          { listingId: unmapped[0].id, suggestedSku: "KAO-BSC-HTM-L", matchType: "EXACT_MATCH", confidencePct: 90, reason: "duplikat" },
          { listingId: "lst_unknown", suggestedSku: "KMJ-OXF-PTH-M", matchType: "EXACT_MATCH", confidencePct: 90, reason: "x" },
          ...(unmapped[1] ? [{ listingId: unmapped[1].id, suggestedSku: "SKU-YANG-TIDAK-ADA", matchType: "EXACT_MATCH", confidencePct: 90, reason: "x" }] : []),
        ],
      }),
    );
    const run = await mapping.createMappingRun("Owner");
    expect(run.items).toEqual([expect.objectContaining({ listingId: unmapped[0].id, sku: "KMJ-OXF-PTH-M", confidence: 100, status: "pending" })]);
    const r = await mapping.decideMappings(run.id, [unmapped[0].id], true, "Owner");
    expect(r).toEqual({ done: 1, skipped: [] });
    expect(app.db().listings.find((l) => l.id === unmapped[0].id)!.sku).toBe("KMJ-OXF-PTH-M");
    const { readAi } = await import("@/lib/ai/store");
    expect(readAi(app.db()).mapping!.items[0]).toMatchObject({ status: "accepted", decidedBy: "Owner" });
    expect(readAi(app.db()).audit![0]).toMatchObject({ feature: "mapping", ok: true });
  });
});

describe("deterministic forecast math", () => {
  it("computes rate, days to stockout and the reorder quantity from sales", async () => {
    const { forecastRows, roundUp5, adjustBounds, sanitizeForecast } = await import("@/lib/ai/forecast");
    const now = Date.parse("2026-11-26T12:00:00Z");
    app.dbm.writeDB((db) => {
      db.orders = [];
      db.purchaseOrders = [];
      for (const s of db.stock) if (s.sku === SKU) Object.assign(s, { onHand: s.warehouseId === "wh_jkt" ? 20 : 0, reserved: 0 });
      // 2 units/day for the last 7 days, plus 16 units in the 23 days before: sold7 = 14, sold30 = 30.
      const mk = (daysAgo: number, qty: number, i: number) => ({ ...structuredClone(db.orders[0] ?? {}), id: `od_f${i}`, storeId: "st_shopee_1", externalOrderId: `F${i}`, createdAt: new Date(now - daysAgo * 86400000 - 3600000).toISOString(), buyerName: "x", buyerCity: "x", items: [{ listingId: "", sku: SKU, name: SKU, qty, price: 1 }], subtotal: 1, shippingFee: 0, platformFee: 0, total: 1, status: "completed" as const, courier: "JNE", trackingNo: null, warehouseId: "wh_jkt", stockReserved: false, stockDeducted: true });
      let i = 0;
      for (let d = 0; d < 7; d++) db.orders.push(mk(d, 2, i++));
      for (let d = 7; d < 15; d++) db.orders.push(mk(d, 2, i++));
    });
    const row = forecastRows(app.db(), { now }).find((r) => r.sku === SKU)!;
    const lead = row.leadTimeDays;
    expect(row).toMatchObject({ sold7: 14, sold30: 30, available: 20, incoming: 0 });
    expect(row.rate).toBe(1.5); // (14/7 + 30/30) / 2
    expect(row.daysUntilStockout).toBe(13); // floor(20 / 1.5)
    expect(row.reorderPoint).toBe(Math.ceil(1.5 * (lead + 3)));
    const target = Math.ceil(1.5 * (lead + 3 + 30));
    expect(row.reorderQty).toBe(20 <= row.reorderPoint ? roundUp5(target - 20) : 0);
    expect(row.trend).toBe("naik");
    expect(row.series).toHaveLength(14);
    expect(row.series.slice(-7)).toEqual([2, 2, 2, 2, 2, 2, 2]);

    expect(roundUp5(0)).toBe(0);
    expect(roundUp5(21)).toBe(25);
    expect(adjustBounds({ reorderQty: 40, rate: 2 })).toEqual({ min: 20, max: 60 });
    // The model cannot push the quantity outside ±50 %, or touch unknown SKUs.
    const s = sanitizeForecast({ headline: "h", summary: "s", actionSteps: ["a"], items: [{ sku: SKU, adjustedQty: 10_000, note: "n", confidence: "YAKIN" }, { sku: "NOPE", adjustedQty: 5, note: "", confidence: "TINGGI" }] }, [{ ...row, reorderQty: 40 }]);
    expect(s.items).toEqual([{ sku: SKU, baseQty: 40, adjustedQty: 60, note: "n", confidence: "RENDAH" }]);
  });
});

describe("insights and SEO", () => {
  it("insights send aggregates only and are cached per day", async () => {
    const service = await import("@/lib/ai/service");
    const { insightAggregates } = await import("@/lib/ai/insights");
    const agg = insightAggregates(app.db(), "30");
    expect(JSON.stringify(agg.payload)).not.toMatch(/buyer|od_|"items"/i);
    fetchMock.mockImplementation(async () => reply({ headline: "Naik", summary: "s", trends: ["t"], bestStores: ["a"], bestSkus: ["b"], anomalies: [], recommendations: ["r"] }));
    const a = await service.getOrCreateInsight("30", "Owner");
    const b = await service.getOrCreateInsight("30", "Owner");
    expect(a.cached).toBe(false);
    expect(b.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a.run.figures.orders).toBe(agg.figures.orders);
  });

  it("SEO titles fit each channel's limit; applying changes only the local listing title", async () => {
    const service = await import("@/lib/ai/service");
    const { SEO_TITLE_LIMIT } = await import("@/lib/ai/seo");
    const long = "Tas Tote Kanvas Premium Tebal Anti Air Muat Laptop 14 Inci Cocok Kuliah Kerja Hangout Unisex Warna Natural Original Garansi Resmi";
    fetchMock.mockImplementation(async () => reply({ channels: ["shopee", "tokopedia", "tiktok"].map((c) => ({ channel: c, title: long, description: "d", keywords: ["tas"] })), rationale: "r" }));
    const run = await service.createSeoRun(SKU, "", "Owner");
    for (const c of run.channels) expect(c.title.length).toBeLessThanOrEqual(SEO_TITLE_LIMIT[c.channel]);
    expect(run.channels.find((c) => c.channel === "tokopedia")!.trimmed).toBe(true);
    const shopeeListing = app.db().listings.find((l) => l.sku === SKU && l.storeId === "st_shopee_1")!;
    expect(shopeeListing).toBeTruthy();
    const priceBefore = shopeeListing.price;
    expect(service.applySeoTitle(run.id, "shopee", "Owner")).toBeGreaterThan(0);
    const after = app.db().listings.find((l) => l.id === shopeeListing.id)!;
    expect(after.title).toBe(run.channels.find((c) => c.channel === "shopee")!.title);
    expect(after.price).toBe(priceBefore);
    // No marketplace call was made: the only fetch was the model.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("server actions", () => {
  async function signIn(role: "owner" | "gudang" | "cs") {
    const { encrypt } = await import("@/lib/auth/session");
    const usersFile = process.env.USERS_FILE!;
    fs.writeFileSync(usersFile, JSON.stringify([{ id: `u_${role}`, email: `${role}@toko.id`, name: role, role, passwordHash: "x", createdAt: "2026-01-01" }]));
    jar.store.set("session", await encrypt({ userId: `u_${role}`, email: `${role}@toko.id`, name: role, role }));
  }
  const form = (e: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(e)) f.append(k, v);
    return f;
  };

  it("Gudang and CS cannot use AI (cost and permission); Owner can", async () => {
    const actions = await import("@/app/ai-actions");
    agentReplies(() => "HOLD");
    for (const role of ["gudang", "cs"] as const) {
      await signIn(role);
      expect(await actions.analyzeQueueAction(null, form({}))).toMatchObject({ ok: false, message: expect.stringMatching(/Akses ditolak/) });
    }
    expect(fetchMock).not.toHaveBeenCalled();
    await signIn("owner");
    expect(await actions.analyzeQueueAction(null, form({}))).toMatchObject({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
