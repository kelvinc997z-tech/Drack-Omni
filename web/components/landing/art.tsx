/*
 * Monochrome illustrations for the four advantage tiles, drawn in SVG (isometric-ish, lit from
 * the top left). Decorative: each tile's text names the subject.
 */
const STROKE = "rgb(255 255 255 / 0.18)";

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-top`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f4f7fb" />
        <stop offset="1" stopColor="#9aa6b8" />
      </linearGradient>
      <linearGradient id={`${id}-l`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#8592a6" />
        <stop offset="1" stopColor="#2b3342" />
      </linearGradient>
      <linearGradient id={`${id}-r`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#c8d0dc" />
        <stop offset="1" stopColor="#4a5568" />
      </linearGradient>
      <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#2a7bff" stopOpacity="0.35" />
        <stop offset="1" stopColor="#2a7bff" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

/** An isometric box at (x, y) with width w (left face), depth d (right face), height h. */
function Box({ id, x, y, w, d, h }: { id: string; x: number; y: number; w: number; d: number; h: number }) {
  const k = 0.5; // iso slope
  const top = `M${x} ${y} l${w} ${w * k} l${d} ${-d * k} l${-w} ${-w * k} z`;
  const left = `M${x} ${y} l${w} ${w * k} v${h} l${-w} ${-w * k} z`;
  const right = `M${x + w} ${y + w * k} l${d} ${-d * k} v${h} l${-d} ${d * k} z`;
  return (
    <g stroke={STROKE} strokeWidth="0.8" strokeLinejoin="round">
      <path d={left} fill={`url(#${id}-l)`} />
      <path d={right} fill={`url(#${id}-r)`} />
      <path d={top} fill={`url(#${id}-top)`} />
    </g>
  );
}

/** Pesanan: a stack of parcels with a label and tape. */
export function ParcelsArt() {
  const id = "art-p";
  return (
    <svg aria-hidden viewBox="0 0 200 160" className="h-auto w-full">
      <Defs id={id} />
      <ellipse className="art-glow" cx="100" cy="132" rx="80" ry="18" fill={`url(#${id}-glow)`} />
      <Box id={id} x={40} y={92} w={56} d={56} h={30} />
      {/* tape and label on the bottom parcel */}
      <path d="M68 106 l28 14 v30 l-28 -14 z" fill="rgb(15 29 51 / 0.35)" />
      <g className="art-label">
        <path d="M116 99 l18 -9 v10 l-18 9 z" fill="#ffffff" opacity="0.9" />
        <path d="M119 101 l12 -6 M119 104 l9 -4.5" stroke="#1e2a3d" strokeWidth="1" />
      </g>
      <g className="art-bob art-bob-1">
        <Box id={id} x={70} y={58} w={44} d={44} h={26} />
      </g>
      <g className="art-bob art-bob-2">
        <Box id={id} x={92} y={28} w={32} d={32} h={20} />
      </g>
    </svg>
  );
}

/** Stok: a barcode label on a box with a scan line. */
export function BarcodeArt() {
  const id = "art-b";
  const bars = [0, 3, 5, 9, 11, 12, 16, 19, 21, 24, 27, 28, 32, 35, 37];
  return (
    <svg aria-hidden viewBox="0 0 200 160" className="h-auto w-full">
      <Defs id={id} />
      <ellipse className="art-glow" cx="100" cy="134" rx="82" ry="18" fill={`url(#${id}-glow)`} />
      <Box id={id} x={44} y={70} w={64} d={50} h={46} />
      {/* label on the left face, skewed to the face */}
      <g transform="matrix(1 0.5 0 1 52 76)">
        <rect width="48" height="30" rx="2" fill="#f4f7fb" />
        {bars.map((b) => (
          <rect key={b} x={5 + b} y="5" width={b % 3 === 0 ? 2 : 1} height="16" fill="#1e2a3d" />
        ))}
        <rect x="5" y="24" width="30" height="2" fill="#8592a6" />
      </g>
      {/* scan beam: sweeps across the label */}
      <g className="art-scan">
        <path d="M150 40 L76 102" stroke="#5fe0e4" strokeWidth="1.5" opacity="0.8" />
        <path d="M150 40 L66 96 L86 108 z" fill="#22c3c9" opacity="0.12" />
        <rect x="146" y="30" width="22" height="14" rx="3" transform="rotate(-30 157 37)" fill={`url(#${id}-r)`} stroke={STROKE} />
      </g>
      <circle className="art-blink" cx="76" cy="102" r="2.5" fill="#5fe0e4" />
    </svg>
  );
}

/** Gudang: warehouse shelving with boxes on the levels. */
export function ShelvesArt() {
  const id = "art-s";
  return (
    <svg aria-hidden viewBox="0 0 200 160" className="h-auto w-full">
      <Defs id={id} />
      <ellipse className="art-glow" cx="100" cy="138" rx="86" ry="16" fill={`url(#${id}-glow)`} />
      <g stroke="#c8d0dc" strokeWidth="3" strokeLinecap="round">
        <path d="M40 46 v86 M150 18 v86 M118 30 v86 M72 34 v86" opacity="0.85" />
      </g>
      {[0, 1, 2].map((lvl) => (
        <path key={lvl} d={`M40 ${60 + lvl * 34} L118 ${99 + lvl * 34 - 39} L150 ${44 + lvl * 34} L72 ${5 + lvl * 34 + 39}`} fill="none" stroke="#e2e8f0" strokeWidth="2.5" strokeLinejoin="round" opacity="0.9" />
      ))}
      <g className="art-pick art-pick-1"><Box id={id} x={50} y={34} w={18} d={16} h={14} /></g>
      <g className="art-pick art-pick-2"><Box id={id} x={86} y={48} w={20} d={16} h={14} /></g>
      <g className="art-pick art-pick-3"><Box id={id} x={60} y={70} w={22} d={18} h={14} /></g>
      <g className="art-pick art-pick-4"><Box id={id} x={100} y={80} w={18} d={16} h={14} /></g>
      <g className="art-pick art-pick-5"><Box id={id} x={52} y={106} w={18} d={18} h={12} /></g>
    </svg>
  );
}

/** Laba: rising bars on a plinth with a trend line. */
export function ChartArt() {
  const id = "art-c";
  const bars = [
    { x: 46, h: 24 },
    { x: 72, h: 40 },
    { x: 98, h: 56 },
    { x: 124, h: 78 },
  ];
  return (
    <svg aria-hidden viewBox="0 0 200 160" className="h-auto w-full">
      <Defs id={id} />
      <ellipse className="art-glow" cx="100" cy="136" rx="84" ry="18" fill={`url(#${id}-glow)`} />
      {bars.map((b, i) => (
        <g key={i} className="art-bar" style={{ animationDelay: `${i * 0.12}s` }}>
          <Box id={id} x={b.x} y={118 - b.h - (i * 13) / 2 + 6} w={14} d={10} h={b.h} />
        </g>
      ))}
      <path className="art-line" pathLength={1} d="M40 104 L78 80 L104 70 L132 40 L160 22" fill="none" stroke="#5fe0e4" strokeWidth="2" strokeLinecap="round" />
      <circle className="art-dot" cx="160" cy="22" r="4" fill="#5fe0e4" />
    </svg>
  );
}
