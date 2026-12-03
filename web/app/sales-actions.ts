"use server";

import { redirect } from "next/navigation";
import { assertPermission, inSessionTenant } from "@/lib/auth/access";
import { field, guarded, rupiahField, type GuardedResult } from "@/lib/auth/guarded-action";
import { can } from "@/lib/auth/roles";
import { readDB } from "@/lib/db";
import { phoneKey } from "@/lib/sales/customers";
import { priceCart, type PricedCart } from "@/lib/sales/checkout";
import { pointsBalance } from "@/lib/sales/loyalty";
import * as sales from "@/lib/sales/service";
import { salesList } from "@/lib/sales/store";
import type { PricelistRule, PromoInput, RepairStatus } from "@/lib/sales/types";
import * as repairs from "@/lib/service/service";
import { loadSnapshot } from "@/lib/store/snapshot";

// Server actions for customers, loyalty, pricelists, quotes, invoices, PPN and repairs. Each one checks the
// session, the live role and the permission (guarded) before any write, and runs on the session's tenant.

const int = (f: FormData, k: string, label: string, fallback?: number) => {
  const raw = field(f, k).replace(/[.\s]/g, "");
  if (!raw && fallback !== undefined) return fallback;
  const n = Number(raw);
  if (!raw || !Number.isSafeInteger(n) || n < 0) throw new Error(`${label} tidak valid`);
  return n;
};
const dec = (f: FormData, k: string, label: string) => {
  const n = Number(field(f, k).replace(",", ".") || "0");
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} tidak valid`);
  return n;
};
const on = (f: FormData, k: string) => f.get(k) === "1" || f.get(k) === "on";
const go = (r: GuardedResult, href: (id: string) => string) => {
  if (r?.ok && r.id) redirect(href(r.id));
  return r;
};

// ---- Customers -------------------------------------------------------------

const customerInput = (f: FormData) => ({ name: field(f, "name"), phone: field(f, "phone"), email: field(f, "email"), tags: field(f, "tags"), note: field(f, "note"), groupId: field(f, "groupId"), termsDays: field(f, "termsDays"), npwp: field(f, "npwp") });

export async function createCustomerAction(_: GuardedResult, f: FormData) {
  const r = await guarded("customers.manage", () => ({ message: "Pelanggan disimpan", id: sales.saveCustomer(customerInput(f)) }));
  return go(r, (id) => `/customers/${id}`);
}

export async function updateCustomerAction(_: GuardedResult, f: FormData) {
  return guarded("customers.manage", () => {
    sales.saveCustomer(customerInput(f), field(f, "id"));
    return "Data pelanggan diperbarui";
  });
}

export async function deleteCustomerAction(_: GuardedResult, f: FormData) {
  const r = await guarded("customers.manage", () => {
    sales.deleteCustomer(field(f, "id"));
    return { message: "Pelanggan dihapus", id: "x" };
  });
  return go(r, () => "/customers");
}

export async function addAddressAction(_: GuardedResult, f: FormData) {
  return guarded("customers.manage", () => {
    sales.addAddress(field(f, "id"), { label: field(f, "label"), recipient: field(f, "recipient"), phone: field(f, "phone"), address: field(f, "address"), city: field(f, "city") });
    return "Alamat ditambahkan";
  });
}

export async function removeAddressAction(_: GuardedResult, f: FormData) {
  return guarded("customers.manage", () => {
    sales.removeAddress(field(f, "id"), field(f, "addressId"));
    return "Alamat dihapus";
  });
}

export async function linkBuyerAction(_: GuardedResult, f: FormData) {
  return guarded("customers.manage", () => {
    if (!field(f, "key")) throw new Error("Pilih pembeli marketplace");
    sales.linkMarketplaceBuyer(field(f, "id"), field(f, "key"));
    return "Pembeli marketplace ditautkan";
  });
}

export async function unlinkBuyerAction(_: GuardedResult, f: FormData) {
  return guarded("customers.manage", () => {
    sales.unlinkMarketplaceBuyer(field(f, "id"), field(f, "key"));
    return "Tautan dilepas";
  });
}

export async function adjustPointsAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", ({ session }) => {
    const raw = Number(field(f, "delta"));
    sales.adjustPoints(field(f, "id"), raw, field(f, "note"), session.name || session.email);
    return "Poin disesuaikan";
  });
}

// ---- Groups & pricelists ---------------------------------------------------

export async function saveGroupAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    sales.saveGroup({ name: field(f, "name"), pricelistId: field(f, "pricelistId"), termsDays: int(f, "termsDays", "Tempo", 0) }, field(f, "id") || undefined);
    return "Grup disimpan";
  });
}

export async function deleteGroupAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    sales.deleteGroup(field(f, "id"));
    return "Grup dihapus";
  });
}

function rulesOf(f: FormData): PricelistRule[] {
  const skus = f.getAll("ruleSku").map(String);
  const kinds = f.getAll("ruleKind").map(String);
  const values = f.getAll("ruleValue").map(String);
  const mins = f.getAll("ruleMin").map(String);
  return skus
    .map((sku, i) => ({ sku: sku.trim(), kind: kinds[i] as PricelistRule["kind"], value: Number((values[i] ?? "").replace(/\./g, "").replace(",", ".")), minQty: Number(mins[i] || "1") }))
    .filter((r) => r.sku);
}

export async function savePricelistAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    const id = sales.savePricelist({ name: field(f, "name"), defaultPercent: dec(f, "defaultPercent", "Diskon umum"), rules: rulesOf(f) }, field(f, "id") || undefined);
    return { message: "Daftar harga disimpan", id };
  });
}

export async function deletePricelistAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    sales.deletePricelist(field(f, "id"));
    return "Daftar harga dihapus";
  });
}

// ---- Vouchers, promos, loyalty, tax ----------------------------------------

export async function saveVoucherAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    const kind = field(f, "kind") === "amount" ? "amount" : "percent";
    sales.saveVoucher(
      {
        code: field(f, "code"),
        kind,
        value: kind === "amount" ? rupiahField(f, "value", "Nilai potongan") : dec(f, "value", "Persen diskon"),
        maxDiscount: int(f, "maxDiscount", "Maksimal potongan", 0),
        minSpend: int(f, "minSpend", "Minimal belanja", 0),
        startDate: field(f, "startDate"),
        endDate: field(f, "endDate"),
        maxUses: int(f, "maxUses", "Kuota", 0),
        maxUsesPerCustomer: int(f, "maxUsesPerCustomer", "Batas per pelanggan", 0),
        skus: field(f, "skus").split(",").map((s) => s.trim()).filter(Boolean),
        categories: f.getAll("categories").map(String).filter(Boolean),
        stackable: on(f, "stackable"),
        active: true,
      },
      field(f, "id") || undefined,
    );
    return "Voucher disimpan";
  });
}

export async function toggleVoucherAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => (sales.toggleVoucher(field(f, "id")) ? "Voucher diaktifkan" : "Voucher dinonaktifkan"));
}

export async function savePromoAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    const base = { name: field(f, "name"), active: true, startDate: field(f, "startDate"), endDate: field(f, "endDate") };
    const p: PromoInput =
      field(f, "kind") === "bxgy"
        ? { ...base, kind: "bxgy", buySku: field(f, "buySku"), buyQty: int(f, "buyQty", "Jumlah beli"), getSku: field(f, "getSku") || field(f, "buySku"), getQty: int(f, "getQty", "Jumlah gratis") }
        : { ...base, kind: "threshold", minSpend: int(f, "minSpend", "Minimal belanja"), percent: dec(f, "percent", "Persen"), amount: int(f, "amount", "Potongan", 0) };
    sales.savePromo(p);
    return "Promo disimpan";
  });
}

export async function togglePromoAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => (sales.togglePromo(field(f, "id")) ? "Promo diaktifkan" : "Promo dinonaktifkan"));
}

export async function deletePromoAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    sales.deletePromo(field(f, "id"));
    return "Promo dihapus";
  });
}

export async function saveLoyaltyAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    sales.saveLoyalty({ enabled: on(f, "enabled"), rpPerPoint: int(f, "rpPerPoint", "Rupiah per poin"), pointValue: int(f, "pointValue", "Nilai poin"), maxRedeemPercent: int(f, "maxRedeemPercent", "Batas tukar") });
    return "Pengaturan poin disimpan";
  });
}

export async function saveTaxAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    sales.saveTaxSettings({ pkp: on(f, "pkp"), npwp: field(f, "npwp"), rate: dec(f, "rate", "Tarif PPN"), inclusive: field(f, "inclusive") !== "0" });
    return "Pengaturan pajak disimpan";
  });
}

export async function setPoTaxAction(_: GuardedResult, f: FormData) {
  return guarded("sales.config", () => {
    sales.setPoTax(field(f, "id"), on(f, "ppn") ? dec(f, "rate", "Tarif PPN") : 0, field(f, "taxInvoiceNo"));
    return "PPN masukan PO disimpan";
  });
}

// ---- Quotes ----------------------------------------------------------------

export async function createQuoteAction(_: GuardedResult, f: FormData) {
  const r = await guarded("quotes.manage", ({ session, role }) => {
    const skus = f.getAll("sku").map(String);
    const qtys = f.getAll("qty").map(String);
    const prices = f.getAll("price").map(String);
    const lines = skus
      .map((sku, i) => ({ sku: sku.trim(), qty: Number(qtys[i]), price: prices[i] === undefined || prices[i] === "" ? undefined : Number(prices[i]) }))
      .filter((l) => l.sku);
    const id = sales.createQuote(
      { customerId: field(f, "customerId"), lines, discount: int(f, "discount", "Diskon", 0), shippingFee: int(f, "shippingFee", "Ongkir", 0), validUntil: field(f, "validUntil"), warehouseId: field(f, "warehouseId"), note: field(f, "note") },
      { allowOverride: can(role, "price.override"), by: session.name || session.email },
    );
    return { message: "Penawaran dibuat", id };
  });
  return go(r, (id) => `/sales/quotes/${id}`);
}

export async function markQuoteSentAction(_: GuardedResult, f: FormData) {
  return guarded("quotes.manage", () => {
    const via = field(f, "via");
    sales.markQuoteSent(field(f, "id"), via === "whatsapp" || via === "email" ? via : "manual");
    return "Penawaran ditandai terkirim";
  });
}

export async function cancelQuoteAction(_: GuardedResult, f: FormData) {
  return guarded("quotes.manage", () => {
    sales.cancelQuote(field(f, "id"));
    return "Penawaran dibatalkan";
  });
}

export async function convertQuoteAction(_: GuardedResult, f: FormData) {
  return guarded("quotes.manage", async () => {
    const r = await sales.convertQuote(field(f, "id"));
    return { message: `Pesanan ${r.number} dibuat, stok sudah dipesan`, id: r.orderId };
  });
}

// ---- Invoices & payments ---------------------------------------------------

export async function createInvoiceAction(_: GuardedResult, f: FormData) {
  const r = await guarded("invoices.manage", ({ session }) => {
    const picks = f
      .getAll("line")
      .map(String)
      .map((line) => ({ line: Number(line), qty: Number(field(f, `qty:${line}`) || "0") }));
    const inv = sales.createInvoice(field(f, "orderId"), picks, { includeShipping: on(f, "includeShipping"), issueDate: field(f, "issueDate"), by: session.name || session.email });
    return { message: `Faktur ${inv.number} dibuat`, id: inv.id };
  });
  return go(r, (id) => `/sales/invoices/${id}`);
}

export async function recordPaymentAction(_: GuardedResult, f: FormData) {
  return guarded("receivables.manage", ({ session }) => {
    const left = sales.recordInvoicePayment(
      field(f, "id"),
      { amount: rupiahField(f, "amount", "Jumlah bayar"), date: field(f, "date"), method: field(f, "method"), kind: field(f, "kind"), reference: field(f, "reference"), note: field(f, "note") },
      session.name || session.email,
    );
    return left > 0 ? `Pembayaran dicatat. Sisa tagihan Rp${left.toLocaleString("id-ID")}` : "Pembayaran dicatat. Faktur lunas";
  });
}

export async function voidInvoiceAction(_: GuardedResult, f: FormData) {
  return guarded("invoices.manage", () => {
    sales.voidInvoice(field(f, "id"));
    return "Faktur dibatalkan";
  });
}

// ---- Repairs ---------------------------------------------------------------

export async function createRepairAction(_: GuardedResult, f: FormData) {
  const r = await guarded("repairs.manage", ({ session }) => {
    const id = repairs.createRepair(
      {
        customerId: field(f, "customerId"),
        customerName: field(f, "customerName"),
        customerPhone: field(f, "customerPhone"),
        orderId: field(f, "orderId"),
        productSku: field(f, "productSku"),
        productName: field(f, "productName"),
        serial: field(f, "serial"),
        complaint: field(f, "complaint"),
        warranty: on(f, "warranty"),
        receivedDate: field(f, "receivedDate"),
        warehouseId: field(f, "warehouseId"),
        serviceFee: int(f, "serviceFee", "Biaya jasa", 0),
      },
      session.name || session.email,
    );
    return { message: "Tiket servis dibuat", id };
  });
  return go(r, (id) => `/repairs/${id}`);
}

export async function updateRepairAction(_: GuardedResult, f: FormData) {
  return guarded("repairs.manage", () => {
    repairs.updateRepairNotes(field(f, "id"), { diagnosis: field(f, "diagnosis"), serviceFee: int(f, "serviceFee", "Biaya jasa", 0) });
    return "Catatan servis disimpan";
  });
}

export async function addRepairPartAction(_: GuardedResult, f: FormData) {
  return guarded("repairs.parts", () => {
    repairs.addRepairPart(field(f, "id"), field(f, "sku"), int(f, "qty", "Jumlah"));
    return "Suku cadang ditambahkan";
  });
}

export async function removeRepairPartAction(_: GuardedResult, f: FormData) {
  return guarded("repairs.parts", () => {
    repairs.removeRepairPart(field(f, "id"), field(f, "sku"));
    return "Suku cadang dihapus";
  });
}

export async function setRepairStatusAction(_: GuardedResult, f: FormData) {
  return guarded("repairs.manage", async ({ session }) => {
    await repairs.setRepairStatus(field(f, "id"), field(f, "status") as RepairStatus, field(f, "note"), session.name || session.email);
    return field(f, "status") === "repaired" ? "Servis selesai: suku cadang dipotong dari stok" : "Status servis diperbarui";
  });
}

// ---- Cart preview (POS, manual orders) -------------------------------------

export type CartPreview = { ok: true; cart: Omit<PricedCart, "lines"> & { lines: { sku: string; price: number; source: string }[] }; customer: { id: string; name: string; points: number } | null } | { ok: false; message: string };

/** Read-only price preview: pricelist, promo, voucher, points and PPN for the cart being built. Saves nothing. */
export async function previewCartAction(input: { customerId?: string; phone?: string; lines: { sku: string; qty: number; price?: number }[]; voucherCode?: string; redeemPoints?: number; manualDiscount?: number }): Promise<CartPreview> {
  try {
    return await inSessionTenant(async () => {
      const { role } = await assertPermission();
      if (!can(role, "pos.use") && !can(role, "orders.process") && !can(role, "quotes.manage")) throw new Error("Akses ditolak");
      await loadSnapshot();
      const db = readDB();
      const lines = (Array.isArray(input.lines) ? input.lines : []).slice(0, 200).map((l) => ({ sku: String(l.sku), qty: Math.floor(Number(l.qty)) || 1, price: l.price === undefined ? undefined : Number(l.price) }));
      let customer = input.customerId ? salesList(db, "customers").find((c) => c.id === input.customerId) : undefined;
      const phone = phoneKey(input.phone);
      if (!customer && phone) customer = salesList(db, "customers").find((c) => c.phone === phone);
      const cart = priceCart(db, { customerId: customer?.id, lines, voucherCode: input.voucherCode, redeemPoints: input.redeemPoints, manualDiscount: input.manualDiscount, allowOverride: can(role, "price.override") });
      return {
        ok: true as const,
        cart: { ...cart, lines: cart.lines.map((l) => ({ sku: l.sku, price: l.price, source: l.source })) },
        customer: customer ? { id: customer.id, name: customer.name, points: pointsBalance(db, customer.id) } : null,
      };
    });
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
