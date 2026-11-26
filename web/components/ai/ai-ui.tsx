import { Bot, KeyRound } from "lucide-react";
import type { ReactNode } from "react";
import { FormAlert } from "@/components/action-form";
import { NO_KEY_MESSAGE, type AiStatus } from "@/lib/ai/config";
import { dateTime, number } from "@/lib/format";

/** Shown instead of the AI buttons when GEMINI_API_KEY is missing. Nothing on the page breaks without it. */
export function AiDisabledNotice({ status }: { status: AiStatus }) {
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
        <p className="font-semibold">{NO_KEY_MESSAGE}</p>
        <p className="mt-1 text-sm text-muted">
          Owner perlu menambahkan secret <span className="code">GEMINI_API_KEY</span> (kunci dari Google AI Studio) di Cloudflare Workers. Data dan halaman lain tetap berjalan seperti biasa.
        </p>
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
      {number(used)} dari {number(limit)} permintaan AI dipakai dalam 1 jam terakhir (batas per bisnis).
    </p>
  );
}
