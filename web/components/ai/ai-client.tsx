"use client";

import { Check, Copy, LoaderCircle, Play, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { SubmitButton } from "../action-form";
import { Stepper, type Step } from "../stepper";
import { toast } from "../toaster";

// ---- Live stepper -------------------------------------------------------------------------------
// The page renders the step it knows from saved data (no plan yet, plan to review, results). While a
// form inside the page is working, <StepSignal> moves the stepper to that step and says what is
// happening; when the page re-renders after the action, the stepper is remounted with the new step.

const STEP_EVENT = "drack:ai-step";
type StepSignalDetail = { step: number; busy: string } | null;

function signal(detail: StepSignalDetail) {
  window.dispatchEvent(new CustomEvent<StepSignalDetail>(STEP_EVENT, { detail }));
}

export function LiveStepper({ steps, current, label, complete }: { steps: Step[]; current: number; label: string; complete?: boolean }) {
  const [live, setLive] = useState<StepSignalDetail>(null);
  useEffect(() => {
    const on = (e: Event) => setLive((e as CustomEvent<StepSignalDetail>).detail);
    window.addEventListener(STEP_EVENT, on);
    return () => window.removeEventListener(STEP_EVENT, on);
  }, []);
  return <Stepper steps={steps} current={live?.step ?? current} busy={live?.busy} complete={!live && complete} label={label} />;
}

/** Inside a form: while it submits, the page stepper shows `step` as running with `busy` as the text. */
export function StepSignal({ step, busy }: { step: number; busy: string }) {
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!pending) return;
    signal({ step, busy });
    return () => signal(null);
  }, [pending, step, busy]);
  return null;
}

/**
 * Shown inside an AI form while the model works (10–40 s), announced to screen readers. `looking` lists
 * what the AI is reading, so the wait has a visible reason.
 */
