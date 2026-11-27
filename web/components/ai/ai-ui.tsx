import { Bot, KeyRound } from "lucide-react";
import type { ReactNode } from "react";
import { FormAlert } from "@/components/action-form";
import { NO_KEY_MESSAGE, type AiStatus } from "@/lib/ai/config";
import type { Role } from "@/lib/auth/roles";
import { dateTime, number } from "@/lib/format";

/**
 * Shown instead of the AI buttons when GEMINI_API_KEY is missing. Nothing on the page breaks without it.
 * The Owner gets the three steps to switch it on; everyone else is told to ask the Owner.
 */
export function AiDisabledNotice({ status, role }: { status: AiStatus; role?: Role }) {
  if (status.enabled) {
    return status.mock ? (
      <FormAlert tone="warning" className="mb-4">
        Mode uji AI (AI_MOCK=1, hanya development): jawaban AI adalah contoh tetap, bukan dari Gemini.
      </FormAlert>
    ) : null;
  }
  return (
    <div role="status" className="card mb-4 flex flex-wrap items-start gap-3 p-4 md:p-5">
      <span aria-hidden className="chip size-9 [&>svg]:size-4">
        <KeyRound />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">AI belum aktif untuk bisnis ini</p>
        {role === "owner" ? (
          <>
            <p className="mt-1 text-sm text-muted">Tombol AI bisa dipakai setelah kunci Gemini dipasang. Caranya:</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              <li>Buat kunci API gratis di Google AI Studio (aistudio.google.com, menu Get API key).</li>
              <li>Simpan sebagai secret <span className="code">GEMINI_API_KEY</span> di Cloudflare: Workers, pilih aplikasi Drack Omni, Settings, Variables and Secrets.</li>
              <li>Muat ulang halaman ini. Tombol AI langsung aktif.</li>
            </ol>
          </>
        ) : (
          <p className="mt-1 text-sm text-muted">Minta Owner bisnis Anda mengaktifkan AI. Sampai saat itu, tombol AI tidak bisa ditekan.</p>
        )}
        <p className="mt-2 text-xs text-muted">Data dan halaman lain tetap berjalan seperti biasa. ({NO_KEY_MESSAGE})</p>
      </div>
    </div>
  );
}

/** The label every AI result carries. */
export function AiLabel({ children = "Dibuat oleh AI, periksa sebelum menjalankan" }: { children?: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-1.5 rounded-sm bg-warning-soft px-2 py-1 text-[13px] font-semibold text-warning">
      <Bot aria-hidden className="size-4" />
      {children}
    </p>
  );
}

export function AiMeta({ at, by, model }: { at: string; by: string; model: string }) {
  return (
    <span className="text-xs text-muted">
      {dateTime(at)} WIB oleh {by}
      {model !== "-" && <> · model <span className="code">{model}</span></>}
    </span>
  );
}

export function QuotaNote({ used, limit }: { used: number; limit: number }) {
  return (
    <p className="text-xs text-muted">
      Kuota: {number(used)} dari {number(limit)} permintaan AI per jam sudah dipakai bisnis ini.
    </p>
  );
}
