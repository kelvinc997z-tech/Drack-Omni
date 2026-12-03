import { History, ListChecks, Settings2 } from "lucide-react";
import Link from "next/link";
import { saveApprovalSettingsAction } from "@/app/approval-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, PageHeader } from "@/components/ui";
import { APPROVAL_STATE_LABEL, approvalReason, approvalSettings, approveBlock, effectiveState, pendingApprovals } from "@/lib/approvals";
import { requireAccess } from "@/lib/auth/access";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateTime, number, rupiah } from "@/lib/format";
import { poTotal } from "@/lib/inventory/purchasing";
import { list } from "@/lib/inventory/store";

const ACTION = { submit: "mengajukan", approve: "menyetujui", reject: "menolak", reset: "mengembalikan ke antrean" } as const;

export default async function PoApprovalsPage() {
  const { role, session } = await requireAccess("inventory.adjust");
  const db = await getDB();
  const s = approvalSettings(db);
  const pos = list(db, "purchaseOrders");
  const suppliers = list(db, "suppliers");
  const actor = { userId: session.userId, name: session.name || session.email, role };
  const pending = pendingApprovals(db).sort((a, b) => (a.approval?.requestedAt ?? "").localeCompare(b.approval?.requestedAt ?? ""));
  const trail = pos
    .flatMap((p) => (p.approval?.log ?? []).map((e) => ({ ...e, po: p })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 15);
  const isOwner = role === "owner";

  return (
    <>
      <PageHeader
        title="Persetujuan PO"
        subtitle={s.enabled ? `PO di atas ${rupiah(s.threshold)}${s.gudangAll ? " dan semua PO buatan staf Gudang" : ""} harus disetujui sebelum dipesan ke pemasok.` : "Persetujuan PO sedang mati: semua PO bisa langsung dipesan."}
        back={{ href: "/purchasing", label: "Semua PO" }}
      />
      <div className="grid items-start gap-4 xl:grid-cols-3">
        <div className="min-w-0 space-y-4 xl:col-span-2">
          <Card icon={<ListChecks />} title="Menunggu persetujuan" description={pending.length ? `${number(pending.length)} PO, yang paling lama di atas` : undefined}>
            {pending.length === 0 ? (
              <Empty title={s.enabled ? "Tidak ada PO yang menunggu" : "Persetujuan PO mati"}>
                {s.enabled ? "PO yang diajukan staf muncul di sini dan di notifikasi Owner." : isOwner ? "Nyalakan di formulir Aturan bila PO besar perlu Anda setujui dulu." : "Owner bisa menyalakannya bila PO besar perlu disetujui dulu."}
              </Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-hover">
                  <thead>
                    <tr><th>No. PO</th><th>Pemasok</th><th>Diajukan</th><th>Alasan</th><th className="num">Total (Rp)</th><th><span className="sr-only">Aksi</span></th></tr>
                  </thead>
                  <tbody>
                    {pending.map((p) => {
                      const block = approveBlock(db, p, actor);
                      return (
                        <tr key={p.id}>
                          <td className="whitespace-nowrap"><Link href={`/purchasing/${p.id}#persetujuan`} className="code font-medium text-primary hover:underline">{p.number}</Link></td>
                          <td className="min-w-40">{suppliers.find((x) => x.id === p.supplierId)?.name ?? "Pemasok dihapus"}</td>
                          <td className="text-xs whitespace-nowrap">
                            {p.approval!.requestedBy.name} <span className="text-muted">({ROLE_LABEL[p.approval!.requestedBy.role]})</span>
                            <div className="text-muted">{dateTime(p.approval!.requestedAt)}</div>
                          </td>
                          <td className="min-w-40 text-xs">{approvalReason(db, p) ?? "Diajukan manual"}{p.approval!.log.at(-1)?.action === "reset" ? ". Diubah setelah disetujui" : ""}</td>
                          <td className="num">{number(poTotal(p))}</td>
                          <td className="text-right whitespace-nowrap">
                            {block ? <span className="text-xs text-muted">{block}</span> : <Link href={`/purchasing/${p.id}#persetujuan`} className="btn btn-sm">Tinjau</Link>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card icon={<History />} title="Riwayat persetujuan" description="Pengajuan dan keputusan terbaru, dengan nama dan waktunya">
            {trail.length === 0 ? (
              <Empty title="Belum ada riwayat">Setiap pengajuan, persetujuan dan penolakan tercatat di sini dengan nama dan waktunya.</Empty>
            ) : (
              <ol className="divide-y divide-border">
                {trail.map((e, i) => {
                  const state = effectiveState(e.po);
                  return (
                    <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm md:px-5">
                      <span className="text-xs text-muted tabular-nums">{dateTime(e.at)}</span>
                      <span>
                        <b>{e.role === "system" ? "Sistem" : e.by}</b> {ACTION[e.action]}{" "}
                        <Link href={`/purchasing/${e.po.id}`} className="code text-primary hover:underline">{e.po.number}</Link>
                      </span>
                      {state && e.po.status === "draft" && <span className="text-xs text-muted">sekarang: {APPROVAL_STATE_LABEL[state].toLowerCase()}</span>}
                      {e.note && <span className="basis-full text-muted">{e.note}</span>}
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>

        <Card icon={<Settings2 />} title="Aturan" description={isOwner ? "Hanya Owner yang bisa mengubah aturan ini." : "Diatur oleh Owner."}>
          {isOwner ? (
            <ActionForm action={saveApprovalSettingsAction} inlineError className="space-y-4 p-4 md:p-5">
              <label className="flex min-h-11 items-start gap-3 text-sm">
                <input type="checkbox" name="enabled" value="1" defaultChecked={s.enabled} className="mt-0.5 size-5 accent-primary" />
                <span><b>Wajib persetujuan</b> untuk PO di atas batas nilai di bawah</span>
              </label>
              <div>
                <label htmlFor="appr-threshold" className="label">Batas nilai PO (Rp)</label>
                <input id="appr-threshold" name="threshold" inputMode="numeric" defaultValue={s.threshold} className="input w-full tabular-nums" required />
                <p className="hint">PO dengan total lebih dari angka ini perlu disetujui. Isi 0 agar semua PO perlu disetujui.</p>
              </div>
              <label className="flex min-h-11 items-start gap-3 text-sm">
                <input type="checkbox" name="gudangAll" value="1" defaultChecked={s.gudangAll} className="mt-0.5 size-5 accent-primary" />
                <span>Semua PO buatan staf <b>Gudang</b> juga perlu disetujui, berapa pun nilainya</span>
              </label>
              <label className="flex min-h-11 items-start gap-3 text-sm">
                <input type="checkbox" name="adminCanApprove" value="1" defaultChecked={s.adminCanApprove} className="mt-0.5 size-5 accent-primary" />
                <span><b>Admin</b> boleh menyetujui, kecuali PO yang dia buat atau ajukan sendiri</span>
              </label>
              <div className="border-t border-border pt-4">
                <SubmitButton>Simpan aturan</SubmitButton>
              </div>
            </ActionForm>
          ) : (
            <dl className="space-y-2 p-4 text-sm md:p-5">
              <div className="flex justify-between gap-3"><dt className="text-muted">Status</dt><dd className="font-semibold">{s.enabled ? "Aktif" : "Mati"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Batas nilai</dt><dd className="tabular-nums">{rupiah(s.threshold)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Semua PO Gudang</dt><dd>{s.gudangAll ? "Ya" : "Tidak"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Penyetuju</dt><dd>{s.adminCanApprove ? "Owner atau Admin" : "Owner"}</dd></div>
            </dl>
          )}
        </Card>
      </div>
    </>
  );
}
