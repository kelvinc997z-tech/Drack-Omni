import type { Metadata } from "next";
import { COMPANY, LEGAL_EMAIL, LegalList, LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Kebijakan Privasi | Drack Omni",
  description: `Data apa yang diproses Drack Omni, untuk apa, di mana disimpan, dan bagaimana menghapusnya. Dioperasikan oleh ${COMPANY}.`,
  alternates: { canonical: "/kebijakan-privasi" },
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Kebijakan Privasi"
      updated="19 November 2026"
      intro={
        <>
          <p>
            Drack Omni (drack.online) adalah aplikasi back-office untuk seller Shopee, TikTok Shop, dan Tokopedia, dioperasikan oleh <b>{COMPANY}</b> (&ldquo;kami&rdquo;). Kebijakan ini menjelaskan data apa yang kami proses saat seller memakai Drack Omni, untuk apa, di mana data disimpan, dan bagaimana data dihapus.
          </p>
          <p>
            Dalam hubungan dengan data pembeli yang datang dari marketplace, seller adalah pihak yang menentukan tujuan pemrosesan, dan kami memproses data itu atas nama seller untuk menjalankan layanan.
          </p>
        </>
      }
    >
      <LegalSection id="data" title="1. Data yang kami proses">
        <LegalList
          items={[
            <><b>Akun pengguna:</b> nama, alamat email, peran (Owner, Admin, Gudang, CS), dan password yang disimpan dalam bentuk hash. Tidak ada password yang disimpan dalam bentuk teks biasa.</>,
            <><b>Koneksi toko:</b> ID toko, nama toko, serta token akses dan refresh token yang diberikan marketplace saat seller mengotorisasi Drack Omni. Token dipakai hanya untuk memanggil API marketplace atas nama toko itu.</>,
            <><b>Data dari marketplace:</b> listing produk (judul, harga, stok, SKU), pesanan (nomor pesanan, isi pesanan, harga, ongkos kirim, status, kurir, nomor resi), serta data pembeli yang menyertai pesanan, yaitu nama dan kota/alamat penerima.</>,
            <><b>Data operasional yang dimasukkan seller:</b> produk dan SKU, stok per gudang, pembelian, retur, pengeluaran, dan catatan pesanan.</>,
            <><b>Data teknis:</b> cookie sesi untuk menjaga Anda tetap masuk, dan log sinkronisasi (waktu, toko, hasil). Kami tidak memakai cookie iklan atau pelacak pihak ketiga.</>,
          ]}
        />
      </LegalSection>

      <LegalSection id="tujuan" title="2. Untuk apa data dipakai">
        <p>Data dipakai hanya untuk menjalankan fitur Drack Omni bagi seller yang bersangkutan:</p>
        <LegalList
          items={[
            "menarik dan menampilkan pesanan, mengatur pengiriman, mencetak label dan picking list;",
            "menghitung stok dan mengirim jumlah stok yang tersedia ke setiap listing marketplace;",
            "laporan penjualan, pencairan dana, dan laba rugi untuk seller itu sendiri;",
            "keamanan akun, pencegahan penyalahgunaan, dan penanganan gangguan.",
          ]}
        />
        <p>
          Data pembeli dari marketplace dipakai <b>semata-mata untuk memenuhi pesanan</b> (pengemasan, pengiriman, retur, dan pembukuan seller). Kami tidak memakainya untuk pemasaran, profiling, atau tujuan lain.
        </p>
      </LegalSection>

      <LegalSection id="berbagi" title="3. Berbagi data">
        <p>
          <b>Kami tidak menjual data</b> dan tidak menyewakan atau memberikannya kepada pengiklan. Data hanya dikirim ke:
        </p>
        <LegalList
          items={[
            "marketplace yang dihubungkan seller (Shopee, TikTok Shop, Tokopedia), melalui API resmi mereka, untuk menjalankan fitur di atas;",
            "penyedia infrastruktur yang menjalankan aplikasi (lihat bagian 4), yang memproses data atas instruksi kami;",
            "pihak berwenang bila diwajibkan oleh peraturan perundang-undangan.",
          ]}
        />
      </LegalSection>

      <LegalSection id="penyimpanan" title="4. Tempat penyimpanan">
        <p>
          Aplikasi berjalan di Cloudflare Workers, dan data disimpan di database Cloudflare D1. Pusat data Cloudflare dapat berada di luar Indonesia. Koneksi ke aplikasi dan ke API marketplace memakai HTTPS.
        </p>
      </LegalSection>

      <LegalSection id="retensi" title="5. Masa simpan dan penghapusan">
        <LegalList
          items={[
            <>Saat seller memutus toko di halaman Toko Terhubung, token toko dan listing toko itu dihapus dari Drack Omni, sehingga kami tidak lagi bisa mengakses toko tersebut. Seller juga dapat mencabut izin aplikasi dari pengaturan di marketplace.</>,
            <>Pesanan yang sudah ditarik tetap tersimpan sebagai catatan pembukuan seller selama akun aktif, kecuali seller meminta penghapusan.</>,
            <>Bila seller berhenti memakai layanan dan meminta penghapusan, kami menghapus data akun, toko, dan pesanan seller tersebut dalam waktu yang wajar, kecuali data yang wajib kami simpan menurut hukum.</>,
            <>Log sinkronisasi dibatasi pada 500 entri terakhir.</>,
          ]}
        />
      </LegalSection>

      <LegalSection id="keamanan" title="6. Keamanan">
        <LegalList
          items={[
            "token marketplace dienkripsi saat disimpan (AES-GCM) dan tidak pernah dikirim ke browser;",
            "password disimpan sebagai hash, sesi login ditandatangani, dan akses dibatasi per peran pengguna;",
            "koneksi memakai HTTPS.",
          ]}
        />
        <p>Tidak ada sistem yang sepenuhnya bebas risiko. Bila terjadi insiden yang memengaruhi data Anda, kami akan memberi tahu seller yang terdampak sesuai ketentuan yang berlaku.</p>
      </LegalSection>

      <LegalSection id="hak" title="7. Hak Anda">
        <p>
          Sesuai Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi, Anda dapat meminta akses, perbaikan, atau penghapusan data pribadi Anda, serta menarik persetujuan. Pembeli yang datanya berasal dari pesanan marketplace dapat menghubungi seller yang bersangkutan, atau kami melalui alamat di bawah, dan kami akan membantu seller menindaklanjutinya.
        </p>
      </LegalSection>

      <LegalSection id="perubahan" title="8. Perubahan kebijakan">
        <p>Kami dapat memperbarui kebijakan ini. Tanggal di bagian atas menunjukkan versi terakhir; perubahan penting akan diberitahukan kepada pengguna melalui aplikasi atau email.</p>
      </LegalSection>

      <LegalSection id="kontak" title="9. Hukum yang berlaku dan kontak">
        <p>Kebijakan ini tunduk pada hukum Republik Indonesia.</p>
        <p>
          Pertanyaan atau permintaan terkait privasi: <a href={`mailto:${LEGAL_EMAIL}`} className="font-semibold text-primary hover:underline">{LEGAL_EMAIL}</a> ({COMPANY}).
        </p>
      </LegalSection>
    </LegalPage>
  );
}
