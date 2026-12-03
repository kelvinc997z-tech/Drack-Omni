import type { LandedCostMethod } from "../types";

// Pure allocation math for landed costs (lib/inventory/landed-costs.ts), kept free of I/O so the demo seed can use it.

export type AllocBase = { poId: string; sku: string; qty: number; value: number; weight: number };

/** Split `amount` over `weights` in whole rupiah (largest remainder; ties go to the earlier line). */
export function splitAmount(amount: number, weights: number[]) {
  const sum = weights.reduce((a, w) => a + w, 0);
  if (sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (amount * w) / sum);
  const out = raw.map(Math.floor);
  let rest = amount - out.reduce((a, n) => a + n, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) out[order[k].i]++;
  return out;
}

/** Method actually used: weight → value → quantity when the chosen base sums to 0. */
export function effectiveMethod(bases: AllocBase[], method: LandedCostMethod): LandedCostMethod {
  const sum = (k: "qty" | "value" | "weight") => bases.reduce((a, b) => a + b[k], 0);
  if (method === "weight" && sum("weight") > 0) return "weight";
  if (method !== "quantity" && sum("value") > 0) return "value";
  return "quantity";
}

export function allocate(bases: AllocBase[], amount: number, method: LandedCostMethod) {
  const used = effectiveMethod(bases, method);
  const key = used === "weight" ? "weight" : used === "value" ? "value" : "qty";
  const amounts = splitAmount(amount, bases.map((b) => b[key]));
  return { method: used, lines: bases.map((b, i) => ({ ...b, basis: b[key], amount: amounts[i] })) };
}

