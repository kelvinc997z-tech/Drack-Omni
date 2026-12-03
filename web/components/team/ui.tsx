import { UserPlus } from "lucide-react";
import { saveEmployeeAction } from "@/app/team-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import type { UserRow } from "@/lib/auth/user-admin";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { KIND_LABEL, type TodayStatus } from "@/lib/team/attendance";
import { PAY_TYPE_LABEL, RUN_STATUS_LABEL } from "@/lib/team/payroll";
import { jktTime } from "@/lib/team/time";
import type { Employee, PayrollRun } from "@/lib/team/types";

const RUN_TONE: Record<PayrollRun["status"], string> = { draft: "bg-surface-3 text-neutral-strong", approved: "bg-primary-soft text-primary", paid: "bg-success-soft text-success" };

export function RunStatusTag({ status }: { status: PayrollRun["status"] }) {
  return <span className={`tag whitespace-nowrap ${RUN_TONE[status]}`}>{RUN_STATUS_LABEL[status]}</span>;
}

/** Today's attendance state as a tag with the time, so the colour is never the only signal. */
export function TodayTag({ status }: { status: TodayStatus }) {
  switch (status.state) {
    case "in":
      return <span className={`tag whitespace-nowrap ${status.late ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}>Masuk {jktTime(status.entry.clockIn!)}{status.late ? `, telat ${status.late} mnt` : ""}</span>;
    case "out":
      return <span className="tag whitespace-nowrap bg-primary-soft text-primary">Pulang {jktTime(status.entry.clockOut!)}</span>;
    case "leave":
      return <span className="tag whitespace-nowrap bg-info-soft text-info">{KIND_LABEL[status.entry.kind]}</span>;
    case "forgotten":
      return <span className="tag whitespace-nowrap bg-danger-soft text-danger">Lupa absen pulang ({jktTime(status.entry.clockIn!)})</span>;
    default:
      return <span className="tag whitespace-nowrap bg-surface-3 text-neutral-strong">Belum absen</span>;
  }
}

/** Create or edit an employee. Pay fields are only ever rendered for Owner/Admin (team.manage pages). */
export function EmployeeForm({ employee, users, today }: { employee?: Employee; users: UserRow[]; today: string }) {
  const e = employee;
  const p = e ? `emp-${e.id}` : "emp-new";
  return (
    <ActionForm action={saveEmployeeAction} inlineError className="grid gap-3 p-4 sm:grid-cols-2 md:p-5">
      {e && <input type="hidden" name="id" value={e.id} />}
      <div className="sm:col-span-2">
        <label htmlFor={`${p}-name`} className="label">Nama</label>
        <input id={`${p}-name`} name="name" required minLength={2} maxLength={80} defaultValue={e?.name} className="input w-full" autoComplete="off" />
      </div>
      <div>
        <label htmlFor={`${p}-pos`} className="label">Posisi</label>
        <input id={`${p}-pos`} name="position" maxLength={60} defaultValue={e?.position} className="input w-full" placeholder="Staf packing" />
      </div>
      <div>
        <label htmlFor={`${p}-phone`} className="label">No. HP <span className="font-normal text-muted">(opsional)</span></label>
        <input id={`${p}-phone`} name="phone" type="tel" inputMode="tel" defaultValue={e?.phone} className="input w-full" />
      </div>
      <div>
        <label htmlFor={`${p}-type`} className="label">Jenis gaji</label>
        <select id={`${p}-type`} name="payType" defaultValue={e?.payType ?? "daily"} className="input w-full">
          {(Object.keys(PAY_TYPE_LABEL) as Employee["payType"][]).map((k) => <option key={k} value={k}>{PAY_TYPE_LABEL[k]}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`${p}-rate`} className="label">Tarif (Rp)</label>
        <input id={`${p}-rate`} name="rate" inputMode="numeric" required defaultValue={e?.rate} className="input w-full tabular-nums" aria-describedby={`${p}-rate-hint`} />
        <p id={`${p}-rate-hint`} className="hint">Per bulan, per hari hadir, atau per jam, sesuai jenis gaji.</p>
      </div>
      <div>
        <label htmlFor={`${p}-ot`} className="label">Lembur per jam (Rp)</label>
        <input id={`${p}-ot`} name="overtimeRate" inputMode="numeric" defaultValue={e?.overtimeRate ?? 0} className="input w-full tabular-nums" />
      </div>
      <div>
        <label htmlFor={`${p}-start`} className="label">Mulai kerja</label>
        <input id={`${p}-start`} name="startDate" type="date" required defaultValue={e?.startDate ?? today} className="input w-full" />
      </div>
      <div>
        <label htmlFor={`${p}-bank`} className="label">Bank <span className="font-normal text-muted">(opsional)</span></label>
        <input id={`${p}-bank`} name="bankName" maxLength={60} defaultValue={e?.bankName} className="input w-full" placeholder="BCA" />
      </div>
      <div>
        <label htmlFor={`${p}-acct`} className="label">No. rekening <span className="font-normal text-muted">(opsional)</span></label>
        <input id={`${p}-acct`} name="bankAccount" inputMode="numeric" defaultValue={e?.bankAccount} className="input w-full tabular-nums" />
      </div>
      <div>
        <label htmlFor={`${p}-shift`} className="label">Mulai shift sendiri <span className="font-normal text-muted">(opsional)</span></label>
        <input id={`${p}-shift`} name="shiftStart" type="time" defaultValue={e?.shiftStart} className="input w-full" aria-describedby={`${p}-shift-hint`} />
        <p id={`${p}-shift-hint`} className="hint">Isi untuk shift malam. Kosong = jam mulai bisnis.</p>
      </div>
      <div>
        <label htmlFor={`${p}-user`} className="label">Akun login <span className="font-normal text-muted">(opsional)</span></label>
        <select id={`${p}-user`} name="userId" defaultValue={e?.userId ?? ""} className="input w-full" aria-describedby={`${p}-user-hint`}>
          <option value="">Tanpa akun (absen lewat kiosk)</option>
          {users.filter((u) => !u.builtIn).map((u) => <option key={u.id} value={u.id}>{u.name || u.email} ({ROLE_LABEL[u.role]})</option>)}
        </select>
        <p id={`${p}-user-hint`} className="hint">Dengan akun, karyawan bisa absen sendiri dari halaman Absensi.</p>
      </div>
      {e ? (
        <div>
          <label htmlFor={`${p}-active`} className="label">Status</label>
          <select id={`${p}-active`} name="active" defaultValue={e.active ? "1" : "0"} className="input w-full">
            <option value="1">Aktif</option>
            <option value="0">Tidak aktif (berhenti)</option>
          </select>
        </div>
      ) : (
        <div>
          <label htmlFor={`${p}-pin`} className="label">PIN kiosk <span className="font-normal text-muted">(4 sampai 6 angka, opsional)</span></label>
          <input id={`${p}-pin`} name="pin" type="password" inputMode="numeric" autoComplete="new-password" pattern="\d{4,6}" maxLength={6} className="input w-full tabular-nums" />
        </div>
      )}
      <div className="flex justify-end border-t border-border pt-4 sm:col-span-2">
        <SubmitButton className={e ? "btn" : "btn-primary"} icon={e ? undefined : <UserPlus aria-hidden className="size-4" />}>{e ? "Simpan perubahan" : "Tambah karyawan"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
