// Roles and permissions. Pure module (no server-only): the nav uses it to hide items,
// the server uses it (through lib/auth/access.ts) to enforce them.

export const ROLES = ["owner", "admin", "gudang", "cs"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", gudang: "Gudang", cs: "CS" };
export const ROLE_HINT: Record<Role, string> = {
  owner: "Akses penuh, termasuk kelola pengguna",
  admin: "Semua menu kecuali kelola pengguna",
  gudang: "Pesanan, stok, packing dan retur. Tanpa keuangan, toko, pengaturan, AI",
  cs: "Lihat pesanan, retur dan stok, tambah catatan, kasir. Tanpa ubah stok, keuangan, AI",
};

export const PERMISSIONS = [
  "orders.view",
  "orders.process",
  "orders.note",
  "inventory.view",
  "inventory.adjust",
  "products.view",
  "products.edit",
  "returns.view",
  "returns.manage",
  "reports.view",
  "finance.view",
  "finance.manage",
  "pos.use",
  "stores.manage",
  "settings.manage",
  "users.manage",
  "ai.use",
  "team.attendance",
  "team.manage",
  "inventory.valuation",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABEL: Record<Permission, string> = {
  "orders.view": "Lihat pesanan",
  "orders.process": "Proses pesanan & packing",
  "orders.note": "Catatan pesanan & retur",
  "inventory.view": "Lihat stok",
  "inventory.adjust": "Ubah stok, transfer, opname",
  "products.view": "Lihat produk & listing",
  "products.edit": "Ubah produk & listing",
  "returns.view": "Lihat retur",
  "returns.manage": "Terima & proses retur",
  "reports.view": "Laporan penjualan",
  "finance.view": "Lihat keuangan",
  "finance.manage": "Kelola pencairan & pengeluaran",
  "pos.use": "Kasir (POS)",
  "stores.manage": "Kelola toko terhubung",
  "settings.manage": "Pengaturan & reset data",
  "users.manage": "Kelola pengguna",
  "ai.use": "Fitur AI (Gemini, berbiaya)",
  "team.attendance": "Absen sendiri & kiosk absensi",
  "team.manage": "Karyawan, absensi tim & gaji",
  "inventory.valuation": "Biaya tambahan pembelian & nilai HPP",
};

const ALL = new Set<Permission>(PERMISSIONS);

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  owner: ALL,
  admin: new Set(PERMISSIONS.filter((p) => p !== "users.manage")),
  gudang: new Set<Permission>([
    "orders.view",
    "orders.process",
    "orders.note",
    "inventory.view",
    "inventory.adjust",
    "products.view",
    "returns.view",
    "returns.manage",
    "team.attendance",
  ]),
  cs: new Set<Permission>(["orders.view", "orders.note", "inventory.view", "products.view", "returns.view", "pos.use", "team.attendance"]),
};

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

/** Missing or unknown roles count as Owner, so sessions and user records from before roles existed keep working. */
export function normalizeRole(v: unknown): Role {
  return isRole(v) ? v : "owner";
}

export function can(role: Role | null | undefined, perm: Permission) {
  return !!role && ROLE_PERMISSIONS[role].has(perm);
}

/**
 * Permission needed to open a page, by path prefix. Paths not listed are open to every
 * signed-in role (the dashboard and pages added later without an entry).
 */
export const PATH_PERMISSION: [prefix: string, perm: Permission][] = [
  // Creating manual orders reserves stock, so it needs the processing permission (first match wins).
  ["/orders/new", "orders.process"],
  ["/orders", "orders.view"],
  ["/picking", "orders.process"],
  ["/packing", "orders.process"],
  ["/waves", "orders.process"],
  ["/inventory", "inventory.view"],
  ["/stocktake", "inventory.adjust"],
  ["/purchasing", "inventory.adjust"],
  ["/purchase-orders", "inventory.adjust"],
  ["/products", "products.view"],
  ["/listings", "products.view"],
  ["/returns", "returns.view"],
  ["/reports", "reports.view"],
  // Supplier payables are money data: finance roles only (Gudang/CS can open Purchasing but not this).
  ["/finance/payables", "finance.view"],
  ["/finance", "finance.view"],
  ["/pos", "pos.use"],
  ["/users", "users.manage"],
  ["/stores", "stores.manage"],
  ["/settings", "settings.manage"],
  // AI pages call a paid API: Owner/Admin only. Each AI page also checks the permission of what it changes.
  ["/ai", "ai.use"],
  // Team: everyone sees their own attendance and can use the kiosk; employees, rates and payroll are Owner/Admin.
  ["/team/attendance", "team.attendance"],
  ["/team", "team.manage"],
  ["/kiosk", "team.attendance"],
  // Inventory extensions (lib/inventory/*). Landed costs change HPP: Owner/Admin only.
  ["/landed-costs", "inventory.valuation"],
  ["/lots", "inventory.view"],
  ["/production", "inventory.adjust"],
  ["/dropship", "inventory.adjust"],
  ["/labels", "inventory.view"],
];

export function permissionForPath(path: string): Permission | null {
  const hit = PATH_PERMISSION.find(([p]) => path === p || path.startsWith(`${p}/`));
  return hit ? hit[1] : null;
}

export function canSeePath(role: Role | null | undefined, path: string) {
  const perm = permissionForPath(path);
  return perm ? can(role, perm) : !!role;
}
