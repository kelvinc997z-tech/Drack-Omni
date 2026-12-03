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
import { quoteTotals } from "@/lib/sales/quotes";
import { salesList, taxOf } from "@/lib/sales/store";

export const metadata = { title: "Cetak penawaran | Drack Omni" };

export default async function QuotePrint({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenantId } = await requireAccess("quotes.manage");
  const db = await getDB();
  const q = salesList(db, "quotes").find((x) => x.id === id);
  if (!q) notFound();
  const c = salesList(db, "customers").find((x) => x.id === q.customerId);
  const t = quoteTotals(q, q.tax);
  const tax = taxOf(db);
  const a = c?.addresses[0];
  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print">
        <PageHeader title="Cetak penawaran" subtitle="Untuk PDF, pilih Simpan sebagai PDF di dialog cetak." back={{ href: `/sales/quotes/${q.id}`, label: `Kembali ke ${q.number}` }} actions={<PrintButton label="Cetak / Unduh PDF" />} />
      </div>
      <SalesDocument
        kind="Penawaran"
        number={q.number}
        status={q.status === "cancelled" ? "Dibatalkan" : undefined}
        seller={businessNameOf(tenantId) || db.settings.businessName || "-"}
        sellerNpwp={tax.pkp && tax.npwp ? formatNpwp(tax.npwp) : undefined}
        party={{ label: "Kepada", name: c?.name ?? "-", lines: [a ? `${a.address}${a.city ? `, ${a.city}` : ""}` : "", c?.phone ? displayPhone(c.phone) : ""] }}
        meta={[["Tanggal", dateOnly(q.createdAt)], ["Berlaku sampai", dateOnly(`${q.validUntil}T12:00:00+07:00`)]]}
        lines={q.lines}
        totals={{ gross: t.gross, discounts: t.discount ? [{ label: "Diskon", amount: t.discount }] : [], tax: t.tax, shipping: q.shippingFee, total: t.total }}
        notes={<>{q.note && <p>Catatan: {q.note}</p>}<p>Harga berlaku sampai tanggal di atas dan dapat berubah setelahnya. Stok dipesan saat penawaran dikonfirmasi.</p></>}
      />
    </div>
  );
}
