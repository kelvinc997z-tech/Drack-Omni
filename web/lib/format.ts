import type { Channel, OrderStatus } from "./types";

export const CHANNEL_LABEL: Record<Channel, string> = {
  shopee: "Shopee",
  tiktok: "TikTok Shop",
  tokopedia: "Tokopedia",
};

export const CHANNEL_COLOR: Record<Channel, string> = {
  shopee: "#ee4d2d",
  tiktok: "#111827",
  tokopedia: "#03ac0e",
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  unpaid: "Belum Bayar",
  to_process: "Perlu Diproses",
  ready_to_ship: "Siap Kirim",
  shipped: "Dalam Pengiriman",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export const STATUS_STYLE: Record<OrderStatus, string> = {
  unpaid: "bg-slate-100 text-slate-700",
  to_process: "bg-amber-100 text-amber-800",
  ready_to_ship: "bg-blue-100 text-blue-800",
  shipped: "bg-indigo-100 text-indigo-800",
  completed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-rose-100 text-rose-700",
};

const idr = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("id-ID");

export const rupiah = (n: number) => idr.format(n);
export const number = (n: number) => num.format(n);

export function dateTime(iso: string) {
  return new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
}

export function dateOnly(iso: string) {
  return new Date(iso).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
}

/** YYYY-MM-DD in Asia/Jakarta. */
export function dayKey(d: Date | string) {
  return new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}
