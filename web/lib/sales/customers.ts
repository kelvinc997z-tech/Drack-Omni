// Customers / light CRM (pure): matching by phone, purchase stats, segments, privacy masking, CSV.
import { countsAsSale } from "../analytics";
import { toCsv } from "../finance/csv";
import { dayKey } from "../format";
import { isManual } from "../fulfilment/common";
import { EMAIL_RE, normalizePhone } from "../inventory/supplier-profile";
import type { DB, Order } from "../types";
import { pointsBalance } from "./loyalty";
import { customerReceivable } from "./receivables";
import { customersOf, salesList } from "./store";
import type { Customer, CustomerAddress } from "./types";

/** Normalized phone (62...) or null when empty or not a valid Indonesian number. Never throws. */
export function phoneKey(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    return normalizePhone(raw);
  } catch {
    return null;
  }
}

/** 62812xxxx7890 → 0812-****-7890: enough to recognise, not enough to call. */
export function maskPhone(p: string) {
  if (!p) return "";
  const d = p.startsWith("62") ? `0${p.slice(2)}` : p;
  return d.length < 7 ? "****" : `${d.slice(0, 4)}-****-${d.slice(-4)}`;
}

export const displayPhone = (p: string) => (p.startsWith("62") ? `0${p.slice(2)}` : p);

export const marketplaceKey = (o: Pick<Order, "storeId" | "buyerName">) => `${o.storeId}|${o.buyerName}`;

/**
 * Customer of a manual order or POS sale: the given id when it exists, else the customer with the same
 * phone, else a new customer (phone required: a name alone is never matched, two "Budi" are not one person).
 * Returns null when there is no usable phone and no id.
 */
