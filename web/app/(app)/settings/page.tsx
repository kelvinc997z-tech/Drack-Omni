import { RotateCcw } from "lucide-react";
import { renameBusinessAction, resetDemoAction, saveSettingsAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { businessNameOf } from "@/lib/auth/tenants";
import { DEMO_TENANT } from "@/lib/tenant";
import { getDB } from "@/lib/data";
import { MARKETPLACE_MODE } from "@/lib/marketplaces";

export default async function SettingsPage() {
  const { role, tenantId } = await requireAccess("settings.manage");
  const db = await getDB();
  const business = businessNameOf(tenantId);
  const canRename = role === "owner" && tenantId !== DEMO_TENANT;
  const s = db.settings;
  return (
    <>
      <PageHeader title="Pengaturan" subtitle="Aturan sinkron stok, gudang default, dan integrasi marketplace" />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <div className="min-w-0 space-y-4">
        <Card title="Profil bisnis" description={canRename ? "Nama bisnis tampil di menu akun dan di invoice pesanan manual." : "Hanya Owner yang bisa mengganti nama bisnis."}>
          {canRename ? (
            <ActionForm action={renameBusinessAction} inlineError className="space-y-4 p-4 md:p-5">
              <div>
                <label htmlFor="set-business" className="label">Nama bisnis</label>
                <input id="set-business" name="businessName" type="text" required minLength={2} maxLength={80} defaultValue={business} autoComplete="organization" className="input w-full sm:max-w-sm" />
              </div>
              <div className="border-t border-border pt-4">
                <SubmitButton>Simpan nama</SubmitButton>
              </div>
            </ActionForm>
          ) : (
            <p className="p-4 text-sm md:p-5"><span className="text-muted">Nama bisnis:</span> <b>{business}</b></p>
          )}
        </Card>
        <Card title="Sinkronisasi stok">
          <ActionForm action={saveSettingsAction} inlineError className="space-y-5 p-4 md:p-5">
            <div>
              <label htmlFor="set-push" className="label">Persentase stok yang ditampilkan di marketplace (%)</label>
              <input id="set-push" name="stockPushPercent" type="number" inputMode="numeric" min={0} max={100} defaultValue={s.stockPushPercent} className="input w-32 text-right tabular-nums" aria-describedby="set-push-hint" />
              <p id="set-push-hint" className="hint">Contoh: 90% berarti 10% disisakan sebagai buffer agar tidak oversell saat banyak pesanan masuk bersamaan.</p>
            </div>
            <div>
              <label htmlFor="set-low" className="label">Batas peringatan stok menipis</label>
              <input id="set-low" name="lowStockThreshold" type="number" inputMode="numeric" min={0} defaultValue={s.lowStockThreshold} className="input w-32 text-right tabular-nums" aria-describedby="set-low-hint" />
              <p id="set-low-hint" className="hint">SKU dengan stok tersedia di bawah atau sama dengan angka ini ditandai di Dashboard dan Stok.</p>
            </div>
            <div>
              <label htmlFor="set-wh" className="label">Gudang default untuk pesanan baru</label>
              <select id="set-wh" name="defaultWarehouseId" defaultValue={s.defaultWarehouseId} className="input w-full sm:w-auto">
                {db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.city})</option>)}
              </select>
            </div>
            <div className="border-t border-border pt-4">
              <SubmitButton>Simpan</SubmitButton>
            </div>
          </ActionForm>
        </Card>
        </div>
        <div className="min-w-0 space-y-4">
          <Card title="Tampilan" description="Tersimpan di perangkat ini. Sistem mengikuti pengaturan terang/gelap perangkat.">
            <div className="p-4 md:p-5">
              <ThemeToggle className="max-w-sm" />
            </div>
          </Card>
          <Card title="Integrasi marketplace">
            <div className="space-y-3 p-4 md:p-5 text-sm">
              <p>
                Mode saat ini:{" "}
                <b className={MARKETPLACE_MODE === "live" ? "text-success" : "text-warning"}>{MARKETPLACE_MODE === "live" ? "LIVE" : "DEMO"}</b>
              </p>
              <p className="text-muted">Untuk menghubungkan toko asli, set environment variable berikut lalu restart server:</p>
              <pre className="code overflow-x-auto rounded-md border border-border bg-surface-2 p-3 leading-relaxed text-fg">{`MARKETPLACE_MODE=live
APP_URL=https://erp.domainanda.com

# Shopee Open Platform
SHOPEE_PARTNER_ID=...
SHOPEE_PARTNER_KEY=...

# TikTok Shop Partner (juga untuk Tokopedia)
TIKTOK_APP_KEY=...
TIKTOK_APP_SECRET=...
TIKTOK_SERVICE_ID=...

# Sinkron otomatis via /api/cron/sync
CRON_SECRET=...`}</pre>
            </div>
          </Card>
          {MARKETPLACE_MODE === "demo" && (
            <Card title="Data demo">
              <ActionForm action={resetDemoAction} confirm="Reset semua data ke data contoh awal?" className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-5">
                <p className="max-w-sm text-sm text-muted">Kembalikan semua pesanan, stok, dan listing ke data contoh awal. Perubahan Anda akan hilang.</p>
                <SubmitButton className="btn-danger" icon={<RotateCcw aria-hidden className="size-4" />}>Reset data demo</SubmitButton>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
