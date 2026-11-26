"use client";

import { Check, Copy, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "../toaster";

/** Shown inside an AI form while the model works (10–40 s), announced to screen readers. */
export function AiPending({ text = "AI sedang bekerja. Biasanya 10 sampai 40 detik, jangan tutup halaman ini." }: { text?: string }) {
  const { pending } = useFormStatus();
  return (
    <p aria-live="polite" className={pending ? "flex items-center gap-2 rounded-md bg-primary-soft px-3 py-2 text-sm text-primary" : "sr-only"}>
      {pending && (
        <>
          <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin" />
          {text}
        </>
      )}
    </p>
  );
}

/** "Pilih semua" for the checkboxes named `name` inside the same form. */
export function SelectAll({ name, label = "Pilih semua" }: { name: string; label?: string }) {
  return (
    <label className="inline-flex min-h-11 items-center gap-2 text-sm md:min-h-0">
      <input
        type="checkbox"
        className="size-4 accent-primary"
        onChange={(e) => {
          const form = e.currentTarget.form;
          form?.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${name}"]:not(:disabled)`).forEach((c) => (c.checked = e.currentTarget.checked));
        }}
      />
      {label}
    </label>
  );
}

/** Copies `text` to the clipboard. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          toast(true, `${label} disalin`);
          setTimeout(() => setDone(false), 2000);
        } catch {
          toast(false, "Gagal menyalin. Pilih teksnya lalu salin manual.");
        }
      }}
    >
      {done ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      Salin {label.toLowerCase()}
    </button>
  );
}
