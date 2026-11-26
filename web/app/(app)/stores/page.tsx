import { CircleCheck, CircleX, Download, Plug, RefreshCw, Unplug } from "lucide-react";
import { addStoreAction, checkTiktokKeysAction, importListingsAction, pullOrdersAction, removeStoreAction, setStoreChannelAction, toggleAutoSyncAction, wipeDemoDataAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, ChannelBadge, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { hasDemoData, syncable } from "@/lib/erp";
import { CHANNEL_KEYS, channelReady, KEY_OWNER, MARKETPLACE_MODE, missingKeys } from "@/lib/marketplaces";
import { dateTime, number } from "@/lib/format";
import type { Channel } from "@/lib/types";

const CONNECT: { channel: Channel; label: string }[] = [
  { channel: "shopee", label: "Hubungkan Shopee" },
  { channel: "tiktok", label: "Hubungkan TikTok Shop" },
  { channel: "tokopedia", label: "Hubungkan Tokopedia" },
];

/** "Cek koneksi API" rows: TikTok Shop and Tokopedia share one app, so one row. */
const KEY_ROWS: { channel: Channel; label: string }[] = [
  { channel: "shopee", label: "Shopee" },
  { channel: "tiktok", label: "TikTok Shop / Tokopedia" },
];

/** Note id explaining why a connect button is disabled (Tokopedia shares the TikTok keys). */
const keysNoteId = (channel: Channel) => `keys-missing-${KEY_OWNER[channel] === "Shopee" ? "shopee" : "tiktok"}`;

export default async function StoresPage() {
  const { role } = await requireAccess("stores.manage");
  const db = await getDB();
  const live = MARKETPLACE_MODE === "live";
  const owner = role === "owner";
  const demoLeft = live && hasDemoData(db);
  const logs = db.syncLogs.slice(-40).reverse();
  return (
    <>
      <PageHeader title="Toko Terhubung" subtitle="Kelola koneksi ke Shopee, TikTok Shop dan Tokopedia" />

      {db.stores.length === 0 ? (
        <div className="card">
          <Empty icon={<Plug aria-hidden />} title="Belum ada toko terhubung">{live ? "Hubungkan toko pertama lewat tombol di bawah untuk mulai menarik pesanan." : "Hubungkan toko pertama lewat formulir di bawah untuk mulai menarik pesanan."}</Empty>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {db.stores.map((s) => {
            const ok = s.status === "connected";
            return (
              <li key={s.id} className="card card-lift flex flex-col p-4 md:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <ChannelBadge channel={s.channel} />
                    <h2 className="mt-1.5 truncate font-semibold">{s.name}</h2>
                    <div className="code text-muted">Shop ID {s.externalShopId}</div>
                  </div>
                  <span className={`tag shrink-0 ${ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
                    {ok ? <CircleCheck aria-hidden className="size-3.5" /> : <CircleX aria-hidden className="size-3.5" />}
                    {ok ? "Terhubung" : "Token kedaluwarsa"}
                  </span>
                </div>
                {live && !s.accessToken && (
                  <p role="note" className="mt-3 rounded-md border border-border bg-surface-2 px-3 py-2 text-xs text-muted">Toko demo: tidak disinkron ke marketplace di mode live.</p>
                )}
                {live && s.accessToken && missingKeys(s.channel).length > 0 && (
                  <p role="note" className="mt-3 rounded-md border border-warning/25 bg-warning-soft px-3 py-2 text-xs text-warning">Kunci {KEY_OWNER[s.channel]} belum diatur: toko ini dilewati saat sinkron.</p>
                )}
                {!ok && (
                  <div role="note" className="mt-3 rounded-md border border-danger/25 bg-danger-soft px-3 py-2 text-xs">
                    <p className="text-fg">Sinkron toko ini berhenti sampai toko disambungkan ulang.{s.tokenError && <span className="mt-0.5 block text-muted">{s.tokenError}</span>}</p>
                    {MARKETPLACE_MODE === "live" && (
                      <form action={`/api/auth/${s.channel}`} className="mt-2">
                        <button className="btn btn-sm">Sambungkan ulang</button>
                      </form>
                    )}
                  </div>
                )}
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
                  <div><dt className="text-muted">Listing</dt><dd className="mt-0.5 text-sm font-semibold tabular-nums">{number(db.listings.filter((l) => l.storeId === s.id).length)}</dd></div>
                  <div><dt className="text-muted">Sinkron terakhir</dt><dd className="mt-0.5 text-sm font-semibold">{s.lastSyncAt ? dateTime(s.lastSyncAt) : "Belum pernah"}</dd></div>
                </dl>
                <div className="mt-4 flex flex-1 flex-wrap items-end gap-2">
                  {/* Live mode: only stores the sync talks to (OAuth token, keys set, not expired). */}
                  {(!live || syncable(s)) && (
                    <ActionForm action={pullOrdersAction}>
                      <input type="hidden" name="storeId" value={s.id} />
                      <SubmitButton className="btn" icon={<RefreshCw aria-hidden className="size-4" />}>Tarik pesanan</SubmitButton>
                    </ActionForm>
                  )}
                  {live && syncable(s) && (
                    <ActionForm action={importListingsAction}>
                      <input type="hidden" name="storeId" value={s.id} />
                      <SubmitButton className="btn" icon={<Download aria-hidden className="size-4" />}>Impor listing</SubmitButton>
                    </ActionForm>
                  )}
                  <ActionForm action={toggleAutoSyncAction}>
                    <input type="hidden" name="storeId" value={s.id} />
                    <input type="hidden" name="on" value={s.autoSync ? "0" : "1"} />
                    <SubmitButton className="btn" aria-label={`Auto-sync stok: ${s.autoSync ? "ON" : "OFF"}. Tekan untuk ${s.autoSync ? "mematikan" : "menyalakan"}.`}>
                      <span aria-hidden className={`relative inline-block h-4 w-7 rounded-full transition-colors duration-150 ${s.autoSync ? "bg-success" : "bg-border-strong"}`}>
                        <span className={`absolute top-0.5 size-3 rounded-full bg-surface transition-[left] duration-150 ${s.autoSync ? "left-3.5" : "left-0.5"}`} />
                      </span>
                      Auto-sync stok: {s.autoSync ? "ON" : "OFF"}
                    </SubmitButton>
                  </ActionForm>
                  {live && s.accessToken && s.channel !== "shopee" && (
                    <ActionForm action={setStoreChannelAction} className="flex gap-1.5">
                      <input type="hidden" name="storeId" value={s.id} />
                      <label htmlFor={`ch-${s.id}`} className="sr-only">Channel {s.name}</label>
                      <select id={`ch-${s.id}`} name="channel" defaultValue={s.channel} className="input md:min-h-8 md:text-xs">
                        <option value="tiktok">TikTok Shop</option>
                        <option value="tokopedia">Tokopedia</option>
                      </select>
                      <SubmitButton className="btn btn-sm">Ganti channel</SubmitButton>
                    </ActionForm>
                  )}
                  <ActionForm action={removeStoreAction} confirm={`Putuskan ${s.name}? Listing toko ini akan dihapus dari ERP.`} className="ml-auto">
                    <input type="hidden" name="storeId" value={s.id} />
                    <SubmitButton className="btn-ghost text-danger! hover:bg-danger-soft!" icon={<Unplug aria-hidden className="size-4" />}>Putuskan</SubmitButton>
                  </ActionForm>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <Card title="Hubungkan toko baru">
          {MARKETPLACE_MODE === "live" ? (
            <div className="space-y-3 p-4 md:p-5 text-sm">
              <p className="text-muted">Pilih marketplace untuk membuka halaman otorisasi seller:</p>
              <ul className="flex flex-wrap gap-2">
                {CONNECT.map(({ channel, label }) => (
                  <li key={channel}>
                    {missingKeys(channel).length === 0 ? (
                      <form action={`/api/auth/${channel}`}><button className="btn">{label}</button></form>
                    ) : (
                      <button type="button" className="btn" disabled aria-describedby={keysNoteId(channel)}>{label}</button>
                    )}
                  </li>
                ))}
              </ul>
              {KEY_ROWS.map(({ channel }) => {
                const missing = missingKeys(channel);
                return missing.length > 0 && (
                  <p key={channel} id={keysNoteId(channel)} className="text-xs text-warning">
                    Kunci {KEY_OWNER[channel]} belum diatur. Tambahkan {missing.join(", ")} sebagai Secret di Cloudflare.
                  </p>
                );
              })}
              <p className="text-xs text-muted">TikTok Shop dan Tokopedia memakai satu aplikasi TikTok. Channel setiap toko dibaca dari data toko; kalau keliru, ganti di kartu toko.</p>
            </div>
          ) : (
            <ActionForm action={addStoreAction} inlineError className="flex flex-wrap items-end gap-3 p-4 md:p-5">
              <div className="max-sm:w-full">
                <label htmlFor="st-channel" className="label">Marketplace</label>
                <select id="st-channel" name="channel" className="input w-full">
                  <option value="shopee">Shopee</option>
                  <option value="tiktok">TikTok Shop</option>
                  <option value="tokopedia">Tokopedia</option>
                </select>
              </div>
              <div className="min-w-48 flex-1">
                <label htmlFor="st-name" className="label">Nama toko</label>
                <input id="st-name" name="name" required className="input w-full" placeholder="Toko Cabang 2" />
              </div>
              <SubmitButton className="btn-primary max-sm:w-full">Hubungkan (demo)</SubmitButton>
              <p className="w-full text-xs text-muted">Mode demo: toko disimulasikan. Set <code className="code rounded-sm bg-surface-2 px-1">MARKETPLACE_MODE=live</code> dan kredensial partner untuk OAuth asli.</p>
            </ActionForm>
          )}
        </Card>
        <Card title="Log sinkronisasi" description="40 aktivitas terakhir">
          {logs.length === 0 ? (
            <Empty title="Belum ada aktivitas">Log muncul setelah pesanan ditarik atau stok disinkron.</Empty>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              <table className="table">
                <thead className="sr-only"><tr><th>Waktu</th><th>Hasil</th><th>Toko</th><th>Pesan</th></tr></thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="w-28 text-xs whitespace-nowrap text-muted">{dateTime(l.at)}</td>
                      <td className="w-6">
                        {l.ok ? <CircleCheck aria-hidden className="size-4 text-success" /> : <CircleX aria-hidden className="size-4 text-danger" />}
                        <span className="sr-only">{l.ok ? "Berhasil" : "Gagal"}</span>
                      </td>
                      <td className="text-xs whitespace-nowrap">{l.storeId ? db.stores.find((s) => s.id === l.storeId)?.name ?? "Toko dihapus" : "Sistem"}</td>
                      <td className="text-xs">{l.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <Card title="Cek koneksi API" description="Hanya nama secret; nilainya tidak pernah ditampilkan">
          <div className="space-y-3 p-4 md:p-5 text-sm">
            <ul className="space-y-2">
              {KEY_ROWS.map(({ channel, label }) => {
                const missing = missingKeys(channel);
                return (
                  <li key={channel} className="flex items-start gap-2">
                    {missing.length ? <CircleX aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" /> : <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />}
                    <span className="min-w-0 flex-1">
                      <b className="font-semibold">{label}:</b> {missing.length ? "belum diatur" : "kunci terpasang"}{" "}
                      <span className="mt-0.5 flex flex-wrap gap-x-2">{(missing.length ? missing : CHANNEL_KEYS[channel]).map((k) => <code key={k} className="code [overflow-wrap:anywhere]">{k}</code>)}</span>
                    </span>
                  </li>
                );
              })}
              {(["TOKEN_ENC_KEY", "CRON_SECRET"] as const).map((k) => (
                <li key={k} className="flex items-start gap-2">
                  {process.env[k] ? <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" /> : <CircleX aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />}
                  <span><code className="code">{k}</code> {process.env[k] ? "terpasang" : "belum diatur"}</span>
                </li>
              ))}
            </ul>
            {!live && <p className="text-xs text-muted">Mode demo: kunci belum dipakai sampai MARKETPLACE_MODE diubah ke live.</p>}
            {channelReady("tiktok") && (
              <ActionForm action={checkTiktokKeysAction} inlineError className="space-y-2">
                <SubmitButton className="btn">Uji kunci TikTok</SubmitButton>
                <p className="text-xs text-muted">Menukar kode otorisasi palsu ke TikTok. Tidak mengubah apa pun; jawabannya menunjukkan apakah app key dan secret diterima.</p>
              </ActionForm>
            )}
          </div>
        </Card>
        {owner && demoLeft && (
          <Card title="Hapus data demo & mulai data asli">
            <ActionForm action={wipeDemoDataAction} confirm="Hapus semua data demo? Tindakan ini tidak bisa dibatalkan." inlineError className="space-y-3 p-4 md:p-5 text-sm">
              <p className="text-muted">Menghapus toko demo (tanpa OAuth) beserta listing dan pesanannya, produk dan stok contoh, riwayat stok, serta contoh retur, pembelian dan keuangan. Pengguna, pengaturan, gudang, toko yang dihubungkan lewat OAuth, dan data yang Anda buat sendiri tetap ada.</p>
              <div>
                <label htmlFor="wipe-confirm" className="label">Ketik HAPUS DEMO untuk konfirmasi</label>
                <input id="wipe-confirm" name="confirm" required autoComplete="off" className="input w-full max-w-64" />
              </div>
              <SubmitButton className="btn-danger">Hapus data demo</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
