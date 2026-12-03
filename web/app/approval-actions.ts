"use server";

import { decide, saveApprovalSettings, submitForApproval, type ApprovalActor } from "@/lib/approvals";
import type { Access } from "@/lib/auth/access";
import { field, guarded, rupiahField, type GuardedResult } from "@/lib/auth/guarded-action";
import { writeDB } from "@/lib/db";
import { purchaseOrdersOf } from "@/lib/inventory/store";

// Purchase approval actions (rules in lib/approvals.ts). Submitting needs the purchasing permission;
// deciding is also checked against the approval rules (Owner, Admin when allowed, never one's own PO
// unless Owner); the settings are Owner-only.

const actorOf = ({ session, role }: Access): ApprovalActor => ({ userId: session.userId, name: session.name || session.email, role });

function poIn(db: Parameters<typeof purchaseOrdersOf>[0], id: string) {
  const po = purchaseOrdersOf(db).find((p) => p.id === id);
  if (!po) throw new Error("PO tidak ditemukan");
  return po;
}

export async function submitPoApprovalAction(_: GuardedResult, f: FormData) {
  return guarded("inventory.adjust", (access) => {
    writeDB((db) => submitForApproval(db, poIn(db, field(f, "id")), actorOf(access), field(f, "note")));
    return "PO diajukan. Owner akan melihatnya di notifikasi.";
  });
}

export async function decidePoAction(_: GuardedResult, f: FormData) {
  return guarded("inventory.adjust", (access) => {
    const op = field(f, "op") === "reject" ? "reject" : "approve";
    writeDB((db) => decide(db, poIn(db, field(f, "id")), actorOf(access), op, field(f, "note")));
    return op === "approve" ? "PO disetujui. Sekarang bisa dipesan ke pemasok." : "PO ditolak. Pembuat bisa mengubah lalu mengajukan lagi.";
  });
}

export async function saveApprovalSettingsAction(_: GuardedResult, f: FormData) {
  return guarded("settings.manage", (access) => {
    if (access.role !== "owner") throw new Error("Hanya Owner yang bisa mengubah aturan persetujuan PO");
    const enabled = field(f, "enabled") === "1";
    writeDB((db) => saveApprovalSettings(db, { enabled, threshold: rupiahField(f, "threshold", "Batas nilai PO"), gudangAll: field(f, "gudangAll") === "1", adminCanApprove: field(f, "adminCanApprove") === "1" }));
    return enabled ? "Persetujuan PO aktif" : "Persetujuan PO dimatikan. PO bisa langsung dipesan seperti biasa.";
  });
}
