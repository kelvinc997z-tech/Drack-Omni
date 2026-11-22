"use server";

import { field, guarded, rupiahField, type GuardedResult } from "@/lib/auth/guarded-action";
import { addExpense, deleteExpense, pullPayouts, recordPayout, resolvePayout } from "@/lib/finance/service";
import { deleteSupplierPayment, recordSupplierPayment, setPayableBasis } from "@/lib/inventory/purchasing";
import { PAYOUT_STATUS_LABEL } from "@/lib/finance/settlement";

export async function pullPayoutsAction() {
  return guarded("finance.manage", () => {
    const r = pullPayouts();
    return `${r.created} data pencairan baru, ${r.paid} sudah cair${r.removed ? `, ${r.removed} dihapus (pesanan batal)` : ""}`;
  });
}

export async function recordPayoutAction(_: GuardedResult, f: FormData) {
  return guarded("finance.manage", () => {
    const status = recordPayout(field(f, "id"), rupiahField(f, "actual", "Nominal cair"), field(f, "note").slice(0, 200));
    return `Pencairan dicatat: ${PAYOUT_STATUS_LABEL[status]}`;
  });
}

export async function resolvePayoutAction(_: GuardedResult, f: FormData) {
  return guarded("finance.manage", () => {
    resolvePayout(field(f, "id"), field(f, "note").slice(0, 200));
    return "Selisih ditandai selesai";
  });
}

export async function addExpenseAction(_: GuardedResult, f: FormData) {
  return guarded("finance.manage", ({ session }) => {
    addExpense(
      { date: field(f, "date"), category: field(f, "category"), amount: rupiahField(f, "amount", "Nominal"), note: field(f, "note"), storeId: field(f, "storeId") || null },
      session.name || session.email,
    );
    return "Pengeluaran dicatat";
  });
}

export async function deleteExpenseAction(_: GuardedResult, f: FormData) {
  return guarded("finance.manage", () => {
    deleteExpense(field(f, "id"));
    return "Pengeluaran dihapus";
  });
}

// ---- Supplier payables (hutang pemasok): finance.manage, so Gudang and CS cannot pay or see them ----

export async function recordSupplierPaymentAction(_: GuardedResult, f: FormData) {
  return guarded("finance.manage", ({ session }) => {
    const refund = field(f, "kind") === "refund";
    const number = recordSupplierPayment(
      field(f, "poId"),
      { date: field(f, "date"), amount: rupiahField(f, "amount", "Nominal"), method: field(f, "method"), reference: field(f, "reference"), note: field(f, "note"), ...(refund ? { kind: "refund" as const } : {}) },
      session.name || session.email,
      field(f, "confirmOverpay") === "1",
    );
    return refund ? `Refund dari pemasok dicatat untuk ${number}` : `Pembayaran ${number} dicatat`;
  });
}

export async function deleteSupplierPaymentAction(_: GuardedResult, f: FormData) {
  return guarded("finance.manage", () => {
    deleteSupplierPayment(field(f, "poId"), field(f, "paymentId"));
    return "Pembayaran dihapus";
  });
}

export async function setPayableBasisAction(_: GuardedResult, f: FormData) {
  return guarded("finance.manage", () => {
    const basis = field(f, "basis");
    if (basis !== "received" && basis !== "ordered") throw new Error("Dasar hutang tidak valid");
    setPayableBasis(basis);
    return basis === "received" ? "Hutang dihitung dari nilai barang diterima" : "Hutang dihitung dari nilai PO yang dipesan";
  });
}
