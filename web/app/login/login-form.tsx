"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/app/auth-actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="email" className="label">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required defaultValue={state?.email} className="input w-full" />
      </div>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input w-full" />
        <p className="mt-1 text-right">
          <Link href="/lupa-password" className="inline-flex min-h-11 items-center text-sm text-primary hover:underline md:min-h-9">Lupa password?</Link>
        </p>
      </div>
      {state?.error && (
        <p role="alert" className="rounded-md bg-danger-soft p-3 text-sm text-danger">{state.error}</p>
      )}
      <button type="submit" disabled={pending} className="btn-primary min-h-11! w-full disabled:opacity-60">
        {pending ? "Memproses…" : "Masuk"}
      </button>
    </form>
  );
}
