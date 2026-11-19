"use client";

import { CircleCheck, Minus, PackageCheck, Plus, ScanBarcode, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { completePackingAction, lookupPackOrderAction } from "@/app/fulfilment-actions";
import { STATUS_LABEL } from "@/lib/format";
import type { PackOrder } from "@/lib/fulfilment/packing-server";
import { applyScan, verifyPacking, type PackCounts } from "@/lib/fulfilment/packing";

export type QueueItem = { id: string; externalOrderId: string; trackingNo: string | null; buyerName: string; units: number; status: string };

type Feedback = { tone: "ok" | "warn" | "error" | "done"; text: string } | null;

const TONE: Record<NonNullable<Feedback>["tone"], string> = {
  ok: "bg-success-soft text-success",
  done: "bg-success-soft text-success",
  warn: "bg-warning-soft text-warning",
  error: "bg-danger-soft text-danger",
};

/** Short beep so staff hear a wrong scan without looking at the screen. */
function beep(ok: boolean) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 880 : 220;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.08 : 0.25));
    osc.onended = () => ctx.close();
  } catch {
    // Audio is a nicety; ignore browsers that block it.
  }
}

export function PackingStation({ queue }: { queue: QueueItem[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [order, setOrder] = useState<PackOrder | null>(null);
  const [counts, setCounts] = useState<PackCounts>({});
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [pending, start] = useTransition();
  const [log, setLog] = useState<{ no: string; text: string }[]>([]);

  const v = order ? verifyPacking(order.lines, counts) : null;
  const focus = () => {
    requestAnimationFrame(() => input.current?.focus());
  };
  useEffect(focus, [order]);

  const loadOrder = (raw: string) => {
    if (!raw.trim()) return;
    start(async () => {
      const r = await lookupPackOrderAction(raw);
      if (r.ok && r.order) {
        setOrder(r.order);
        setCounts({});
        setFeedback({ tone: "ok", text: r.order.packedAt ? `${r.order.externalOrderId} sudah pernah dipacking. Scan ulang untuk verifikasi.` : `Pesanan ${r.order.externalOrderId} dibuka. Scan setiap barang.` });
        beep(true);
      } else {
        setFeedback({ tone: "error", text: r.message });
        beep(false);
      }
      setCode("");
      focus();
    });
  };

  const finish = () => {
    if (!order || !v?.complete) return;
    start(async () => {
      const r = await completePackingAction(order.id, counts);
      if (r?.ok) {
        setLog((l) => [{ no: order.externalOrderId, text: r.message }, ...l].slice(0, 8));
        setFeedback({ tone: "done", text: r.message });
        setOrder(null);
        setCounts({});
        beep(true);
        router.refresh();
      } else {
        setFeedback({ tone: "error", text: r?.message ?? "Gagal menyimpan" });
        beep(false);
      }
      focus();
    });
  };

  const scanItem = (raw: string) => {
    if (!order) return;
    if (!raw.trim()) {
      // Enter on an empty field finishes a complete order (scanner users never leave the keyboard).
      if (v?.complete) finish();
      return;
    }
    const { result, counts: next } = applyScan(order.lines, counts, raw);
    setCounts(next);
    const line = "key" in result ? order.lines.find((l) => l.key === result.key) : undefined;
    if (result.kind === "ok") {
      const after = verifyPacking(order.lines, next);
      setFeedback({ tone: "ok", text: after.complete ? "Semua barang lengkap. Tekan Enter atau Selesai packing." : `${line?.name}: ${next[result.key]} dari ${line?.qty}` });
      beep(true);
    } else if (result.kind === "over_scan") {
      setFeedback({ tone: "warn", text: `Kelebihan: ${line?.name} cukup ${line?.qty}. Jangan masukkan ke paket.` });
      beep(false);
    } else {
      setFeedback({ tone: "error", text: `Barang salah: "${result.code}" tidak ada di pesanan ini. Kembalikan ke rak.` });
      beep(false);
    }
    setCode("");
  };

  const adjust = (key: string, d: number, max: number) => {
    setCounts((c) => ({ ...c, [key]: Math.max(0, Math.min(max, (c[key] ?? 0) + d)) }));
    focus();
  };

  const reset = () => {
    setOrder(null);
    setCounts({});
    setFeedback(null);
    setCode("");
    focus();
  };

  return (
    <div className="grid gap-4 md:gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4 md:space-y-5">
        <section className="card p-4 md:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (order) scanItem(code);
              else loadOrder(code);
            }}
          >
            <label htmlFor="pack-scan" className="text-[15px] font-semibold">
              {order ? "Scan barcode atau SKU barang" : "Scan no. pesanan atau resi"}
            </label>
            <p className="mt-0.5 text-xs text-muted">{order ? "Satu scan = satu unit. Bisa juga ketik lalu tekan Enter." : "Arahkan scanner ke label pengiriman, atau ketik lalu tekan Enter."}</p>
            <div className="mt-3 flex gap-2">
              <div className="relative min-w-0 flex-1">
                <ScanBarcode aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
                <input
                  ref={input}
                  id="pack-scan"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  enterKeyHint="go"
                  aria-describedby="pack-feedback"
                  className="input code h-14! w-full pl-12 text-lg!"
                />
              </div>
              <button type="submit" className="btn-primary h-14 px-6" disabled={pending}>
                {order ? "Scan" : "Buka"}
              </button>
            </div>
          </form>
          <div id="pack-feedback" role="status" aria-live="assertive" className="mt-3 min-h-11">
            {feedback && (
              <p className={`flex items-start gap-2 rounded-md px-3 py-2.5 text-sm font-medium ${TONE[feedback.tone]}`}>
                {feedback.tone === "ok" || feedback.tone === "done" ? <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />}
                {feedback.text}
              </p>
            )}
          </div>
        </section>

        {/* Bento: three small figure tiles under the scan tile, from the live queue and this session */}
        {!order && (
          <div className="grid grid-cols-3 gap-2 sm:gap-3 md:gap-4">
            {[
              { label: "Pesanan di antrean", value: queue.length, note: queue.length >= 100 ? "100 terlama ditampilkan" : "Belum dipacking" },
              { label: "Unit untuk dipacking", value: queue.reduce((a, q) => a + q.units, 0), note: "Dari pesanan di antrean" },
              { label: "Dipacking sesi ini", value: log.length, note: "Sejak halaman dibuka" },
            ].map((f) => (
              <div key={f.label} className="tile max-sm:p-3">
                <p className="eyebrow max-sm:text-[11.5px] max-sm:tracking-[0.04em]">{f.label}</p>
                <p className="mt-1.5 text-xl leading-tight font-semibold tabular-nums sm:text-2xl">{f.value.toLocaleString("id-ID")}</p>
                <p className="mt-1 text-xs text-muted max-sm:hidden">{f.note}</p>
              </div>
            ))}
          </div>
        )}

        {order && v && (
          <section className="card" aria-label={`Packing ${order.externalOrderId}`}>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3.5 md:px-5">
              <div className="min-w-0">
                <p className="code text-base font-semibold">{order.externalOrderId}</p>
                <p className="text-xs text-muted">{order.storeName} · {order.buyerName}, {order.buyerCity} · {order.courier} · {STATUS_LABEL[order.status]}</p>
              </div>
              <button type="button" onClick={reset} className="btn-ghost md:min-h-11">
                <X aria-hidden className="size-4" />
                Ganti pesanan
              </button>
            </div>
            <div className="px-4 pt-4 md:px-5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{v.scanned} dari {v.total} unit</span>
                <span className="text-muted">{v.complete ? "Lengkap" : `${v.total - v.scanned} lagi`}</span>
              </div>
              <div className="soft-inset mt-2 h-2.5 overflow-hidden rounded-full" role="progressbar" aria-valuemin={0} aria-valuemax={v.total} aria-valuenow={v.scanned} aria-label="Progres packing">
                <div className={`h-full transition-[width] duration-200 ${v.complete ? "bg-success" : "bg-primary"}`} style={{ width: `${(v.scanned / Math.max(1, v.total)) * 100}%` }} />
              </div>
            </div>
            <ul className="divide-y divide-border py-2">
              {order.lines.map((l) => {
                const n = counts[l.key] ?? 0;
                const done = n >= l.qty;
                return (
                  <li key={l.key} className={`flex items-center gap-3 px-4 py-3 md:px-5 ${done ? "bg-success-soft/50" : ""}`}>
                    <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-md ${done ? "bg-success text-on-success" : "bg-surface-3 text-muted"}`}>
                      {done ? <CircleCheck className="size-4" /> : <PackageCheck className="size-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{l.name}</p>
                      <p className="code text-muted">{l.sku}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" className="btn btn-icon md:min-h-11 md:min-w-11" aria-label={`Kurangi ${l.name}`} disabled={n === 0} onClick={() => adjust(l.key, -1, l.qty)}>
                        <Minus aria-hidden className="size-4" />
                      </button>
                      <span className="w-16 text-center text-lg font-semibold tabular-nums" aria-label={`${n} dari ${l.qty}`}>
                        {n}<span className="text-sm font-normal text-muted">/{l.qty}</span>
                      </span>
                      <button type="button" className="btn btn-icon md:min-h-11 md:min-w-11" aria-label={`Tambah ${l.name}`} disabled={done} onClick={() => adjust(l.key, 1, l.qty)}>
                        <Plus aria-hidden className="size-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3 md:px-5">
              <button type="button" className="btn-primary min-h-12 px-5 text-base md:min-h-12" disabled={!v.complete || pending} onClick={finish}>
                <PackageCheck aria-hidden className="size-4" />
                {order.status === "to_process" ? "Selesai packing & atur pengiriman" : "Selesai packing"}
              </button>
              {!v.complete && <span className="text-xs text-muted">Tombol aktif setelah semua barang terscan.</span>}
            </div>
          </section>
        )}
      </div>

      <aside className="min-w-0 space-y-4 md:space-y-5">
        <section className="card">
          <div className="border-b border-border px-4 py-3.5 md:px-5">
            <h2 className="text-[15px] font-semibold">Antrean packing</h2>
            <p className="mt-0.5 text-xs text-muted">Perlu Diproses dan Siap Kirim yang belum dipacking</p>
          </div>
          {queue.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted md:px-5">Antrean kosong. Pesanan baru muncul setelah dibayar.</p>
          ) : (
            <ul className="max-h-[28rem] divide-y divide-border overflow-y-auto">
              {queue.map((q) => (
                <li key={q.id}>
                  <button type="button" onClick={() => loadOrder(q.externalOrderId)} disabled={pending} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-primary-soft/55 md:px-5">
                    <span className="min-w-0 flex-1">
                      <span className="code block truncate font-medium">{q.externalOrderId}</span>
                      <span className="block truncate text-xs text-muted">{q.buyerName} · {q.status}</span>
                    </span>
                    <span className="text-sm tabular-nums text-muted">{q.units} unit</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        {log.length > 0 && (
          <section className="card">
            <h2 className="border-b border-border px-4 py-3.5 text-[15px] font-semibold md:px-5">Dipacking sesi ini</h2>
            <ul className="divide-y divide-border">
              {log.map((l, i) => (
                <li key={i} className="px-4 py-2.5 text-sm md:px-5">{l.text}</li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
