import "server-only";
import { can, type Role } from "../auth/roles";
import { newId, readDB, writeDB } from "../db";
import * as erp from "../erp";
import { STATUS_LABEL } from "../format";
import { isManual, orderChannel } from "../fulfilment/common";
import { markManualPaid } from "../fulfilment/orders";
import { bundleOf, bundleStock, mergeLines, physicalLines } from "../inventory/bundles";
import { MARKETPLACE_MODE } from "../marketplaces";
import { loadSnapshot, mutate } from "../store/snapshot";
import type { DB, Order, OrderStatus } from "../types";
import { cleanText } from "./schema";
import { arr, obj, str, type Schema } from "./schema";
import { AI_LIMITS, addAudit, aiOf, pushCapped, readAi } from "./store";
import { AGENT_DECISIONS, AGENT_PRIORITIES, type AgentAction, type AgentDecision, type AgentPlan, type AgentPriority } from "./types";
import { AiError } from "./gemini";
import { callAi } from "./run";

// Order agent, "propose first, owner approves" (Android: OrderAgentService.kt).
// The model only proposes. Nothing runs until a user selects actions and presses "Jalankan yang dipilih";
// then every action is checked again against the current data and runs through the existing ERP functions.
// The AI can never cancel an order or change a price: those decisions do not exist in the schema, and the
// executor below only knows the three forward transitions.

export const MAX_CANDIDATES = 15;
/** A plan older than this must be made again before it can run. */
export const PLAN_TTL_MS = 24 * 3600 * 1000;

export type AgentOptions = { includeUnpaid: boolean; includeReady: boolean };

/** The status a decision needs, and the status it leads to. HOLD and everything else run nothing. */
export const EXECUTABLE: Record<Exclude<AgentDecision, "HOLD">, { from: OrderStatus; to: OrderStatus; label: string }> = {
  CONFIRM_PAYMENT: { from: "unpaid", to: "to_process", label: "Konfirmasi pembayaran" },
  ARRANGE_SHIPMENT: { from: "to_process", to: "ready_to_ship", label: "Atur pengiriman" },
  HAND_TO_COURIER: { from: "ready_to_ship", to: "shipped", label: "Serahkan ke kurir" },
};

export const DECISION_LABEL: Record<AgentDecision, string> = {
  CONFIRM_PAYMENT: "Konfirmasi bayar",
  ARRANGE_SHIPMENT: "Atur pengiriman",
  HAND_TO_COURIER: "Serahkan ke kurir",
  HOLD: "Tahan",
};

export const isExecutable = (d: string): d is keyof typeof EXECUTABLE => Object.hasOwn(EXECUTABLE, d);

export function agentCandidates(db: DB, opts: AgentOptions): Order[] {
  const statuses = new Set<OrderStatus>(["to_process"]);
  if (opts.includeUnpaid) statuses.add("unpaid");
  if (opts.includeReady) statuses.add("ready_to_ship");
  return db.orders
    .filter((o) => statuses.has(o.status))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, MAX_CANDIDATES);
}

/** Free stock (on hand minus reserved) of a SKU in one warehouse; bundles by their components. */
function freeIn(db: DB, sku: string, warehouseId: string) {
  const b = bundleOf(db, sku);
  if (b) return bundleStock(db, b, warehouseId).available;
  const r = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
  return r ? Math.max(0, r.onHand - r.reserved) : 0;
}

/**
 * What the model sees per order: internal id, order number, status, channel, courier, warehouse, buyer
 * city (no name, phone or address), payment state, whether a tracking number exists, and per item the
 * SKU, quantity and free stock. No tokens, prices, notes or buyer identity.
 */
