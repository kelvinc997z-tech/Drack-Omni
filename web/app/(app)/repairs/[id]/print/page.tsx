import { notFound } from "next/navigation";
import { PrintButton } from "@/components/fulfilment/print-button";
import { SalesDocument } from "@/components/sales/document";
import { PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { businessNameOf } from "@/lib/auth/tenants";
import { getDB } from "@/lib/data";
import { dateOnly } from "@/lib/format";
import { displayPhone, maskPhone } from "@/lib/sales/customers";
import { salesList } from "@/lib/sales/store";
import { REPAIR_STATUS_LABEL, repairCharges } from "@/lib/service/repairs";

export const metadata = { title: "Struk servis | Drack Omni" };

export default async function RepairPrint({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role, tenantId } = await requireAccess("repairs.view");
  const db = await getDB();
  const t = salesList(db, "repairs").find((x) => x.id === id);
  if (!t) notFound();
  const ch = repairCharges(db, t);
  const lines = [
    ...t.parts.map((p) => ({ name: db.products.find((x) => x.sku === p.sku)?.name ?? p.sku, sku: p.sku, qty: p.qty, price: t.warranty ? 0 : p.price })),
    ...(t.serviceFee > 0 ? [{ name: "Jasa servis", sku: "", qty: 1, price: t.serviceFee }] : []),
  ];
  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print">
        <PageHeader title="Struk servis" subtitle="Serahkan ke pelanggan sebagai tanda terima barang." back={{ href: `/repairs/${t.id}`, label: `Kembali ke ${t.number}` }} actions={<PrintButton label="Cetak / Unduh PDF" />} />
      </div>
      <SalesDocument
        kind="Tanda terima servis"
        number={t.number}
        status={REPAIR_STATUS_LABEL[t.status]}
        seller={businessNameOf(tenantId) || db.settings.businessName || "-"}
        party={{ label: "Pelanggan", name: t.customerName, lines: [t.customerPhone ? (can(role, "customers.view") ? displayPhone(t.customerPhone) : maskPhone(t.customerPhone)) : ""] }}
        meta={[["Diterima", dateOnly(`${t.receivedDate}T12:00:00+07:00`)], ["Barang", `${t.productName}${t.serial ? ` (SN ${t.serial})` : ""}`], ["Jenis", t.warranty ? "Klaim garansi" : "Servis berbayar"]]}
        lines={lines}
        totals={{ gross: ch.net, discounts: [], tax: ch.tax, shipping: 0, total: ch.total }}
        notes={<><p>Keluhan: {t.complaint}</p>{t.diagnosis && <p>Diagnosis: {t.diagnosis}</p>}<p>Bawa tanda terima ini saat mengambil barang.</p></>}
      />
    </div>
  );
}
