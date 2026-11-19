import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Empty } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { PERMISSION_LABEL, PERMISSIONS, ROLE_LABEL, type Permission } from "@/lib/auth/roles";

export const metadata = { title: "Akses ditolak | Drack Omni" };

export default async function ForbiddenPage({ searchParams }: { searchParams: Promise<{ perlu?: string }> }) {
  const { role } = await requireAccess();
  const { perlu } = await searchParams;
  const perm = (PERMISSIONS as readonly string[]).includes(perlu ?? "") ? (perlu as Permission) : null;
  return (
    <div className="mt-4 max-w-xl border-t border-rule">
      <Empty
        icon={<ShieldAlert aria-hidden />}
        title="Halaman ini tidak tersedia untuk peran Anda"
        action={
          <Link href="/dashboard" className="btn-primary">
            Ke Dashboard
          </Link>
        }
      >
        Anda masuk sebagai <b className="text-fg">{ROLE_LABEL[role]}</b>
        {perm ? <>, sedangkan halaman ini butuh izin &ldquo;{PERMISSION_LABEL[perm]}&rdquo;</> : null}. Minta Owner toko mengubah peran Anda di halaman Pengguna bila perlu akses.
      </Empty>
    </div>
  );
}
