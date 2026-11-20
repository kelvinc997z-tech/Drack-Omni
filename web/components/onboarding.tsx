import { Check, ChevronRight, Package, Store, Users } from "lucide-react";
import Link from "next/link";

/**
 * First steps for a business without stores or products yet (a freshly registered tenant starts empty).
 * Shown on the Dashboard until a store is connected and a product exists.
 */
export function Onboarding({ business, stores, products, welcome }: { business: string; stores: number; products: number; welcome: boolean }) {
  const steps = [
    { href: "/stores", Icon: Store, title: "Hubungkan toko marketplace", note: "Shopee, TikTok Shop atau Tokopedia. Pesanan dan listing toko masuk otomatis.", done: stores > 0 },
    { href: "/products", Icon: Package, title: "Tambah produk dan stok", note: "Buat master SKU, lalu isi stok per gudang. Stok ini yang dikirim ke setiap listing.", done: products > 0 },
    { href: "/users", Icon: Users, title: "Ajak tim Anda (opsional)", note: "Buat akun Admin, Gudang atau CS dengan akses sesuai tugasnya.", done: false },
  ];
  return (
    <section aria-labelledby="onboarding-title" className="tile mb-6">
      <p className="eyebrow">{welcome ? "Akun bisnis siap" : "Mulai di sini"}</p>
      <h2 id="onboarding-title" className="mt-1 font-serif text-[22px] leading-tight font-bold">
        {welcome ? `Selamat datang di Drack Omni, ${business}` : `Siapkan ${business}`}
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">Data bisnis Anda masih kosong. Tiga langkah ini membuat pesanan dan stok mulai berjalan.</p>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.href}>
            <Link href={s.href} className="card card-lift flex h-full items-start gap-3 p-4">
              <span aria-hidden className={`chip shrink-0 ${s.done ? "text-success" : "text-primary"}`}>
                {s.done ? <Check className="size-5" /> : <s.Icon className="size-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">
                  {i + 1}. {s.title}
                  {s.done && <span className="ml-1 font-normal text-success">(selesai)</span>}
                </span>
                <span className="mt-0.5 block text-xs text-muted">{s.note}</span>
              </span>
              <ChevronRight aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
