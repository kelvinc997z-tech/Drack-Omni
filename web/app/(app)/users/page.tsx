import { UserPlus, Users } from "lucide-react";
import { changeRoleAction, createUserAction, setUserActiveAction } from "@/app/user-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { PERMISSION_LABEL, PERMISSIONS, ROLE_HINT, ROLE_LABEL, ROLE_PERMISSIONS, ROLES } from "@/lib/auth/roles";
import { builtInUsers, listUsers } from "@/lib/auth/user-admin";
import { demoLoginEnabled } from "@/lib/auth/users";
import { dateOnly } from "@/lib/format";
import { withTenant } from "@/lib/tenant";

export const metadata = { title: "Pengguna | Drack Omni" };

export default async function UsersPage() {
  const { session, tenantId } = await requireAccess("users.manage");
  const demo = demoLoginEnabled();
  // Only the accounts of the Owner's own business.
  const rows = withTenant(tenantId, () => [...builtInUsers(demo), ...listUsers()]);

  return (
    <>
      <PageHeader title="Pengguna" subtitle="Buat akun untuk staf dan atur apa yang boleh mereka buka. Perubahan peran berlaku di permintaan berikutnya, tanpa perlu login ulang." />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Card title="Daftar akun" description={`${rows.filter((r) => r.active).length} aktif`}>
          {rows.length === 0 ? (
            <Empty icon={<Users aria-hidden />} title="Belum ada akun">Buat akun pertama lewat formulir di samping.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Peran</th>
                    <th>Status</th>
                    <th><span className="sr-only">Tindakan</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => {
                    const self = u.id === session.userId;
                    const locked = !!u.builtIn || self;
                    return (
                      <tr key={u.id} className={u.active ? "" : "text-muted"}>
                        <td className="min-w-52">
                          <span className="block font-medium text-fg">{u.name}{self && <span className="ml-1 text-xs font-normal text-muted">(Anda)</span>}</span>
                          <span className="block text-xs text-muted">{u.email}</span>
                          <span className="block text-xs text-muted">
                            {u.builtIn === "env" ? "Akun dari variabel ADMIN_EMAIL" : u.builtIn === "demo" ? "Akun demo, nonaktif otomatis setelah ada Owner asli" : `Dibuat ${dateOnly(u.createdAt)}`}
                          </span>
                        </td>
                        <td>
                          {locked ? (
                            <span className="text-sm">{ROLE_LABEL[u.role]}</span>
                          ) : (
                            <ActionForm action={changeRoleAction} className="flex items-center gap-2">
                              <input type="hidden" name="id" value={u.id} />
                              <label htmlFor={`role-${u.id}`} className="sr-only">Peran {u.email}</label>
                              <select id={`role-${u.id}`} name="role" defaultValue={u.role} className="input w-28">
                                {ROLES.map((r) => (
                                  <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                                ))}
                              </select>
                              <SubmitButton className="btn btn-sm">Simpan</SubmitButton>
                            </ActionForm>
                          )}
                        </td>
                        <td>
                          <span className={`tag ${u.active ? "bg-success-soft text-success" : "bg-surface-3 text-neutral-strong"}`}>
                            {u.active ? "Aktif" : "Nonaktif"}
                          </span>
                        </td>
                        <td className="text-right">
                          {!locked && (
                            <ActionForm action={setUserActiveAction} confirm={u.active ? `Nonaktifkan ${u.email}? Akun ini langsung tidak bisa login dan sesi yang sedang berjalan berakhir.` : undefined}>
                              <input type="hidden" name="id" value={u.id} />
                              <input type="hidden" name="active" value={u.active ? "0" : "1"} />
                              <SubmitButton className={u.active ? "btn-danger btn-sm" : "btn btn-sm"}>{u.active ? "Nonaktifkan" : "Aktifkan"}</SubmitButton>
                            </ActionForm>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Buat akun staf">
          <ActionForm action={createUserAction} inlineError className="grid gap-3 p-4 md:p-5">
            <div>
              <label htmlFor="u-name" className="label">Nama</label>
              <input id="u-name" name="name" required maxLength={60} autoComplete="off" className="input w-full" />
            </div>
            <div>
              <label htmlFor="u-email" className="label">Email</label>
              <input id="u-email" name="email" type="email" required autoComplete="off" className="input w-full" />
            </div>
            <div>
              <label htmlFor="u-role" className="label">Peran</label>
              <select id="u-role" name="role" defaultValue="cs" className="input w-full">
                {ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_LABEL[r]}: {ROLE_HINT[r]}</option>
                ))}
              </select>
              {demo && <p className="hint">Membuat akun Owner akan menonaktifkan akun demo.</p>}
            </div>
            <div>
              <label htmlFor="u-pass" className="label">Password awal</label>
              <input id="u-pass" name="password" type="password" required minLength={10} autoComplete="new-password" className="input w-full" />
              <p className="hint">Minimal 10 karakter. Sampaikan ke staf lewat jalur pribadi.</p>
            </div>
            <SubmitButton icon={<UserPlus aria-hidden className="size-4" />}>Buat akun</SubmitButton>
          </ActionForm>
        </Card>
      </div>

      <Card title="Hak akses per peran" description="Diperiksa di server untuk setiap halaman dan aksi" className="mt-4">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Izin</th>
                {ROLES.map((r) => (
                  <th key={r} className="text-center">{ROLE_LABEL[r]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map((p) => (
                <tr key={p}>
                  <th scope="row" className="text-left font-normal whitespace-nowrap">{PERMISSION_LABEL[p]}</th>
                  {ROLES.map((r) => (
                    <td key={r} className="text-center">
                      {ROLE_PERMISSIONS[r].has(p) ? <span className="font-semibold text-success">Ya</span> : <span className="text-muted">Tidak</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
