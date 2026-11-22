import { Plus, Save } from "lucide-react";
import { saveSupplierAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import type { Product, Supplier } from "@/lib/types";

/**
 * Supplier profile form (add and edit). Bank fields are only rendered for roles that manage finance;
 * the action ignores them for other roles too, so a hidden field never clears stored bank data.
 */
export function SupplierForm({ supplier, products, showBank, showSkus = true }: { supplier?: Supplier; products: Product[]; showBank: boolean; showSkus?: boolean }) {
  const k = supplier?.id ?? "new";
  const id = (f: string) => `${k}-${f}`;
  const field = (name: keyof Supplier | "leadTimeDays", label: string, opts: { type?: string; hint?: string; placeholder?: string; wide?: boolean; required?: boolean; inputMode?: "numeric" | "tel" | "email"; value?: string | number; max?: number } = {}) => (
    <div className={opts.wide ? "sm:col-span-2" : undefined}>
      <label htmlFor={id(name)} className="label">{label}</label>
      <input
        id={id(name)}
        name={name}
        type={opts.type ?? "text"}
        inputMode={opts.inputMode}
        required={opts.required}
        min={opts.type === "number" ? 0 : undefined}
        max={opts.max}
        defaultValue={opts.value ?? ((supplier?.[name as keyof Supplier] as string | number | undefined) ?? "")}
        placeholder={opts.placeholder}
        className="input w-full"
        aria-describedby={opts.hint ? id(`${name}-hint`) : undefined}
      />
      {opts.hint && <p id={id(`${name}-hint`)} className="hint">{opts.hint}</p>}
    </div>
  );

  return (
    <ActionForm action={saveSupplierAction} inlineError className="grid gap-3 p-4 sm:grid-cols-2 md:p-5">
      {supplier && <input type="hidden" name="id" value={supplier.id} />}
      {field("name", "Nama pemasok", { required: true, wide: true })}
      {field("contact", "Nama kontak")}
      {field("phone", "Telepon", { type: "tel", inputMode: "tel", placeholder: "0812-3456-7890", hint: "HP atau telepon kantor, mis. (021) 555-0192" })}
      {field("whatsapp", "WhatsApp", { type: "tel", inputMode: "tel", placeholder: "0812-3456-7890", hint: "Nomor HP untuk tombol Kirim via WhatsApp" })}
      {field("email", "Email", { type: "email", inputMode: "email" })}
      {field("address", "Alamat", { wide: true })}
      {field("city", "Kota")}
      {field("npwp", "NPWP (opsional)", { inputMode: "numeric", placeholder: "15 atau 16 digit" })}
      {field("leadTimeDays", "Lead time (hari)", { type: "number", inputMode: "numeric", required: true, max: 365, value: supplier?.leadTimeDays ?? 7, hint: "Dari PO dikirim sampai barang tiba" })}
      {field("paymentTermsDays", "Termin bayar (hari)", { type: "number", inputMode: "numeric", required: true, max: 180, value: supplier?.paymentTermsDays ?? 0, hint: "0 = tunai saat barang tiba, 30 = tempo 30 hari" })}
      {showBank && (
        <>
          {field("bankName", "Bank", { placeholder: "BCA, BRI, Mandiri" })}
          {field("bankAccount", "No. rekening", { inputMode: "numeric" })}
          {field("bankHolder", "Atas nama rekening", { wide: true })}
        </>
      )}
      {field("note", "Catatan", { wide: true, placeholder: "Minimal order, jam operasional" })}
      {showSkus && (
        <fieldset className="sm:col-span-2">
          <input type="hidden" name="skusShown" value="1" />
          <legend className="label">SKU yang dipasok</legend>
          <p className="hint mb-2">Pemasok utama untuk SKU ini di saran restock.</p>
          <div className="grid max-h-56 gap-x-4 overflow-y-auto rounded-md border border-border p-2 sm:grid-cols-2">
            {products.map((p) => (
              <label key={p.sku} className="flex min-h-11 items-center gap-2 rounded-sm px-1 text-sm hover:bg-surface-2 md:min-h-8">
                <input type="checkbox" name="skus" value={p.sku} defaultChecked={supplier?.skus.includes(p.sku)} className="size-4 accent-primary" />
                <span className="min-w-0 truncate"><span className="code">{p.sku}</span> <span className="text-muted">{p.name}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex justify-end sm:col-span-2">
        <SubmitButton className={supplier ? "btn" : "btn-primary"} icon={supplier ? <Save aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}>{supplier ? "Simpan pemasok" : "Tambah pemasok"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
