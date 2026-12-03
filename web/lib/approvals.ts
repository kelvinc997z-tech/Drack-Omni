import type { Role } from "./auth/roles";
import { rupiah } from "./format";
import type { DB, PurchaseOrder } from "./types";

// Purchase approvals. Pure rules over the tenant DB; the PO keeps its existing status ("draft") while
// it waits, so lists, payables and reports keep working unchanged, and the approval lives in the
// optional `PurchaseOrder.approval`:
//
//   draft ──submit──▶ pending (menunggu persetujuan) ──approve──▶ approved ──"Pesan"──▶ ordered
//                          └──reject (reason)──▶ rejected ──edit + submit again──▶ pending
//   approved + lines/total/supplier changed ──▶ pending again (re-approval)
//
// When approvals are off (the default, Settings.purchaseApproval absent or enabled=false) nothing here
// blocks anything and POs carry no approval data.

export type PurchaseApprovalSettings = {
  enabled: boolean;
  /** POs with a total above this (rupiah) need approval. */
  threshold: number;
  /** Also every PO created by a user with role Gudang, whatever the total. */
  gudangAll: boolean;
  /** Admin may approve too (Owner always can). */
  adminCanApprove: boolean;
};

export type ApprovalActor = { userId: string; name: string; role: Role };
export type ApprovalEvent = { at: string; by: string; role: Role | "system"; action: "submit" | "approve" | "reject" | "reset"; note?: string };

export type PoApproval = {
  state: "pending" | "approved" | "rejected";
  requestedAt: string;
  requestedBy: ApprovalActor;
  /** Total and content key when submitted / approved; a change after approval sends it back. */
  total: number;
  key: string;
  decidedAt?: string;
  decidedBy?: ApprovalActor;
  reason?: string;
  log: ApprovalEvent[];
};

export const DEFAULT_APPROVAL: PurchaseApprovalSettings = { enabled: false, threshold: 5_000_000, gudangAll: false, adminCanApprove: false };
export const APPROVAL_STATE_LABEL: Record<PoApproval["state"], string> = { pending: "Menunggu persetujuan", approved: "Disetujui", rejected: "Ditolak" };

export function approvalSettings(db: Pick<DB, "settings">): PurchaseApprovalSettings {
  return { ...DEFAULT_APPROVAL, ...(db.settings.purchaseApproval ?? {}) };
}

const total = (po: PurchaseOrder) => po.lines.reduce((a, l) => a + l.qty * l.unitCost, 0);

/** What the approver signed off on: supplier, warehouse and every line. */
export function poKey(po: PurchaseOrder) {
  return [po.supplierId, po.warehouseId, ...[...po.lines].sort((a, b) => a.sku.localeCompare(b.sku)).map((l) => `${l.sku}:${l.qty}:${l.unitCost}`)].join("|");
}

/** Why this PO needs approval, or null when it does not (approvals off, or under the rules). */
export function approvalReason(db: Pick<DB, "settings">, po: PurchaseOrder): string | null {
  const s = approvalSettings(db);
  if (!s.enabled) return null;
  if (total(po) > s.threshold) return `Total di atas batas ${rupiah(s.threshold)}`;
  if (s.gudangAll && (po.createdBy?.role === "gudang" || po.approval?.requestedBy.role === "gudang")) return "Dibuat oleh staf Gudang";
  return null;
}

/** Approval state that counts now: an approval whose PO changed since is no longer valid. */
export function effectiveState(po: PurchaseOrder): PoApproval["state"] | null {
  const a = po.approval;
  if (!a) return null;
  if (a.state === "approved" && a.key !== poKey(po)) return "pending";
  return a.state;
}

export function canApproveRole(db: Pick<DB, "settings">, role: Role) {
  return role === "owner" || (role === "admin" && approvalSettings(db).adminCanApprove);
}

/** Null when `actor` may decide on this PO, else the reason they may not. */
export function approveBlock(db: Pick<DB, "settings">, po: PurchaseOrder, actor: ApprovalActor): string | null {
  if (!canApproveRole(db, actor.role)) return actor.role === "admin" ? "Admin belum diizinkan menyetujui PO (pengaturan Owner)" : "Hanya Owner yang bisa menyetujui PO";
  if (actor.role !== "owner" && (po.approval?.requestedBy.userId === actor.userId || po.createdBy?.userId === actor.userId)) return "PO yang Anda buat atau ajukan sendiri harus disetujui orang lain";
  return null;
}

/** Draft POs waiting for a decision (only while approvals are on). */
export function pendingApprovals(db: DB): PurchaseOrder[] {
  if (!approvalSettings(db).enabled) return [];
  return (db.purchaseOrders ?? []).filter((p) => p.status === "draft" && effectiveState(p) === "pending");
}

