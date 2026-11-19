import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY, LEGAL_EMAIL, LegalList, LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Syarat Layanan | Drack Omni",
  description: `Syarat penggunaan Drack Omni, ERP omnichannel untuk seller Shopee, TikTok Shop, dan Tokopedia, oleh ${COMPANY}.`,
  alternates: { canonical: "/syarat-layanan" },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Syarat Layanan"
      updated="19 November 2026"
      intro={
        <p>
          Syarat ini mengatur penggunaan Drack Omni (drack.online), layanan yang dioperasikan oleh <b>{COMPANY}</b> (&ldquo;kami&rdquo;). Dengan membuat akun atau memakai layanan, Anda menyetujui syarat ini dan <Link href="/kebijakan-privasi" className="font-semibold text-primary hover:underline">Kebijakan Privasi</Link>.
        </p>
      }
    >
      <LegalSection id="layanan" title="1. Layanan">
        <p>
          Drack Omni membantu seller mengelola pesanan, stok, listing, pengiriman, dan laporan dari toko Shopee, TikTok Shop, dan Tokopedia dalam satu dashboard. Fitur dapat berubah seiring pengembangan.
        </p>
      </LegalSection>

      <LegalSection id="akun" title="2. Akun dan akses">
        <LegalList
          items={[
            "Owner toko bertanggung jawab atas akun staf yang dibuatnya dan peran yang diberikan.",
            "Jaga kerahasiaan password. Beri tahu kami bila ada dugaan akses tanpa izin.",
            "Data yang Anda masukkan harus benar dan Anda berhak memakainya.",
          ]}
        />
      </LegalSection>

      <LegalSection id="marketplace" title="3. Koneksi marketplace">
        <LegalList
          items={[
            "Dengan menghubungkan toko, Anda memberi izin kepada Drack Omni untuk membaca listing dan pesanan serta mengubah stok dan mengatur pengiriman di toko itu melalui API resmi marketplace.",
            "Anda tetap terikat pada ketentuan masing-masing marketplace. Kami tidak berafiliasi dengan Shopee, TikTok Shop, atau Tokopedia kecuali sebagai pengguna API mereka.",
            "Ketersediaan API, batas pemanggilan, dan perubahan dari marketplace di luar kendali kami dan dapat menunda sinkronisasi.",
            "Anda dapat memutus toko kapan saja di halaman Toko Terhubung atau mencabut izin dari pengaturan marketplace.",
          ]}
        />
      </LegalSection>

      <LegalSection id="tanggung-jawab" title="4. Tanggung jawab seller">
        <LegalList
          items={[
            "Periksa mapping listing ke SKU dan jumlah stok sebelum mengaktifkan sinkron otomatis. Stok yang dikirim ke marketplace mengikuti data stok di Drack Omni.",
            "Pakai data pembeli hanya untuk memenuhi pesanan, sesuai ketentuan marketplace dan peraturan pelindungan data pribadi.",
            "Jangan memakai layanan untuk kegiatan yang melanggar hukum atau mengganggu sistem.",
          ]}
        />
      </LegalSection>

      <LegalSection id="ketersediaan" title="5. Ketersediaan dan batasan">
        <p>
          Kami berupaya menjaga layanan tetap tersedia dan akurat, tetapi layanan diberikan sebagaimana adanya, tanpa jaminan bebas gangguan atau bebas kesalahan. Sejauh diizinkan hukum, kami tidak bertanggung jawab atas kerugian tidak langsung, termasuk kehilangan penjualan akibat gangguan marketplace, jaringan, atau data yang dimasukkan secara keliru.
        </p>
      </LegalSection>

      <LegalSection id="data" title="6. Data Anda">
        <p>
          Data toko dan pesanan tetap milik seller. Cara kami memproses, menyimpan, dan menghapusnya dijelaskan di <Link href="/kebijakan-privasi" className="font-semibold text-primary hover:underline">Kebijakan Privasi</Link>.
        </p>
      </LegalSection>

      <LegalSection id="pengakhiran" title="7. Pengakhiran">
        <p>
          Anda dapat berhenti memakai layanan kapan saja. Kami dapat menangguhkan akses bila syarat ini dilanggar atau bila diwajibkan hukum, dengan pemberitahuan bila memungkinkan.
        </p>
      </LegalSection>

      <LegalSection id="perubahan" title="8. Perubahan syarat">
        <p>Kami dapat memperbarui syarat ini. Tanggal di bagian atas menunjukkan versi terakhir; perubahan penting akan diberitahukan melalui aplikasi atau email.</p>
      </LegalSection>

      <LegalSection id="hukum" title="9. Hukum yang berlaku dan kontak">
        <p>Syarat ini tunduk pada hukum Republik Indonesia. Perselisihan diselesaikan terlebih dahulu secara musyawarah.</p>
        <p>
          Pertanyaan: <a href={`mailto:${LEGAL_EMAIL}`} className="font-semibold text-primary hover:underline">{LEGAL_EMAIL}</a> ({COMPANY}).
        </p>
      </LegalSection>
    </LegalPage>
  );
}
