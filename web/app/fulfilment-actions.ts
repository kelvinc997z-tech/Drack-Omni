"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertPermission, inSessionTenant } from "@/lib/auth/access";
import { can, type Permission } from "@/lib/auth/roles";
import type { Session } from "@/lib/auth/session";
import { TAG_COLORS } from "@/lib/fulfilment/common";
import * as orders from "@/lib/fulfilment/orders";
import { completePacking, lookupPackOrder, type PackOrder } from "@/lib/fulfilment/packing-server";
import type { PackCounts } from "@/lib/fulfilment/packing";
import * as returns from "@/lib/fulfilment/returns";
import * as waves from "@/lib/fulfilment/waves-server";
import type { ManualSalesChannel, PaymentStatus, ReturnCondition, TagColor } from "@/lib/types";
import { loadSnapshot, mutate } from "@/lib/store/snapshot";
import type { ActionResult } from "./actions";

// Same contract as app/actions.ts: every action verifies the session and the role permission before touching data.

type Result = NonNullable<ActionResult> & { href?: string };

type Out = string | { message: string; href?: string };

async function run(perm: Permission, fn: (s: Session, canOverride: boolean) => Promise<Out> | Out): Promise<Result> {
  try {
    const out = await inSessionTenant(() =>
      mutate(async () => {
        const { session: s, role } = await assertPermission(perm);
        return fn(s, can(role, "price.override"));
      }),
    );
    revalidatePath("/", "layout");
    return typeof out === "string" ? { ok: true, message: out } : { ok: true, ...out };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** Run, then navigate on success (redirect must be called outside the try/catch). */
async function runAndGo(perm: Permission, fn: (s: Session, canOverride: boolean) => Promise<Out> | Out): Promise<ActionResult> {
  const r = await run(perm, fn);
  if (r.ok && r.href) redirect(r.href);
  return r;
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function int(v: unknown, label: string) {
  const n = Number(v === "" || v === null || v === undefined ? NaN : v);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${label} tidak valid`);
  return n;
}

// ---- Manual orders --------------------------------------------------------

export async function createManualOrderAction(_: ActionResult, f: FormData) {
  return runAndGo("orders.process", async (s, canOverride) => {
    const skus = f.getAll("sku").map(String);
    const qtys = f.getAll("qty").map(String);
    const prices = f.getAll("price").map(String);
    const items = skus
      .map((sku, i) => ({ sku: sku.trim(), qty: qtys[i], price: prices[i] }))
      .filter((i) => i.sku)
      .map((i) => ({ sku: i.sku, qty: int(i.qty, `Jumlah ${i.sku}`), price: int(i.price, `Harga ${i.sku}`) }));
    const o = await orders.createManualOrder({
      buyerName: str(f, "buyerName"),
      buyerPhone: str(f, "buyerPhone"),
      buyerAddress: str(f, "buyerAddress"),
      buyerCity: str(f, "buyerCity"),
      salesChannel: str(f, "salesChannel") as ManualSalesChannel,
      warehouseId: str(f, "warehouseId"),
      courier: str(f, "courier"),
      shippingFee: int(str(f, "shippingFee") || "0", "Ongkir"),
      paymentStatus: str(f, "paymentStatus") as PaymentStatus,
      items,
      note: str(f, "note"),
      tags: f.getAll("tags").map(String),
      author: s.name || s.email,
      sales: { customerId: str(f, "customerId") || undefined, voucherCode: str(f, "voucherCode"), redeemPoints: Number(str(f, "redeemPoints") || "0"), allowOverride: canOverride },
    });
    return { message: `Pesanan ${o.externalOrderId} dibuat`, href: `/orders/${o.id}` };
  });
}

export async function markManualPaidAction(_: ActionResult, f: FormData) {
  return run("orders.process", async () => {
    await orders.markManualPaid(str(f, "id"));
    return "Pembayaran dicatat, stok dipesan dan pesanan masuk antrean proses";
  });
}

// ---- Notes & tags ---------------------------------------------------------

export async function addOrderNoteAction(_: ActionResult, f: FormData) {
  return run("orders.note", (s) => {
    orders.addOrderNote(str(f, "id"), str(f, "text"), s.name || s.email);
    return "Catatan ditambahkan";
  });
}

export async function deleteOrderNoteAction(_: ActionResult, f: FormData) {
  return run("orders.note", () => {
    orders.deleteOrderNote(str(f, "id"), str(f, "noteId"));
    return "Catatan dihapus";
  });
}

export async function toggleOrderTagAction(_: ActionResult, f: FormData) {
  return run("orders.note", () => (orders.toggleOrderTag(str(f, "id"), str(f, "tagId")) ? "Tag dipasang" : "Tag dilepas"));
}

export async function createTagAction(_: ActionResult, f: FormData) {
  return run("orders.process", () => {
    const color = str(f, "color") as TagColor;
    if (!TAG_COLORS.includes(color)) throw new Error("Warna tag tidak valid");
    const t = orders.createTag(str(f, "name"), color);
    const id = str(f, "id");
    if (id) orders.toggleOrderTag(id, t.id);
    return `Tag "${t.name}" dibuat`;
  });
}

export async function deleteTagAction(_: ActionResult, f: FormData) {
  return run("orders.process", () => {
    orders.deleteTag(str(f, "tagId"));
    return "Tag dihapus dari semua pesanan";
  });
}

// ---- Returns --------------------------------------------------------------

export async function createReturnAction(_: ActionResult, f: FormData) {
  return runAndGo("orders.note", () => {
    const lines = f.getAll("line").map((v) => {
      const index = int(v, "Baris");
      return { index, qty: int(str(f, `qty_${index}`) || "0", "Jumlah retur"), condition: str(f, `cond_${index}`) as ReturnCondition };
    });
    const r = returns.createReturn({ orderId: str(f, "orderId"), lines, reason: str(f, "reason"), note: str(f, "note"), refundAmount: int(str(f, "refundAmount") || "0", "Nominal refund") });
    return { message: `Retur ${r.number} diajukan`, href: `/returns/${r.id}` };
  });
}

export async function receiveReturnAction(_: ActionResult, f: FormData) {
  return run("returns.manage", async () => {
    const n = int(str(f, "count") || "0", "Jumlah barang");
    const conditions = Array.from({ length: n }, (_, k) => str(f, `cond_${k}`) as ReturnCondition);
    const skus = await returns.receiveReturn(str(f, "id"), conditions);
    return skus.length ? `Barang diterima, ${skus.length} SKU layak jual masuk stok lagi` : "Barang diterima, tidak ada yang masuk stok (rusak)";
  });
}

export async function completeReturnAction(_: ActionResult, f: FormData) {
  return run("returns.manage", () => {
    const raw = str(f, "refundAmount");
    returns.completeReturn(str(f, "id"), raw ? int(raw, "Nominal refund") : undefined);
    return "Retur selesai, refund dicatat";
  });
}

export async function rejectReturnAction(_: ActionResult, f: FormData) {
  return run("returns.manage", () => {
    returns.rejectReturn(str(f, "id"), str(f, "note"));
    return "Retur ditolak";
  });
}

// ---- Waves ----------------------------------------------------------------

export async function createWaveAction(_: ActionResult, f: FormData) {
  return runAndGo("orders.process", () => {
    const { wave, skipped } = waves.createWave(f.getAll("ids").map(String));
    return { message: `Wave ${wave.number} dibuat${skipped ? `, ${skipped} pesanan dilewati` : ""}`, href: `/packing/waves/${wave.id}` };
  });
}

export async function togglePickLineAction(_: ActionResult, f: FormData) {
  return run("orders.process", () => {
    waves.togglePickLine(str(f, "id"), str(f, "key"));
    return "Pick list diperbarui";
  });
}

export async function completeWaveAction(_: ActionResult, f: FormData) {
  return run("orders.process", () => {
    waves.completeWave(str(f, "id"));
    return "Wave selesai diambil, lanjut ke packing";
  });
}

export async function deleteWaveAction(_: ActionResult, f: FormData) {
  return runAndGo("orders.process", () => {
    waves.deleteWave(str(f, "id"));
    return { message: "Wave dihapus", href: "/packing/waves" };
  });
}

// ---- Packing station (called directly from the client) ----------------------

export async function lookupPackOrderAction(code: string): Promise<{ ok: boolean; message: string; order?: PackOrder }> {
  try {
    const r = await inSessionTenant(async () => {
      await assertPermission("orders.process");
      await loadSnapshot();
      return lookupPackOrder(String(code));
    });
    return r.order ? { ok: true, message: `Pesanan ${r.order.externalOrderId}`, order: r.order } : { ok: false, message: r.error ?? "Tidak ditemukan" };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export async function completePackingAction(orderId: string, counts: PackCounts): Promise<ActionResult> {
  return run("orders.process", async () => {
    const safe: PackCounts = {};
    for (const [k, v] of Object.entries(counts ?? {})) if (Number.isInteger(v) && v >= 0) safe[k] = v;
    const r = await completePacking(String(orderId), safe);
    return r.processed ? `${r.externalOrderId} dipacking, pengiriman diatur (resi ${r.trackingNo})` : `${r.externalOrderId} dipacking, siap diserahkan ke kurir`;
  });
}