export function buildAgentInput(db: DB, opts: AgentOptions, now = Date.now()) {
  const candidates = agentCandidates(db, opts);
  const orders = candidates.map((o) => ({
    orderId: o.id,
    orderNo: o.externalOrderId,
    status: o.status.toUpperCase(),
    channel: orderChannel(db, o) ?? "manual",
    manual: isManual(o),
    courier: o.courier,
    warehouseId: o.warehouseId,
    buyerCity: o.buyerCity,
    ageHours: Math.max(0, Math.round((now - Date.parse(o.createdAt)) / 3600000)),
    stockReserved: o.stockReserved,
    hasTrackingNo: !!o.trackingNo,
    ...(isManual(o) && o.paymentStatus ? { payment: o.paymentStatus } : {}),
    items: o.items.map((i) => (i.sku ? { sku: i.sku, qty: i.qty, freeStock: freeIn(db, i.sku, o.warehouseId) } : { sku: null, qty: i.qty, unmapped: true })),
  }));
  const warehouses = db.warehouses.map((w) => ({ id: w.id, name: w.name, city: w.city }));
  return { candidates, payload: { lowStockThreshold: db.settings.lowStockThreshold, mode: MARKETPLACE_MODE, warehouses, orders } };
}

export const AGENT_SCHEMA: Schema = obj(
  {
    summary: str("Ringkasan singkat Bahasa Indonesia (1-2 kalimat) tentang hasil analisis antrean pesanan."),
    riskAlert: str("Peringatan risiko stok atau operasional jika ada, atau string kosong.", { nullable: true }),
    actions: arr(
      obj({
        orderId: str("ID internal pesanan persis seperti pada input."),
        decision: str("Keputusan aksi untuk pesanan tersebut.", { enum: [...AGENT_DECISIONS] }),
        reason: str("Alasan singkat Bahasa Indonesia mengapa aksi atau penahanan dipilih."),
        priority: str("Prioritas pemrosesan pesanan.", { enum: [...AGENT_PRIORITIES] }),
      }),
      "Daftar keputusan per pesanan kandidat.",
    ),
  },
  ["riskAlert"],
);

export const AGENT_SYSTEM =
  "Anda AI Agent ERP Drack Omni untuk seller Shopee, TikTok Shop dan Tokopedia di Indonesia. Anda hanya mengusulkan; manusia yang menyetujui. Jawab hanya dalam JSON sesuai skema, Bahasa Indonesia.";

export function buildAgentPrompt(payload: ReturnType<typeof buildAgentInput>["payload"], opts: AgentOptions) {
  return [
    "Tentukan aksi per pesanan (alasan maks 12 kata, Bahasa Indonesia):",
    "- TO_PROCESS: ARRANGE_SHIPMENT jika semua item ter-mapping & freeStock tidak negatif; HOLD jika ada item unmapped, stok meragukan, atau perlu konfirmasi.",
    opts.includeUnpaid
      ? payload.mode === "live"
        ? "- UNPAID: CONFIRM_PAYMENT hanya untuk pesanan manual (manual=true) yang semua item ter-mapping & freeStock >= qty; pesanan marketplace UNPAID selalu HOLD (status bayar mengikuti marketplace)."
        : "- UNPAID: CONFIRM_PAYMENT jika semua item ter-mapping & freeStock >= qty; selain itu HOLD."
      : "- UNPAID: HOLD.",
    opts.includeReady ? "- READY_TO_SHIP: HAND_TO_COURIER jika hasTrackingNo=true; selain itu HOLD." : "- READY_TO_SHIP: HOLD.",
    "- Hanya empat keputusan yang ada: CONFIRM_PAYMENT, ARRANGE_SHIPMENT, HAND_TO_COURIER, HOLD. Tidak ada pembatalan pesanan dan tidak ada perubahan harga.",
    "- Prioritas HIGH untuk pesanan tertua (ageHours besar) atau kurir instan; LOW bila tidak mendesak.",
    `Gunakan orderId persis. Stok menipis <= ${payload.lowStockThreshold}. Data (${payload.orders.length} pesanan):`,
    JSON.stringify(payload),
  ].join("\n");
}

