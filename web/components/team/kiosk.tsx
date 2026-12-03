"use client";

import { ArrowLeft, CircleAlert, CircleCheck, Delete, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { kioskPunchAction } from "@/app/team-actions";
import type { KioskResult } from "@/lib/team/kiosk";

export type KioskEmployee = { id: string; name: string; position: string; hasPin: boolean; status: string; tone: "in" | "out" | "none" | "leave" | "warn" };

const TONE: Record<KioskEmployee["tone"], string> = {
  in: "bg-success-soft text-success",
  out: "bg-primary-soft text-primary",
  none: "bg-surface-3 text-neutral-strong",
  leave: "bg-info-soft text-info",
  warn: "bg-danger-soft text-danger",
};

const CLOCK = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const DATE = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" });
const BACK_AFTER_MS = 6000;

/** Wall clock (Jakarta), starting from the server's time so the first render matches, then ticking every 15 s. */
function Clock({ initial }: { initial: string }) {
  const [now, setNow] = useState(() => new Date(initial));
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <p className="text-right">
      <span className="block text-3xl font-bold tabular-nums md:text-4xl">{CLOCK.format(now)}</span>
      <span className="text-sm text-muted">{DATE.format(now)}</span>
    </p>
  );
}

/**
 * Shared warehouse tablet: pick your name, type your PIN, done. Big targets (64px+), works by touch or
 * keyboard (digits, Backspace, Enter, Escape), and the result is announced and returns to the list.
 */
