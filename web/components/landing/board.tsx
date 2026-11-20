import { LogoMark } from "@/components/logo";
import type { ReactNode } from "react";
import { BoardLive, Readout } from "./board-live";
import type { LandingCopy } from "./copy";

type BoardCopy = LandingCopy["board"];

/*
 * "Cara kerja" board: Drack Omni as the circuit board between marketplaces and operations.
 * Inputs (channels) on the left feed the central chip through traces; outputs (warehouse,
 * labels, profit) leave on the right. The chip in the middle carries the name and a short
 * role line; modules and traces are decorative and aria-hidden. Desktop (lg+) uses a fixed-height grid so the SVG traces line up
 * with the modules; smaller screens stack the parts with short vertical connectors.
 */

type Input = { name: string; tag: string; display: string; led: string };
type Output = { name: string; tag: string; display: string };
const LEDS = ["bg-ch-shopee", "bg-ch-tiktok", "bg-ch-tokopedia", "bg-ch-manual"];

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

function OutputModule({ m }: { m: Output }) {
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

export function Board({ children, copy }: { children: ReactNode; copy: BoardCopy }) {
  const inputs: Input[] = copy.inputs.map((name, i) => ({ name, tag: `IN-0${i + 1}`, display: copy.inputDisplays[i]!, led: LEDS[i]! }));
  const outputs: Output[] = copy.outputs.map((name, i) => ({ name, tag: `OUT-0${i + 1}`, display: copy.outputDisplays[i]! }));
  return (
    <BoardLive className="board relative mx-auto max-w-6xl rounded-[28px] p-4 sm:p-6 lg:p-8">
      {/* silkscreen and hardware details */}
      <Screw className="top-3 left-3" />
      <Screw className="top-3 right-3" />
      <Screw className="bottom-3 left-3" />
      <Screw className="right-3 bottom-3" />
      <div aria-hidden className="mb-4 flex items-center justify-between gap-4 px-2 lg:mb-6">
        <span className="board-mono text-muted">{copy.header}</span>
        <span className="flex items-center gap-1.5">
          <Led />
          <Led />
          <Led className="bg-warning" />
        </span>
      </div>

      <div className="flex flex-col gap-0 lg:grid lg:grid-cols-[150px_80px_456px_80px_150px] lg:items-start lg:justify-center xl:grid-cols-[200px_96px_480px_96px_200px]">
        {/* inputs */}
        <div className="board-bay rounded-xl p-2.5 lg:flex lg:h-[640px] lg:flex-col lg:justify-between lg:p-0 lg:shadow-none lg:[background:none]">
          <p aria-hidden className="board-mono mb-2 px-1 text-muted lg:hidden">{copy.inLabel}</p>
          <div className="grid grid-cols-2 gap-2.5 lg:flex lg:h-full lg:flex-col lg:justify-between lg:gap-0">
            {inputs.map((m) => (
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
          <p aria-hidden className="board-mono mb-2 px-1 text-muted lg:hidden">{copy.outLabel}</p>
          <div className="grid gap-2.5 sm:grid-cols-3 lg:flex lg:h-full lg:flex-col lg:justify-between lg:gap-0">
            {outputs.map((m) => (
              <OutputModule key={m.name} m={m} />
            ))}
          </div>
        </div>
      </div>

      {/* vents */}
      <div aria-hidden className="mt-6 hidden items-center justify-between px-2 lg:flex">
        <span className="board-vents" />
        <span className="board-mono text-muted">{copy.rev}</span>
        <span className="board-vents" />
      </div>
    </BoardLive>
  );
}

/** The core chip in the "Cara kerja" diagram: mark, name, a one-line role and the readout. */
export function CoreChip({ copy }: { copy: BoardCopy }) {
  return (
    <div className="board-chip relative w-full rounded-[22px] p-5 sm:p-7">
      <div aria-hidden className="flex items-center justify-between">
        <span className="flex gap-1">
          <span className="h-1.5 w-1 rounded-full bg-fg/70" />
          <span className="h-1.5 w-1 rounded-full bg-fg/70" />
          <span className="h-1.5 w-1 rounded-full bg-fg/70" />
        </span>
        <span className="board-mono text-muted">DO-1</span>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <LogoMark size={44} />
        <div>
          <p className="text-[24px] leading-tight font-bold text-fg">Drack Omni</p>
          <p className="board-mono text-primary">{copy.chipRole}</p>
        </div>
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">{copy.chipBody}</p>
      <div aria-hidden className="board-readout mt-5">
        <span className="text-[#6f86b8]">‹</span>
        <Readout phrases={copy.readout} />
        <span className="text-[#6f86b8]">›</span>
      </div>
    </div>
  );
}