/**
 * Turn the model's reply into one action per candidate. Unknown order ids are ignored, duplicates keep the
 * first, missing orders, unknown decisions and decisions that do not fit the order's status become HOLD.
 */
export function sanitizePlan(raw: unknown, candidates: Order[]): { summary: string; riskAlert: string | null; actions: AgentAction[] } {
  const root = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const byId = new Map(candidates.map((o) => [o.id, o]));
  const seen = new Map<string, AgentAction>();
  for (const item of Array.isArray(root.actions) ? root.actions : []) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const id = typeof a.orderId === "string" ? a.orderId : "";
    const order = byId.get(id);
    if (!order || seen.has(id)) continue;
    const proposed = typeof a.decision === "string" ? a.decision.trim().toUpperCase() : "";
    let decision: AgentDecision = "HOLD";
    let reason = cleanText(a.reason, 160, "Dievaluasi oleh AI Agent");
    if (proposed === "HOLD") decision = "HOLD";
    else if (isExecutable(proposed)) {
      if (EXECUTABLE[proposed].from === order.status) decision = proposed;
      else reason = `Ditahan: usulan ${DECISION_LABEL[proposed].toLowerCase()} tidak cocok dengan status ${STATUS_LABEL[order.status]}`;
    } else {
      reason = `Ditahan: keputusan AI tidak dikenal (${cleanText(proposed, 30, "kosong")})`;
    }
    const priority = (AGENT_PRIORITIES as readonly string[]).includes(String(a.priority)) ? (a.priority as AgentPriority) : "NORMAL";
    seen.set(id, { orderId: id, externalOrderId: order.externalOrderId, decision, reason, priority, statusAtPlan: order.status });
  }
  const actions = candidates.map(
    (o) => seen.get(o.id) ?? { orderId: o.id, externalOrderId: o.externalOrderId, decision: "HOLD" as const, reason: "Tidak dinilai AI, ditahan", priority: "NORMAL" as const, statusAtPlan: o.status },
  );
  const risk = cleanText(root.riskAlert, 300);
  return { summary: cleanText(root.summary, 400, "Analisis antrean pesanan selesai."), riskAlert: risk && risk !== "null" ? risk : null, actions };
}

/** Canned reply for AI_MOCK (development): follows the prompt's rules from the input itself. */
function mockPlan(payload: ReturnType<typeof buildAgentInput>["payload"]) {
  const actions = payload.orders.map((o, i) => {
    const unmapped = o.items.some((it) => it.sku === null);
    const short = o.items.some((it) => (it.freeStock ?? 0) < 0);
    let decision: AgentDecision = "HOLD";
    let reason = "Perlu dicek manual";
    if (unmapped) reason = "Ada item belum di-mapping";
    else if (o.status === "TO_PROCESS" && !short) [decision, reason] = ["ARRANGE_SHIPMENT", "SKU lengkap dan stok cukup"];
    else if (o.status === "UNPAID" && o.items.every((it) => it.sku !== null && (it.freeStock ?? 0) >= it.qty) && (payload.mode !== "live" || o.manual)) [decision, reason] = ["CONFIRM_PAYMENT", "Stok cukup untuk dikonfirmasi"];
    else if (o.status === "READY_TO_SHIP" && o.hasTrackingNo) [decision, reason] = ["HAND_TO_COURIER", "Resi sudah ada, siap diserahkan"];
    return { orderId: o.orderId, decision, reason, priority: o.ageHours > 24 || i === 0 ? "HIGH" : "NORMAL" };
  });
  const holds = actions.filter((a) => a.decision === "HOLD").length;
  return {
    summary: `${actions.length - holds} dari ${actions.length} pesanan siap diproses; ${holds} ditahan untuk dicek.`,
    riskAlert: holds ? "Beberapa pesanan punya item belum di-mapping atau perlu dicek manual." : "",
    actions,
  };
}