export function AiPending({ text = "AI sedang bekerja. Biasanya 10–40 detik; biarkan halaman ini terbuka.", looking }: { text?: string; looking?: string[] }) {
  const { pending } = useFormStatus();
  return (
    <div aria-live="polite" className={pending ? "rounded-md bg-primary-soft px-3 py-2.5 text-sm text-primary" : "sr-only"}>
      {pending && (
        <>
          <p className="flex items-center gap-2 font-semibold">
            <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />
            {text}
          </p>
          {looking && looking.length > 0 && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-10 text-[13px] text-fg">
              {looking.map((l) => <li key={l}>{l}</li>)}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** "Pilih semua" for the checkboxes named `name` inside the same form. Fires `change` so counters follow. */
export function SelectAll({ name, label = "Pilih semua" }: { name: string; label?: string }) {
  return (
    <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold md:min-h-9">
      <input
        type="checkbox"
        className="size-4 accent-primary"
        onChange={(e) => {
          const form = e.currentTarget.form;
          const on = e.currentTarget.checked;
          form?.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${name}"]:not(:disabled)`).forEach((c) => (c.checked = on));
          form?.dispatchEvent(new Event("change", { bubbles: true }));
        }}
      />
      {label}
    </label>
  );
}

/** Counts the checked boxes named `name` in the form that contains `ref`, grouped by their data-group. */
function useChecked(ref: React.RefObject<HTMLElement | null>, name: string) {
  const [groups, setGroups] = useState<Record<string, number>>({});
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const count = () => {
      const g: Record<string, number> = {};
      form.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${name}"]:checked`).forEach((c) => {
        const k = c.dataset.group ?? "";
        g[k] = (g[k] ?? 0) + 1;
      });
      setGroups(g);
    };
    count();
    form.addEventListener("change", count);
    return () => form.removeEventListener("change", count);
  }, [ref, name]);
  return groups;
}

const RAN_KEY = "drack-ai-ran";

/**
 * Placed in the result block: after a run started from <PlanRunBar>, scrolls the results into view and
 * moves focus to their heading once, so the outcome is the first thing seen and heard.
 */
export function RevealAfterRun({ targetId }: { targetId: string }) {
  useEffect(() => {
    let ran = false;
    try {
      ran = sessionStorage.getItem(RAN_KEY) === "1";
      sessionStorage.removeItem(RAN_KEY);
    } catch {}
    if (!ran) return;
    const el = document.getElementById(targetId);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  }, [targetId]);
  return null;
}

export type RunGroup = { key: string; label: string; effect: string };

/**
 * Sticky bar at the bottom of the agent's plan ("3 pesanan dipilih · Jalankan") and the confirmation
 * dialog it opens. The dialog is a native modal <dialog>: focus stays inside it, Escape closes it, and
 * focus returns to the bar's button. It lists what will happen per action and what will not.
 */
export function PlanRunBar({ groups, step, never }: { groups: RunGroup[]; step: number; never: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const picked = useChecked(ref, "pick");
  const total = Object.values(picked).reduce((a, n) => a + n, 0);
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!pending) return;
    dialog.current?.close();
    try {
      sessionStorage.setItem(RAN_KEY, "1");
    } catch {}
  }, [pending]);
  return (
    <div ref={ref} className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mx-3 mb-3 md:bottom-4 md:mx-4 md:mb-4">
      <StepSignal step={step} busy={`Menjalankan ${total} pesanan. Setiap pesanan dicek ulang dulu; biasanya beberapa detik.`} />
      <div className="soft-bar flex flex-wrap items-center justify-between gap-3 rounded-xl border border-soft-line px-4 py-3 shadow-[0_0_0_1px_var(--color-soft-edge),var(--shadow-lg)]">
        <p className="text-sm" aria-live="polite">
          {total ? (
            <><b className="text-[15px] tabular-nums">{total}</b> pesanan dipilih</>
          ) : (
            <span className="text-muted">Centang pesanan yang ingin dijalankan</span>
          )}
        </p>
        <button ref={opener} type="button" className="btn-primary max-sm:w-full" disabled={!total || pending} onClick={() => dialog.current?.showModal()}>
          {pending ? <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : <Play aria-hidden className="size-4" />}
          {pending ? "Menjalankan…" : total ? `Jalankan ${total} pesanan` : "Jalankan"}
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="run-title"
        onClose={() => opener.current?.focus()}
        className="soft-bar m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-soft-line p-0 text-fg shadow-[var(--shadow-lg)] backdrop:bg-[rgb(10_18_35/0.45)]"
      >
        <div className="p-5 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id="run-title" className="h-section">Jalankan {total} pesanan?</h2>
            <button type="button" className="btn-ghost btn-icon -mt-1 -mr-2" aria-label="Tutup" onClick={() => dialog.current?.close()}>
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <h3 className="eyebrow mt-4 mb-2">Yang akan terjadi</h3>
          <ul className="space-y-2 text-sm">
            {groups.filter((g) => picked[g.key]).map((g) => (
              <li key={g.key} className="flex gap-2">
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                <span><b className="font-semibold">{g.label} ({picked[g.key]}).</b> {g.effect}</span>
              </li>
            ))}
            <li className="flex gap-2">
              <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>Status, mapping dan stok setiap pesanan dicek ulang tepat sebelum dijalankan. Yang tidak lolos dilewati dan dilaporkan di Hasil.</span>
            </li>
          </ul>
          <h3 className="eyebrow mt-5 mb-2">Yang tidak terjadi</h3>
          <p className="flex gap-2 text-sm">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            <span>{never}</span>
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" autoFocus className="btn max-sm:flex-1" onClick={() => dialog.current?.close()}>Batal</button>
            <SubmitButton className="btn-primary max-sm:flex-1" icon={<Play aria-hidden className="size-4" />}>Ya, jalankan</SubmitButton>
          </div>
        </div>
      </dialog>
    </div>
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
      {done ? <Check aria-hidden className="size-4 text-success" /> : <Copy aria-hidden className="size-4" />}
      {done ? "Disalin" : `Salin ${label.toLowerCase()}`}
    </button>
  );
}