export function Kiosk({ employees, business, initialTime, demoPin }: { employees: KioskEmployee[]; business: string; initialTime: string; demoPin?: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<KioskEmployee | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<KioskResult | null>(null);
  const [filter, setFilter] = useState("");
  const [pending, start] = useTransition();
  const pinRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const lastPicked = useRef<string | null>(null);

  const reset = () => {
    setPicked(null);
    setPin("");
    setError(null);
    setResult(null);
  };

  // Focus follows the step: PIN field, result heading, or back to the name that was picked.
  useEffect(() => {
    if (result) resultRef.current?.focus();
    else if (picked) pinRef.current?.focus();
    else if (lastPicked.current) document.getElementById(`k-${lastPicked.current}`)?.focus();
  }, [picked, result]);

  useEffect(() => {
    if (!result) return;
    const t = setTimeout(reset, BACK_AFTER_MS);
    return () => clearTimeout(t);
  }, [result]);

  useEffect(() => {
    if (!picked && !result) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") reset();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked, result]);

  const submit = () => {
    if (!picked || pending) return;
    if (!/^\d{4,6}$/.test(pin)) {
      setError("PIN 4 sampai 6 angka");
      pinRef.current?.focus();
      return;
    }
    start(async () => {
      const r = await kioskPunchAction(picked.id, pin);
      setPin("");
      if (r.ok) {
        setResult(r);
        router.refresh();
      } else {
        setError(r.message);
        pinRef.current?.focus();
      }
    });
  };
  const press = (d: string) => {
    setError(null);
    setPin((p) => (p.length >= 6 ? p : p + d));
    pinRef.current?.focus();
  };

  const shown = filter ? employees.filter((e) => e.name.toLowerCase().includes(filter.toLowerCase())) : employees;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 py-5 md:px-8 md:py-8">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">{business}</p>
          <h1 className="font-serif text-[28px] leading-tight font-bold md:text-[36px]">Absensi</h1>
        </div>
        <Clock initial={initialTime} />
      </header>

      <main className="flex-1">
        {result ? (
          <section className="tile mx-auto max-w-xl text-center" aria-live="assertive">
            <CircleCheck aria-hidden className="mx-auto size-16 text-success" strokeWidth={1.75} />
            <h2 ref={resultRef} tabIndex={-1} className="mt-3 text-[28px] leading-tight font-bold outline-none md:text-[34px]">
              {result.kind === "in" ? "Selamat bekerja" : "Hati-hati di jalan"}, {result.name}
            </h2>
            <p className="mt-2 text-xl">Absen {result.kind === "in" ? "masuk" : "pulang"} tercatat pukul {result.at ? CLOCK.format(new Date(result.at)) : ""}</p>
            <p className="mt-4 text-sm text-muted">Kembali ke daftar nama dalam beberapa detik.</p>
            <button type="button" onClick={reset} className="btn-primary mt-5 min-h-16 w-full text-lg">Selesai</button>
          </section>
        ) : picked ? (
          <section className="tile mx-auto max-w-md" aria-labelledby="pin-title">
            <button type="button" onClick={reset} className="btn-ghost -ml-2 min-h-12 text-base">
              <ArrowLeft aria-hidden className="size-5" />
              Bukan saya
            </button>
            <h2 id="pin-title" className="mt-2 text-2xl font-bold">{picked.name}</h2>
            <p className="text-sm text-muted">{picked.status}. Masukkan PIN untuk absen {picked.tone === "in" ? "pulang" : "masuk"}.</p>
            <form
              className="mt-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <label htmlFor="kiosk-pin" className="label">PIN</label>
              <input
                ref={pinRef}
                id="kiosk-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                value={pin}
                onChange={(e) => {
                  setError(null);
                  setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "kiosk-err" : "kiosk-pin-hint"}
                className="input h-16 w-full text-center text-3xl tracking-[0.5em] tabular-nums"
              />
              {error ? (
                <p id="kiosk-err" role="alert" className="mt-2 flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2 text-base text-danger">
                  <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
                  {error}
                </p>
              ) : (
                <p id="kiosk-pin-hint" className="hint mt-2">{demoPin ? `Data demo: PIN semua karyawan ${demoPin}.` : "4 sampai 6 angka. Lupa PIN? Minta Owner atau Admin."}</p>
              )}
              <div className="mt-4 grid grid-cols-3 gap-3" role="group" aria-label="Tombol angka">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                  <button key={d} type="button" onClick={() => press(d)} disabled={pending} className="btn min-h-16 text-2xl font-semibold tabular-nums">{d}</button>
                ))}
                <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} disabled={pending || !pin} className="btn min-h-16" aria-label="Hapus satu angka">
                  <Delete aria-hidden className="size-6" />
                </button>
                <button type="button" onClick={() => press("0")} disabled={pending} className="btn min-h-16 text-2xl font-semibold">0</button>
                <button type="submit" disabled={pending || pin.length < 4} aria-busy={pending || undefined} className="btn-primary min-h-16 text-lg">
                  {pending ? <LoaderCircle aria-hidden className="size-6 animate-spin" /> : "OK"}
                  {pending && <span className="sr-only">Memproses…</span>}
                </button>
              </div>
            </form>
          </section>
        ) : employees.length === 0 ? (
          <section className="tile mx-auto max-w-xl">
            <h2 className="text-xl font-semibold">Belum ada karyawan</h2>
            <p className="mt-2 text-muted">Owner atau Admin menambahkan karyawan dan PIN-nya di halaman Karyawan. Setelah itu nama mereka tampil di sini.</p>
          </section>
        ) : (
          <section aria-labelledby="pick-title">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <h2 id="pick-title" className="text-xl font-semibold">Pilih nama Anda</h2>
              {employees.length > 9 && (
                <div className="w-full sm:w-72">
                  <label htmlFor="kiosk-find" className="sr-only">Cari nama</label>
                  <input id="kiosk-find" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Cari nama" className="input h-12 w-full text-base" />
                </div>
              )}
            </div>
            {shown.length === 0 ? (
              <p className="text-muted">Tidak ada nama yang cocok dengan &ldquo;{filter}&rdquo;.</p>
            ) : (
              <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
                {shown.map((e) => (
                  <li key={e.id}>
                    <button
                      id={`k-${e.id}`}
                      type="button"
                      disabled={!e.hasPin}
                      onClick={() => {
                        lastPicked.current = e.id;
                        setPicked(e);
                      }}
                      className="card card-lift flex min-h-28 w-full flex-col items-start gap-2 p-5 text-left disabled:shadow-none"
                    >
                      <span className="text-xl leading-tight font-semibold">{e.name}</span>
                      <span className="text-sm text-muted">{e.position || "Karyawan"}</span>
                      <span className={`tag ${e.hasPin ? TONE[e.tone] : TONE.none}`}>{e.hasPin ? e.status : "Belum ada PIN, minta Admin"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
