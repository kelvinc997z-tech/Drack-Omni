import { dateOnly, rupiah } from "../format";
import type { DB, PurchaseOrder, Supplier } from "../types";
import { orderedValueOf, termsOf } from "./payables";
import { termsLabel } from "./supplier-profile";
import { describeLineQty, lineInUnit, lineValue, packCostOf } from "./uom";

// Text for sending a PO to the supplier by WhatsApp (wa.me) or email (mailto:). Pure. The message carries
// the order itself only: no link into the app, no internal notes beyond the PO note.

/** Plain spaces instead of the no-break space Intl puts after "Rp", so the text reads the same everywhere. */
const plain = (s: string) => s.replace(/[  ]/g, " ");

export function poMessage(db: DB, po: PurchaseOrder, supplier: Supplier | undefined, business: string) {
  const name = (sku: string) => db.products.find((p) => p.sku === sku)?.name ?? sku;
  const lines = po.lines.map((l, i) => {
    const pack = lineInUnit(l);
    // Bought per purchase unit: "x 2 karton (48 pcs) @ Rp100.000/karton".
    if (pack) return `${i + 1}. ${name(l.sku)} (${l.sku}) x ${describeLineQty(db, l)} @ ${rupiah(packCostOf(l))}/${pack.unit} = ${rupiah(lineValue(l.qty, l.unitCost))}`;
    return `${i + 1}. ${name(l.sku)} (${l.sku}) x ${l.qty} @ ${rupiah(l.unitCost)} = ${rupiah(lineValue(l.qty, l.unitCost))}`;
  });
  const qty = po.lines.reduce((a, l) => a + l.qty, 0);
  const out = [
    `Halo ${supplier?.contact || supplier?.name || ""},`.replace(" ,", ","),
    "",
    `Pesanan pembelian ${po.number} dari ${business}:`,
    ...lines,
    "",
    `Total: ${qty} unit, ${rupiah(orderedValueOf(po))}`,
    po.expectedAt ? `Mohon dikirim paling lambat ${dateOnly(po.expectedAt)}.` : null,
    `Pembayaran: ${termsLabel(termsOf(po, supplier))}.`,
    po.note ? `Catatan: ${po.note}` : null,
    "",
    "Mohon konfirmasi ketersediaan barang. Terima kasih.",
  ].filter((l): l is string => l !== null);
  return plain(out.join("\n"));
}

export function poSubject(po: PurchaseOrder, business: string) {
  return plain(`Pesanan pembelian ${po.number} - ${business}`);
}

/** https://wa.me/<62…>?text=<encoded>. `number` is already normalized (digits, 62 prefix). */
export function waLink(number: string, text: string) {
  if (!/^62\d{8,13}$/.test(number)) throw new Error("Nomor WhatsApp tidak valid");
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/** mailto: with subject and body; line breaks become CRLF as RFC 6068 asks. */
export function mailtoLink(email: string, subject: string, body: string) {
  if (!/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email)) throw new Error("Email tidak valid");
  const enc = (s: string) => encodeURIComponent(s.replace(/\r?\n/g, "\r\n"));
  return `mailto:${email}?subject=${enc(subject)}&body=${enc(body)}`;
}
