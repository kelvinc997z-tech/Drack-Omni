"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useSyncExternalStore } from "react";

type Toast = { id: number; ok: boolean; message: string };

let toasts: Toast[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Show a toast from anywhere on the client. Survives the caller unmounting. */
export function toast(ok: boolean, message: string) {
  const id = ++seq;
  toasts = [...toasts, { id, ok, message }];
  emit();
  // Errors stay longer: the user usually needs to read what went wrong.
  setTimeout(() => dismiss(id), ok ? 4000 : 8000);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const EMPTY: Toast[] = [];

export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => toasts, () => EMPTY);
  return (
    <div
      aria-live="polite"
      className="no-print pointer-events-none fixed inset-x-3 top-3 z-[60] flex flex-col items-center gap-2 md:inset-x-auto md:top-auto md:right-5 md:bottom-5 md:items-end"
    >
      {list.map((t) => (
        <div
          key={t.id}
          role={t.ok ? "status" : "alert"}
          className="pointer-events-auto flex w-full max-w-sm animate-[toast-in_180ms_var(--ease-out)] items-start gap-2.5 rounded-xl border border-glass-line glass-strong py-3 pr-2 pl-4 text-sm text-fg shadow-lg"
        >
          {t.ok ? <CircleCheck aria-hidden className="mt-0.5 size-[18px] shrink-0 text-success" /> : <CircleAlert aria-hidden className="mt-0.5 size-[18px] shrink-0 text-danger" />}
          <p className="flex-1 py-0.5">{t.message}</p>
          <button type="button" onClick={() => dismiss(t.id)} aria-label="Tutup notifikasi" className="btn-ghost btn-icon min-h-9 min-w-9 md:min-h-7 md:min-w-7">
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