export function matchOrCreateCustomer(db: DB, input: { customerId?: string; name: string; phone?: string; address?: string; city?: string }, now = new Date()): Customer | null {
  const list = customersOf(db);
  if (input.customerId) {
    const c = list.find((x) => x.id === input.customerId);
    if (!c) throw new Error("Pelanggan tidak ditemukan");
    return c;
  }
  const phone = phoneKey(input.phone);
  if (!phone) return null;
  let c = list.find((x) => x.phone === phone);
  if (!c) {
    c = {
      id: `cu_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      name: input.name.trim().slice(0, 80) || "Pelanggan",
      phone,
      email: "",
      addresses: [],
      tags: [],
      note: "",
      groupId: null,
      createdAt: now.toISOString(),
    };
    list.push(c);
  }
  const addr = input.address?.trim();
  if (addr && !c.addresses.some((a) => a.address.trim().toLowerCase() === addr.toLowerCase())) {
    c.addresses.push({ id: `ad_${c.addresses.length + 1}_${now.getTime().toString(36)}`, label: c.addresses.length ? `Alamat ${c.addresses.length + 1}` : "Utama", recipient: c.name, phone, address: addr, city: input.city?.trim() ?? "" });
  }
  return c;
}

/** Orders of a customer across channels: linked manual/POS/quote/repair orders and linked marketplace buyer ids. */
export function ordersOfCustomer(db: DB, c: Customer): Order[] {
  const mk = new Set(c.marketplaceIds ?? []);
  return db.orders.filter((o) => o.sales?.customerId === c.id || (!isManual(o) && mk.size > 0 && mk.has(marketplaceKey(o))));
}

export type Segment = "new" | "repeat" | "dormant" | "none";
export const SEGMENT_LABEL: Record<Segment, string> = { new: "Baru", repeat: "Langganan", dormant: "Tidur 90 hari", none: "Belum belanja" };
export const SEGMENT_HINT: Record<Segment, string> = {
  new: "Satu pembelian dalam 90 hari terakhir",
  repeat: "Dua pembelian atau lebih, terakhir dalam 90 hari",
  dormant: "Tidak belanja lebih dari 90 hari",
  none: "Belum ada pesanan yang tercatat",
};

export type CustomerStats = {
  orders: number;
  /** Net sales (order subtotal: after discounts, without shipping and PPN). */
  spend: number;
  average: number;
  firstAt: string | null;
  lastAt: string | null;
  points: number;
  receivable: number;
  segment: Segment;
  channels: string[];
};

export function customerStats(db: DB, c: Customer, now = new Date()): CustomerStats {
  const sales = ordersOfCustomer(db, c).filter(countsAsSale);
  const spend = sales.reduce((a, o) => a + o.subtotal, 0);
  const times = sales.map((o) => o.createdAt).sort();
  const lastAt = times.at(-1) ?? null;
  const days = lastAt ? (now.getTime() - new Date(lastAt).getTime()) / 86400000 : Infinity;
  const segment: Segment = !sales.length ? "none" : days > 90 ? "dormant" : sales.length >= 2 ? "repeat" : "new";
  const channels = [...new Set(sales.map((o) => (o.pos ? "POS" : isManual(o) ? "Manual" : (db.stores.find((s) => s.id === o.storeId)?.channel ?? "Marketplace"))))];
  return { orders: sales.length, spend, average: sales.length ? Math.round(spend / sales.length) : 0, firstAt: times[0] ?? null, lastAt, points: pointsBalance(db, c.id), receivable: customerReceivable(db, c.id), segment, channels };
}

export type CustomerInput = { name: string; phone: string; email: string; tags: string; note: string; groupId: string; termsDays: string; npwp: string };

export function validateCustomer(db: DB, input: CustomerInput, selfId?: string) {
  const name = input.name.trim();
  if (!name || name.length > 80) throw new Error("Nama pelanggan 1–80 karakter");
  let phone = "";
  if (input.phone.trim()) {
    phone = normalizePhone(input.phone) ?? "";
    const dup = salesList(db, "customers").find((c) => c.phone === phone && c.id !== selfId);
    if (dup) throw new Error(`Nomor ini sudah dipakai pelanggan ${dup.name}`);
  }
  const email = input.email.trim();
  if (email && (!EMAIL_RE.test(email) || email.length > 120)) throw new Error("Email tidak valid");
  const groupId = input.groupId || null;
  if (groupId && !salesList(db, "groups").some((g) => g.id === groupId)) throw new Error("Grup pelanggan tidak ditemukan");
  const tags = [...new Set(input.tags.split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 10);
  if (tags.some((t) => t.length > 24)) throw new Error("Tag maksimal 24 karakter");
  let termsDays: number | undefined;
  if (input.termsDays.trim()) {
    termsDays = Number(input.termsDays);
    if (!Number.isSafeInteger(termsDays) || termsDays < 0 || termsDays > 180) throw new Error("Tempo 0–180 hari");
  }
  const npwp = input.npwp.replace(/\D/g, "");
  if (npwp && npwp.length !== 15 && npwp.length !== 16) throw new Error("NPWP/NIK harus 15 atau 16 digit");
  return { name, phone, email, tags, note: input.note.trim().slice(0, 1000), groupId, termsDays, npwp: npwp || undefined };
}

export function validateAddress(input: { label: string; recipient: string; phone: string; address: string; city: string }): Omit<CustomerAddress, "id"> {
  const address = input.address.trim();
  if (!address) throw new Error("Alamat wajib diisi");
  if (address.length > 300) throw new Error("Alamat maksimal 300 karakter");
  const phone = input.phone.trim() ? (normalizePhone(input.phone) ?? "") : "";
  return { label: input.label.trim().slice(0, 30) || "Alamat", recipient: input.recipient.trim().slice(0, 80), phone, address, city: input.city.trim().slice(0, 60) };
}

/** Payment terms of a customer: own terms, else the group's, else cash (0). */
export function termsOfCustomer(db: DB, customerId: string | null | undefined) {
  if (!customerId) return 0;
  const c = salesList(db, "customers").find((x) => x.id === customerId);
  if (!c) return 0;
  if (c.termsDays !== undefined) return c.termsDays;
  return salesList(db, "groups").find((g) => g.id === c.groupId)?.termsDays ?? 0;
}

export function customersCsv(db: DB, now = new Date(), opts: { full: boolean } = { full: true }) {
  const groups = new Map(salesList(db, "groups").map((g) => [g.id, g.name]));
  const rows = salesList(db, "customers").map((c) => {
    const s = customerStats(db, c, now);
    const a = c.addresses[0];
    return [c.name, opts.full ? displayPhone(c.phone) : maskPhone(c.phone), opts.full ? c.email : "", c.groupId ? groups.get(c.groupId) ?? "" : "", c.tags.join("; "), SEGMENT_LABEL[s.segment], s.orders, s.spend, s.average, s.lastAt ? dayKey(s.lastAt) : "", s.points, s.receivable, opts.full && a ? `${a.address}, ${a.city}` : a?.city ?? ""];
  });
  return toCsv([["nama", "telepon", "email", "grup", "tag", "segmen", "jumlah_pesanan", "total_belanja", "rata_rata_pesanan", "pembelian_terakhir", "poin", "piutang", "alamat_utama"], ...rows]);
}
