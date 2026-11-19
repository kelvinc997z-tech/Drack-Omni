import { ArrowRight, LogIn } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BoardLive, Readout } from "./board-live";

/*
 * Hero "board": Drack Omni as the circuit board between marketplaces and operations.
 * Inputs (channels) on the left feed the central chip through traces; outputs (warehouse,
 * labels, profit) leave on the right; a shipping label prints out of the slot under the chip
 * and carries the call to action. Everything except the chip text and the label CTA is
 * decorative and aria-hidden. Desktop (lg+) uses a fixed-height grid so the SVG traces line up
 * with the modules; smaller screens stack the parts with short vertical connectors.
 */

type Input = { name: string; tag: string; display: string; led: string };
const INPUTS: Input[] = [
  { name: "Shopee", tag: "IN-01", display: "OPEN PLATFORM", led: "bg-ch-shopee" },
  { name: "TikTok Shop", tag: "IN-02", display: "PARTNER API", led: "bg-ch-tiktok" },
  { name: "Tokopedia", tag: "IN-03", display: "VIA TIKTOK SHOP", led: "bg-ch-tokopedia" },
  { name: "Manual & kasir", tag: "IN-04", display: "WA · IG · POS", led: "bg-ch-manual" },
];
const OUTPUTS: { name: string; tag: string; display: string }[] = [
  { name: "Gudang & stok", tag: "OUT-01", display: "STOK TERSEDIA" },
  { name: "Label & resi", tag: "OUT-02", display: "SIAP KIRIM" },
  { name: "Laporan laba", tag: "OUT-03", display: "LABA PER TOKO" },
];

// Desktop geometry (px): side columns are 640 tall; module centres and chip ports in that space.
const H = 640;
const IN_Y = [56, 232, 408, 584];
const IN_PORT = [150, 182, 214, 246];
const IN_X = [0.55, 0.3, 0.5, 0.7];
const OUT_PORT = [170, 210, 250];
const OUT_Y = [60, 320, 580];
const OUT_X = [0.6, 0.65, 0.35];

function inPaths(w: number) {
  return IN_Y.map((y, i) => `M0 ${y} H${Math.round(w * IN_X[i]!)} V${IN_PORT[i]} H${w}`);
}
function outPaths(w: number) {
  return OUT_Y.map((y, i) => `M0 ${OUT_PORT[i]} H${Math.round(w * OUT_X[i]!)} V${y} H${w}`);
}

/** One gap of traces with packets. `w` is the gap width at this breakpoint, so nothing is stretched. */
function Traces({ w, paths, className, delay = 0 }: { w: number; paths: string[]; className: string; delay?: number }) {
  return (
    <svg data-traces aria-hidden width={w} height={H} viewBox={`0 0 ${w} ${H}`} className={`board-traces ${className}`}>
      {paths.map((d) => (
        <g key={d}>
          <path d={d} className="board-groove" />
          <path d={d} className="board-wire" />
        </g>
      ))}
      {paths.map((d, i) => (
        <circle key={`p${i}`} r="4" className="board-packet">
          <animateMotion dur="2.6s" begin={`${delay + i * 0.55}s`} repeatCount="indefinite" path={d} />
        </circle>
      ))}
      {paths.map((d, i) => {
        const [, x0, y0] = /^M(\S+) (\S+)/.exec(d)!;
        return <circle key={`n${i}`} cx={x0} cy={y0} r="4" className="board-node" />;
      })}
    </svg>
  );
}

function Led({ className = "bg-primary" }: { className?: string }) {
  return <span aria-hidden className={`board-led ${className}`} />;
}

function Screw({ className }: { className: string }) {
  return <span aria-hidden className={`board-screw ${className}`} />;
}

function InputModule({ m }: { m: Input }) {
  return (
    <div className="soft flex flex-col justify-between gap-2 rounded-lg p-3 lg:h-28">
      <div className="flex items-center justify-between">
        <span className="board-mono text-muted">{m.tag}</span>
        <Led className={m.led} />
      </div>
      <span className="board-display">{m.display}</span>
      <span className="text-[15px] leading-tight font-semibold text-fg">{m.name}</span>
    </div>
  );
}

function OutputModule({ m }: { m: (typeof OUTPUTS)[number] }) {
  return (
    <div className="soft relative flex flex-col justify-between gap-2 rounded-lg p-3 pb-5 lg:h-[120px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] leading-tight font-semibold text-fg">{m.name}</span>
        <Led />
      </div>
      <span className="board-display">{m.display}</span>
      <span className="board-mono text-muted">{m.tag}</span>
      {/* cartridge pins */}
      <span aria-hidden className="board-pins absolute inset-x-6 bottom-1.5 h-1.5" />
    </div>
  );
}

function Connector() {
  return (
    <div aria-hidden className="board-vconn mx-auto lg:hidden">
      <span className="board-vpacket" />
    </div>
  );
}

