"use server";

import { field, guarded, type GuardedResult } from "@/lib/auth/guarded-action";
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

const whole = (v: string) => (v === "" ? 0 : Number(v.replace(/[.\s]/g, "")));

export async function posCheckoutAction(_: GuardedResult, f: FormData) {
  return guarded("pos.use", async ({ session }) => {
    const id = await posCheckout(
      {
        warehouseId: field(f, "warehouseId"),
        lines: parseLines(field(f, "lines")),
        discount: whole(field(f, "discount")),
        payment: field(f, "payment"),
        cashReceived: whole(field(f, "cashReceived")),
        customer: field(f, "customer"),
      },
      session.name || session.email,
    );
    return { message: "Transaksi selesai, stok sudah dipotong", id };
  });
}
