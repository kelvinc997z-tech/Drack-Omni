import { Check } from "lucide-react";

export type Step = {
  label: string;
  /** What this step does, in one short sentence. Shown under the stepper for the current step. */
  hint?: string;
};

/**
 * Numbered progress for a multi-step flow (AI tools): done steps get a check, the current one is solid
 * blue with aria-current="step", later ones are pressed-in numbers. Below it, one line says which step
 * this is and what it does, so the flow reads without opening any help. Not interactive: steps are not
 * links, so keyboard users never land on something that does nothing.
 * `busy`: the current step is running (shown in the line below, e.g. while the AI works).
 */
export function Stepper({ steps, current, label, busy, complete = false, className = "" }: { steps: Step[]; current: number; label: string; busy?: string | null; complete?: boolean; className?: string }) {
  const at = Math.min(Math.max(current, 0), steps.length - 1);
  const cur = steps[at]!;
  return (
    <nav aria-label={label} className={className}>
      <ol className="stepper" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => {
          const state = complete || i < at ? "done" : i === at ? "current" : "todo";
          return (
            <li key={s.label} className="stepper-item" data-state={state} aria-current={state === "current" ? "step" : undefined}>
              <span aria-hidden className="stepper-dot">
                {state === "done" ? <Check className="size-4" strokeWidth={2.5} /> : i + 1}
              </span>
              <span className="stepper-label">
                {s.label}
                <span className="sr-only">{state === "done" ? " (selesai)" : state === "current" ? " (langkah sekarang)" : ""}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="mt-3 text-sm text-neutral-strong">
        <span className="font-semibold text-fg">
          {complete ? "Selesai." : `Langkah ${at + 1} dari ${steps.length}: ${cur.label}.`}
        </span>{" "}
        {busy ?? (complete ? null : cur.hint)}
      </p>
    </nav>
  );
}