export function HeroBoard({ children }: { children: ReactNode }) {
  return (
    <BoardLive className="board relative mx-auto max-w-6xl rounded-[28px] p-4 sm:p-6 lg:p-8">
      {/* silkscreen and hardware details */}
      <Screw className="top-3 left-3" />
      <Screw className="top-3 right-3" />
      <Screw className="bottom-3 left-3" />
      <Screw className="right-3 bottom-3" />
      <div aria-hidden className="mb-4 flex items-center justify-between gap-4 px-2 lg:mb-6">
        <span className="board-mono text-muted">DRACK OMNI · DO-1 · BACK OFFICE BOARD</span>
        <span className="flex items-center gap-1.5">
          <Led />
          <Led />
          <Led className="bg-warning" />
        </span>
      </div>

      <div className="flex flex-col gap-0 lg:grid lg:grid-cols-[150px_80px_456px_80px_150px] lg:items-start lg:justify-center xl:grid-cols-[200px_96px_480px_96px_200px]">
        {/* inputs */}
        <div className="board-bay rounded-xl p-2.5 lg:flex lg:h-[640px] lg:flex-col lg:justify-between lg:p-0 lg:shadow-none lg:[background:none]">
          <p aria-hidden className="board-mono mb-2 px-1 text-muted lg:hidden">IN · KANAL PENJUALAN</p>
          <div className="grid grid-cols-2 gap-2.5 lg:flex lg:h-full lg:flex-col lg:justify-between lg:gap-0">
            {INPUTS.map((m) => (
              <InputModule key={m.name} m={m} />
            ))}
          </div>
        </div>
        <Traces w={80} paths={inPaths(80)} className="hidden lg:block xl:hidden" />
        <Traces w={96} paths={inPaths(96)} className="hidden xl:block" />
        <Connector />

        {/* chip + printed label */}
        <div className="flex min-w-0 flex-col items-center lg:pt-10">{children}</div>

        <Traces w={80} paths={outPaths(80)} className="hidden lg:block xl:hidden" delay={1.3} />
        <Traces w={96} paths={outPaths(96)} className="hidden xl:block" delay={1.3} />
        <Connector />

        {/* outputs */}
        <div className="board-bay rounded-xl p-2.5 lg:flex lg:h-[640px] lg:flex-col lg:justify-between lg:p-0 lg:shadow-none lg:[background:none]">
          <p aria-hidden className="board-mono mb-2 px-1 text-muted lg:hidden">OUT · OPERASI</p>
          <div className="grid gap-2.5 sm:grid-cols-3 lg:flex lg:h-full lg:flex-col lg:justify-between lg:gap-0">
            {OUTPUTS.map((m) => (
              <OutputModule key={m.name} m={m} />
            ))}
          </div>
        </div>
      </div>

      {/* vents */}
      <div aria-hidden className="mt-6 hidden items-center justify-between px-2 lg:flex">
        <span className="board-vents" />
        <span className="board-mono text-muted">REV 2026.11 · ID</span>
        <span className="board-vents" />
      </div>
    </BoardLive>
  );
}

/** The central chip: real heading and copy, with the decorative readout. */
export function Chip({ title, lead }: { title: ReactNode; lead: ReactNode }) {
  return (
    <div className="board-chip relative w-full rounded-[22px] p-5 sm:p-7">
      <div aria-hidden className="flex items-center justify-between">
        <span className="flex gap-1">
          <span className="h-1.5 w-1 rounded-full bg-fg/70" />
          <span className="h-1.5 w-1 rounded-full bg-fg/70" />
          <span className="h-1.5 w-1 rounded-full bg-fg/70" />
        </span>
        <span className="soft-inset grid size-9 place-items-center rounded-lg text-[12px] font-bold text-primary">DO</span>
      </div>
      <p className="board-mono mt-3 text-primary">Drack Omni · ERP omnichannel</p>
      <h1 id="hero-title" className="mt-2 text-[34px] leading-[1.04] font-bold tracking-[-0.02em] text-fg uppercase sm:text-[44px] lg:text-[40px] xl:text-[44px]">
        {title}
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted sm:text-[16px]">{lead}</p>
      <div aria-hidden className="board-readout mt-5">
        <span className="text-[#6f86b8]">‹</span>
        <Readout />
        <span className="text-[#6f86b8]">›</span>
      </div>
    </div>
  );
}

/** Shipping label printing out of the slot under the chip; carries the call to action. */
export function PrintedLabel() {
  return (
    <div className="relative w-full max-w-[400px]">
      <div aria-hidden className="board-slot mx-auto mt-5 h-3 w-[86%] rounded-full" />
      <div className="relative mx-auto -mt-1.5 w-[80%] overflow-hidden pb-4">
        <div className="board-label rounded-b-md px-4 pt-4 pb-4 text-[#0f1d33]">
          <div aria-hidden className="flex items-start justify-between gap-3 border-b border-dashed border-[#9aa6b8] pb-2 font-mono text-[11px] leading-tight">
            <span>
              <span className="block font-bold">LABEL PENGIRIMAN</span>
              <span className="block">J&amp;T Express · Reguler</span>
            </span>
            <span className="text-right">
              <span className="block">Resi</span>
              <span className="block font-bold">JT7788120911</span>
            </span>
          </div>
          <div aria-hidden className="mt-2 font-mono text-[11px] leading-snug">
            <span className="block">No. pesanan 261100111840 · Shopee</span>
            <span className="block">Kemeja Oxford Putih - M × 1 · Rak A-01-01</span>
          </div>
          <div aria-hidden className="board-barcode mt-2 h-7" />
          <div className="mt-3 flex flex-col gap-2">
            <Link href="/login" className="btn-primary min-h-11 w-full">
              <LogIn aria-hidden className="size-4" />
              Masuk ke dashboard
            </Link>
            <a href="#fitur" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md text-sm font-semibold text-[#1e4fc2] hover:underline">
              Lihat semua fitur
              <ArrowRight aria-hidden className="size-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
