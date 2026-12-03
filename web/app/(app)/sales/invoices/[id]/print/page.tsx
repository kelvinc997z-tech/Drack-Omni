import { notFound } from "next/navigation";
import { PrintButton } from "@/components/fulfilment/print-button";
import { SalesDocument } from "@/components/sales/document";
import { PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { businessNameOf } from "@/lib/auth/tenants";
import { getDB } from "@/lib/data";
import { dateOnly } from "@/lib/format";
import { formatNpwp } from "@/lib/inventory/supplier-profile";
import { displayPhone } from "@/lib/sales/customers";
import { paidOf } from "@/lib/sales/invoices";
import { salesList, taxOf } from "@/lib/sales/store";

export const metadata = { title: "Cetak faktur | Drack Omni" };
const d = (ymd: string) => dateOnly(`${ymd}T12:00:00+07:00`);

export default async function InvoicePrint({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenantId } = await requireAccess("invoices.manage");
  const db = await getDB();
  const inv = salesList(db, "invoices").find((x) => x.id === id);
  if (!inv) notFound();
  const c = inv.customerId ? salesList(db, "customers").find((x) => x.id === inv.customerId) : undefined;
  const order = db.orders.find((o) => o.id === inv.orderId);
  const tax = taxOf(db);
  const a = c?.addresses[0];
  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print">
        <PageHeader title="Cetak faktur" subtitle="Untuk PDF, pilih Simpan sebagai PDF di dialog cetak." back={{ href: `/sales/invoices/${inv.id}`, label: `Kembali ke ${inv.number}` }} actions={<PrintButton label="Cetak / Unduh PDF" />} />
      </div>
      <SalesDocument
        kind="Faktur"
        number={inv.number}
        status={inv.voidedAt ? "Dibatalkan" : undefined}
        seller={businessNameOf(tenantId) || db.settings.businessName || "-"}
        sellerNpwp={tax.pkp && tax.npwp ? formatNpwp(tax.npwp) : undefined}
        party={{ label: "Ditagihkan kepada", name: inv.customerName, lines: [a ? `${a.address}${a.city ? `, ${a.city}` : ""}` : order?.buyerAddress ?? "", c?.phone ? displayPhone(c.phone) : "", c?.npwp ? `NPWP/NIK ${c.npwp}` : ""] }}
        meta={[["Tanggal", d(inv.issueDate)], ["Jatuh tempo", d(inv.dueDate)], ["Pesanan", order?.externalOrderId ?? "-"]]}
        lines={inv.lines}
        totals={{ gross: inv.gross, discounts: inv.discount ? [{ label: "Diskon", amount: inv.discount }] : [], tax: order?.sales?.tax ? { ...order.sales.tax, dpp: inv.dpp, ppn: inv.ppn } : undefined, shipping: inv.shippingFee, total: inv.total, paid: paidOf(inv) }}
        notes={<p>Faktur penjualan, bukan faktur pajak. Mohon bayar sebelum jatuh tempo dan sebutkan nomor faktur saat transfer.</p>}
      />
    </div>
  );
}
