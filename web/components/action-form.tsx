"use client";

import { CircleAlert, CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionResult } from "@/app/actions";
import { toast } from "./toaster";

type Action = (prev: ActionResult, f: FormData) => Promise<ActionResult>;

/**
 * Form bound to a server action; the result is shown as a toast. With `inlineError`, a failed
 * result is also shown inside the form, next to the fields, until the next submit.
 */
export function ActionForm({
  action,
  children,
  className,
  confirm,
  id,
  inlineError = false,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  confirm?: string;
  id?: string;
  inlineError?: boolean;
}) {
  // Wrap the server action so the toast is raised when it resolves, even if this form unmounts
  // because the revalidated page no longer contains it.
  const [state, formAction] = useActionState(async (prev: ActionResult, f: FormData) => {
    const r = await action(prev, f);
    if (r) toast(r.ok, r.message);
    return r;
  }, null);

  return (
    <form
      id={id}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {inlineError && state && !state.ok && (
        <FormAlert className="col-span-full w-full basis-full">{state.message}</FormAlert>
      )}
    </form>
  );
}

/**
 * Submit button with pending feedback. The label stays put (no layout jump); a spinner
 * marks the button that was pressed, and every button in the form is disabled meanwhile.
 */
export function SubmitButton({
  children,
  className = "btn-primary",
  name,
  value,
  form,
  icon,
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  name?: string;
  value?: string;
  form?: string;
  icon?: ReactNode;
  "aria-label"?: string;
}) {
  const { pending, data } = useFormStatus();
  const mine = pending && (!name || data?.get(name) === value);
  return (
    <button type="submit" name={name} value={value} form={form} disabled={pending} aria-busy={mine || undefined} aria-label={ariaLabel} className={className}>
      {mine ? <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin" /> : icon}
      {children}
      {mine && <span className="sr-only">Memproses…</span>}
    </button>
  );
}

const ALERT = {
  danger: { Icon: CircleAlert, cls: "bg-danger-soft text-danger", role: "alert" },
  warning: { Icon: TriangleAlert, cls: "bg-warning-soft text-warning", role: "alert" },
  success: { Icon: CircleCheck, cls: "bg-success-soft text-success", role: "status" },
} as const;

/** Message under a form: an error or warning (role="alert") or a confirmation (role="status"), icon plus text. */
export function FormAlert({ tone = "danger", id, className = "", children }: { tone?: keyof typeof ALERT; id?: string; className?: string; children: ReactNode }) {
  const { Icon, cls, role } = ALERT[tone];
  return (
    <p id={id} role={role} className={`flex items-start gap-2 rounded-md px-3 py-2 text-sm ${cls} ${className}`}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