/** Ask the model for a plan and store it (last AI_LIMITS.plans plans are kept). */
export async function createAgentPlan(opts: AgentOptions, actor: string): Promise<AgentPlan> {
  await loadSnapshot();
  const db = readDB();
  const { candidates, payload } = buildAgentInput(db, opts);
  const base = { id: newId("aip"), createdAt: new Date().toISOString(), createdBy: actor, options: opts };
  let plan: AgentPlan;
  if (!candidates.length) {
    plan = { ...base, model: "-", summary: "Tidak ada pesanan yang menunggu di antrean yang dipilih.", riskAlert: null, actions: [] };
  } else {
    try {
      const r = await callAi("agent", {
        system: AGENT_SYSTEM,
        prompt: buildAgentPrompt(payload, opts),
        schema: AGENT_SCHEMA,
        temperature: 0.2,
        maxOutputTokens: 1400,
        mock: () => mockPlan(payload),
      });
      plan = { ...base, model: r.model, ...sanitizePlan(r.value, candidates) };
    } catch (e) {
      // An unusable reply still yields a plan, with every order on HOLD: nothing can run from it.
      if (!(e instanceof AiError) || e.code !== "invalid_response") throw e;
      plan = { ...base, model: "-", fallback: true, ...sanitizePlan({}, candidates), riskAlert: `${e.message} Semua pesanan ditahan.`, summary: "Jawaban AI tidak bisa dipakai, semua pesanan ditahan." };
    }
  }
  await mutate(() => writeDB((d) => pushCapped((aiOf(d).plans ??= []), plan, AI_LIMITS.plans)));
  return plan;
}

/** Why an action cannot run on the current data, or null when it can. Pure: used before and inside execution. */
export function checkAction(db: DB, action: Pick<AgentAction, "orderId" | "decision" | "statusAtPlan">, mode: "demo" | "live" = MARKETPLACE_MODE): string | null {
  if (action.decision === "HOLD") return "Usulan AI: tahan. Tidak ada yang dijalankan.";
  if (!isExecutable(action.decision)) return "Aksi ini tidak boleh dijalankan oleh AI.";
  const rule = EXECUTABLE[action.decision];
  const o = db.orders.find((x) => x.id === action.orderId);
  if (!o) return "Pesanan tidak ditemukan.";
  if (o.status !== rule.from || o.status !== action.statusAtPlan) return `Status sekarang "${STATUS_LABEL[o.status]}", tidak lagi "${STATUS_LABEL[rule.from]}". Analisis ulang.`;
  if (o.items.some((i) => !i.sku)) return "Ada item yang belum di-mapping ke master SKU.";
  if (action.decision === "CONFIRM_PAYMENT" && mode === "live" && !isManual(o)) return "Status bayar pesanan marketplace mengikuti marketplace.";
  for (const [sku, qty] of mergeLines(physicalLines(db, o.items))) {
    const r = db.stock.find((s) => s.sku === sku && s.warehouseId === o.warehouseId);
    const onHand = r?.onHand ?? 0;
    const free = onHand - (r?.reserved ?? 0);
    // Not paid yet: needs free stock. Paid: its own reservation is in `reserved`, so the goods must be on hand.
    if (action.decision === "CONFIRM_PAYMENT" ? free < qty : onHand < qty) {
      return `Stok ${sku} tidak cukup (${action.decision === "CONFIRM_PAYMENT" ? "tersedia" : "fisik"} ${Math.max(0, action.decision === "CONFIRM_PAYMENT" ? free : onHand)}, perlu ${qty}).`;
    }
  }
  return null;
}

export type AgentRunResult = { orderId: string; externalOrderId: string; decision: AgentDecision; ok: boolean; message: string };