/** How many of the pending POs this user can decide on (top-bar and dashboard count). */
export function pendingFor(db: DB, actor: ApprovalActor) {
  return pendingApprovals(db).filter((p) => !approveBlock(db, p, actor)).length;
}

function event(a: PoApproval, e: Omit<ApprovalEvent, "at">, now: number) {
  a.log.push({ at: new Date(now).toISOString(), ...e });
}

function draftOnly(po: PurchaseOrder) {
  if (po.status !== "draft") throw new Error("Hanya PO draft yang bisa diajukan atau diputuskan");
}

export function submitForApproval(db: DB, po: PurchaseOrder, actor: ApprovalActor, note = "", now = Date.now()) {
  draftOnly(po);
  if (!po.lines.length) throw new Error("Tambahkan minimal satu barang sebelum mengajukan");
  if (!approvalSettings(db).enabled) throw new Error("Persetujuan PO sedang tidak aktif");
  const state = effectiveState(po);
  if (state === "pending") throw new Error("PO ini sudah menunggu persetujuan");
  if (state === "approved") throw new Error("PO ini sudah disetujui");
  const prev = po.approval?.log ?? [];
  po.approval = { state: "pending", requestedAt: new Date(now).toISOString(), requestedBy: actor, total: total(po), key: poKey(po), log: prev };
  event(po.approval, { by: actor.name, role: actor.role, action: "submit", note: note.trim().slice(0, 200) || undefined }, now);
}

export function decide(db: DB, po: PurchaseOrder, actor: ApprovalActor, decision: "approve" | "reject", note = "", now = Date.now()) {
  draftOnly(po);
  if (effectiveState(po) !== "pending") throw new Error("PO ini tidak sedang menunggu persetujuan");
  const block = approveBlock(db, po, actor);
  if (block) throw new Error(block);
  const reason = note.trim().slice(0, 200);
  if (decision === "reject" && reason.length < 3) throw new Error("Tulis alasan penolakan (min. 3 karakter)");
  const a = po.approval!;
  a.state = decision === "approve" ? "approved" : "rejected";
  a.decidedAt = new Date(now).toISOString();
  a.decidedBy = actor;
  a.total = total(po);
  a.key = poKey(po);
  if (decision === "reject") a.reason = reason;
  else delete a.reason;
  event(a, { by: actor.name, role: actor.role, action: decision, note: reason || undefined }, now);
}

/**
 * Called after a draft is edited (lib/inventory/purchasing.ts). An approved PO whose supplier, warehouse,
 * lines or total changed goes back to waiting; the trail says so.
 */
export function onPoEdited(db: DB, po: PurchaseOrder, by = "Sistem", now = Date.now()) {
  const a = po.approval;
  if (!a || a.state !== "approved" || a.key === poKey(po)) return;
  a.state = "pending";
  a.total = total(po);
  a.key = poKey(po);
  delete a.decidedAt;
  delete a.decidedBy;
  event(a, { by, role: "system", action: "reset", note: "PO diubah setelah disetujui, perlu disetujui lagi" }, now);
}

/** Guard in placePurchaseOrder: a PO that needs approval is ordered only once approved as it is now. */
export function assertPlaceable(db: DB, po: PurchaseOrder) {
  const reason = approvalReason(db, po);
  if (!reason) return;
  const state = effectiveState(po);
  if (state === "approved") return;
  if (state === "pending") throw new Error("PO ini masih menunggu persetujuan");
  if (state === "rejected") throw new Error(`PO ini ditolak${po.approval?.reason ? `: ${po.approval.reason}` : ""}. Ubah lalu ajukan lagi.`);
  throw new Error(`PO ini perlu disetujui dulu (${reason}). Tekan Ajukan persetujuan.`);
}

export function saveApprovalSettings(db: DB, input: PurchaseApprovalSettings) {
  if (!Number.isSafeInteger(input.threshold) || input.threshold < 0) throw new Error("Batas nilai PO tidak valid");
  if (input.threshold > 100_000_000_000) throw new Error("Batas nilai PO terlalu besar");
  db.settings.purchaseApproval = { enabled: !!input.enabled, threshold: input.threshold, gudangAll: !!input.gudangAll, adminCanApprove: !!input.adminCanApprove };
}

/** Stamp who created a PO (creation actions), used by the "every PO from Gudang" rule and the self-approval rule. */
export function stampCreator(po: PurchaseOrder, actor: ApprovalActor) {
  po.createdBy ??= actor;
}
