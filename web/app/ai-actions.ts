"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/actions";
import { assertPermission, inSessionTenant, type Access } from "@/lib/auth/access";
import { can, ROLE_LABEL, type Permission } from "@/lib/auth/roles";
import { isInsightPeriod } from "@/lib/ai/insights";
import { createAgentPlan, executeAgentPlan } from "@/lib/ai/order-agent";
import { aiErrorMessage } from "@/lib/ai/run";
import { applySeoTitle, createForecastRun, createSeoRun, getOrCreateInsight } from "@/lib/ai/service";
import { createMappingRun, decideMappings, DEFAULT_ACCEPT_THRESHOLD } from "@/lib/ai/sku-mapping";
import { readAi } from "@/lib/ai/store";
import { SEO_CHANNELS } from "@/lib/ai/seo";
import { readDB } from "@/lib/db";
import { loadSnapshot, mutate } from "@/lib/store/snapshot";
import type { Channel } from "@/lib/types";

// AI actions. Every one needs "ai.use" (Owner/Admin) plus the permission of what it touches.
// Model calls run outside mutate() (they take up to 45 s and must not repeat on a D1 retry); applying an
// approved suggestion goes through the existing ERP functions.

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const actorOf = (a: Access) => a.session.name || a.session.email;

async function aiAction(perm: Permission, fn: (access: Access) => Promise<string>, opts: { inMutation?: boolean } = {}): Promise<ActionResult> {
  try {
    const message = await inSessionTenant(async () => {
      const access = await assertPermission("ai.use");
      if (!can(access.role, perm)) throw new Error(`Akses ditolak: peran ${ROLE_LABEL[access.role]} tidak boleh melakukan aksi ini`);
      if (opts.inMutation) return mutate(() => fn(access));
      await loadSnapshot();
      return fn(access);
    });
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (e) {
    return { ok: false, message: aiErrorMessage(e) };
  }
}

export async function analyzeQueueAction(_: ActionResult, f: FormData) {
  return aiAction("orders.process", async (a) => {
    const plan = await createAgentPlan({ includeUnpaid: str(f, "unpaid") === "1", includeReady: str(f, "ready") === "1" }, actorOf(a));
    const ready = plan.actions.filter((x) => x.decision !== "HOLD").length;
    return plan.actions.length ? `Rencana AI siap: ${ready} usulan aksi, ${plan.actions.length - ready} ditahan. Periksa sebelum menjalankan.` : plan.summary;
  });
}

export async function executePlanAction(_: ActionResult, f: FormData) {
  return aiAction("orders.process", async (a) => {
    const results = await executeAgentPlan(str(f, "planId"), f.getAll("pick").map(String), { name: actorOf(a), role: a.role });
    const ok = results.filter((r) => r.ok).length;
    if (!results.length) throw new Error("Tidak ada usulan yang dipilih");
    const failed = results.filter((r) => !r.ok);
    if (!ok) throw new Error(`Tidak ada yang dijalankan. ${failed[0].externalOrderId}: ${failed[0].message}`);
    return `${ok} aksi dijalankan${failed.length ? `, ${failed.length} gagal (lihat kolom Hasil)` : ""}`;
  });
}

export async function suggestMappingAction() {
  return aiAction("products.edit", async (a) => {
    const run = await createMappingRun(actorOf(a));
    return run.items.length ? `${run.items.length} saran mapping siap ditinjau` : run.summary;
  });
}

export async function decideMappingAction(_: ActionResult, f: FormData) {
  return aiAction(
    "products.edit",
    async (a) => {
      const op = str(f, "op");
      const runId = str(f, "runId");
      let ids = f.getAll("ids").map(String);
      if (op === "accept_above") {
        const t = Number(str(f, "threshold") || DEFAULT_ACCEPT_THRESHOLD);
        if (!Number.isInteger(t) || t < 50 || t > 100) throw new Error("Ambang keyakinan harus 50 sampai 100");
        ids = (readAi(readDB()).mapping?.items ?? []).filter((i) => i.status === "pending" && i.confidence >= t).map((i) => i.listingId);
        if (!ids.length) throw new Error(`Tidak ada saran dengan keyakinan ${t}% atau lebih`);
      } else if (op !== "accept" && op !== "reject") throw new Error("Aksi tidak dikenal");
      if (!ids.length) throw new Error("Pilih minimal satu saran");
      const r = await decideMappings(runId, ids, op !== "reject", actorOf(a));
      if (op === "reject") return `${r.done + r.skipped.length} saran ditolak`;
      return `${r.done} mapping diterapkan${r.skipped.length ? `, ${r.skipped.length} dilewati: ${r.skipped[0]}` : ""}`;
    },
    { inMutation: true },
  );
}

export async function forecastAction() {
  return aiAction("inventory.adjust", async (a) => {
    const run = await createForecastRun(actorOf(a));
    return run.items.length ? `Ramalan AI siap untuk ${run.items.length} SKU` : run.headline;
  });
}

export async function insightAction(_: ActionResult, f: FormData) {
  return aiAction("reports.view", async (a) => {
    const period = str(f, "period");
    if (!isInsightPeriod(period)) throw new Error("Periode tidak valid");
    const { cached } = await getOrCreateInsight(period, actorOf(a), str(f, "refresh") === "1");
    return cached ? "Insight hari ini sudah ada (dari cache)" : "Insight AI dibuat";
  });
}

export async function seoAction(_: ActionResult, f: FormData) {
  return aiAction("products.view", async (a) => {
    const sku = str(f, "sku");
    if (!sku) throw new Error("Pilih produk");
    await createSeoRun(sku, str(f, "highlights"), actorOf(a));
    return "Saran judul & deskripsi siap. Salin yang cocok.";
  });
}

export async function applySeoTitleAction(_: ActionResult, f: FormData) {
  return aiAction(
    "products.edit",
    async (a) => {
      const channel = str(f, "channel") as Channel;
      if (!SEO_CHANNELS.includes(channel)) throw new Error("Channel tidak valid");
      const n = applySeoTitle(str(f, "runId"), channel, actorOf(a));
      return `Judul ${n} listing diubah di Drack Omni (tidak dikirim ke marketplace)`;
    },
    { inMutation: true },
  );
}
