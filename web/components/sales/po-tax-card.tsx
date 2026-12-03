import { Landmark } from "lucide-react";
import { setPoTaxAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card } from "@/components/ui";
import { rupiah } from "@/lib/format";
import { computeTax } from "@/lib/sales/tax";
import type { PurchaseOrder } from "@/lib/types";

/** PPN masukan of a PO: whether its unit costs include PPN, and the supplier's tax invoice number. */
export function PoTaxCard({ po, defaultRate, canEdit }: { po: PurchaseOrder; defaultRate: number; canEdit: boolean }) {
  const received = po.receipts.reduce((a, r) => a + r.lines.reduce((b, l) => b + l.qty * l.unitCost, 0), 0);
  const t = po.ppnRate ? computeTax(received, { rate: po.ppnRate, inclusive: true }) : null;
  return (
    <Card icon={<Landmark />} title="PPN masukan" description={t ? `PPN dari barang diterima: ${rupiah(t.ppn)} (DPP ${rupiah(t.dpp)}). Masuk rekap PPN.` : "Centang bila harga beli di PO ini sudah termasuk PPN dari pemasok PKP."} className="mt-4">
      <ActionForm action={setPoTaxAction} inlineError className="flex flex-wrap items-end gap-3 p-4 md:p-5">
        <input type="hidden" name="id" value={po.id} />
        <fieldset disabled={!canEdit} className="contents">
          <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-9"><input type="checkbox" name="ppn" value="1" defaultChecked={!!po.ppnRate} className="size-4 accent-primary" /> Harga termasuk PPN</label>
          <div className="w-28"><label htmlFor="po-ppn-rate" className="label">Tarif (%)</label><input id="po-ppn-rate" name="rate" inputMode="decimal" defaultValue={po.ppnRate ?? defaultRate} className="input w-full" /></div>
          <div className="min-w-48 flex-1"><label htmlFor="po-ppn-no" className="label">No. faktur pajak pemasok</label><input id="po-ppn-no" name="taxInvoiceNo" defaultValue={po.taxInvoiceNo ?? ""} className="input w-full" /></div>
        </fieldset>
        {canEdit && <SubmitButton className="btn">Simpan</SubmitButton>}
      </ActionForm>
    </Card>
  );
}
