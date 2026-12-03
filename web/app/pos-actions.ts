"use server";

import { field, guarded, type GuardedResult } from "@/lib/auth/guarded-action";
import { can } from "@/lib/auth/roles";
import { posCheckout } from "@/lib/finance/service";
import type { CartLine } from "@/lib/pos/sale";

function parseLines(raw: string): CartLine[] {
  let data: unknown;
  try {
    data = JSON.parse(raw || "[]");
  } catch {
    throw new Error("Data keranjang tidak valid");
  }
  if (!Array.isArray(data) || data.length > 200) throw new Error("Data keranjang tidak valid");
  return data.map((l) => ({ sku: String((l as CartLine)?.sku ?? ""), qty: Number((l as CartLine)?.qty) }));
}

/** Price overrides per SKU (Owner/Admin only; ignored for other roles by the pricing engine). */
function parsePrices(raw: string): Record<string, number> | undefined {
  if (!raw) return undefined;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(data ?? {})) if (Number.isSafeInteger(Number(v)) && Number(v) >= 0) out[k] = Number(v);
    return out;
  } catch {
    throw new Error("Data harga tidak valid");
  }
}

const whole = (v: string) => (v === "" ? 0 : Number(v.replace(/[.\s]/g, "")));

export async function posCheckoutAction(_: GuardedResult, f: FormData) {
  return guarded("pos.use", async ({ session, role }) => {
    const id = await posCheckout(
      {
        warehouseId: field(f, "warehouseId"),
        lines: parseLines(field(f, "lines")),
        discount: whole(field(f, "discount")),
        payment: field(f, "payment"),
        cashReceived: whole(field(f, "cashReceived")),
        customer: field(f, "customer"),
        sales: {
          customerId: field(f, "customerId") || undefined,
          phone: field(f, "customerPhone"),
          voucherCode: field(f, "voucherCode"),
          redeemPoints: whole(field(f, "redeemPoints")),
          prices: parsePrices(field(f, "prices")),
          allowOverride: can(role, "price.override"),
        },
      },
      session.name || session.email,
    );
    return { message: "Transaksi selesai, stok sudah dipotong", id };
  });
}