/** Run one approved action through the existing ERP functions; returns an error message or null. */
async function runAction(action: AgentAction): Promise<string | null> {
  const recheck = () => {
    const err = checkAction(readDB(), action);
    if (err) throw new Error(err);
  };
  switch (action.decision) {
    case "CONFIRM_PAYMENT": {
      const o = readDB().orders.find((x) => x.id === action.orderId)!;
      // Check and change in one mutation, so stock cannot be taken in between.
      await mutate(async () => {
        recheck();
        if (isManual(o)) await markManualPaid(o.id);
        else await erp.changeOrderStatus([o.id], "to_process");
      });
      return null;
    }
    case "ARRANGE_SHIPMENT": {
      recheck();
      // processOrders calls the marketplace outside mutate and re-checks the status before saving.
      const [r] = await erp.processOrders([action.orderId]);
      return r?.error ?? (r ? null : "Pesanan tidak lagi berstatus Perlu Diproses.");
    }
    case "HAND_TO_COURIER":
      await mutate(async () => {
        recheck();
        await erp.changeOrderStatus([action.orderId], "shipped");
      });
      return null;
    default:
      return "Aksi ini tidak boleh dijalankan oleh AI.";
  }
}

/**
 * Execute the selected actions of a stored plan after explicit approval. The decisions come from the stored
 * plan, never from the request; each one is checked again (permission, plan age, current status, mapping,
 * stock) right before it runs, and the result is written to the plan, the AI audit log and the order notes
 * ("dijalankan oleh X atas usulan AI").
 */
export async function executeAgentPlan(planId: string, orderIds: string[], actor: { name: string; role: Role }, now = Date.now()): Promise<AgentRunResult[]> {
  if (!can(actor.role, "orders.process")) throw new Error("Akses ditolak: peran Anda tidak boleh memproses pesanan.");
  const picked = [...new Set(orderIds)];
  if (!picked.length) throw new Error("Pilih minimal satu usulan.");
  await loadSnapshot();
  const plan = readAi(readDB()).plans?.find((p) => p.id === planId);
  if (!plan) throw new Error("Rencana AI tidak ditemukan. Analisis ulang antrean.");
  if (now - Date.parse(plan.createdAt) > PLAN_TTL_MS) throw new Error("Rencana ini sudah lebih dari 24 jam. Analisis ulang antrean.");

  const results: AgentRunResult[] = [];
  for (const id of picked) {
    const action = plan.actions.find((a) => a.orderId === id);
    if (!action) continue;
    const base = { orderId: id, externalOrderId: action.externalOrderId, decision: action.decision };
    if (action.execution?.ok) {
      results.push({ ...base, ok: false, message: "Sudah dijalankan sebelumnya." });
      continue;
    }
    let error = checkAction(readDB(), action);
    if (!error) {
      try {
        error = await runAction(action);
      } catch (e) {
        error = (e as Error).message;
      }
    }
    if (!error && isExecutable(action.decision)) {
      const after = readDB().orders.find((o) => o.id === id);
      if (after?.status !== EXECUTABLE[action.decision].to) error = "Status pesanan tidak berubah. Periksa log sinkron.";
    }
    results.push({ ...base, ok: !error, message: error ?? `${EXECUTABLE[action.decision as keyof typeof EXECUTABLE].label} berhasil.` });
  }

  const at = new Date().toISOString();
  await mutate(() =>
    writeDB((db) => {
      const p = aiOf(db).plans?.find((x) => x.id === planId);
      for (const r of results) {
        const a = p?.actions.find((x) => x.orderId === r.orderId);
        if (a && !a.execution?.ok) a.execution = { at, by: actor.name, ok: r.ok, message: r.message };
        const label = isExecutable(r.decision) ? EXECUTABLE[r.decision].label : DECISION_LABEL[r.decision];
        addAudit(db, { id: newId("aia"), at, by: actor.name, feature: "agent", action: label, target: r.externalOrderId, ok: r.ok, message: r.message, planId });
        const o = db.orders.find((x) => x.id === r.orderId);
        if (o && r.ok) (o.notes ??= []).push({ id: newId("note"), at, author: actor.name, text: `${label} dijalankan oleh ${actor.name} atas usulan AI` });
      }
    }),
  );
  return results;
}
