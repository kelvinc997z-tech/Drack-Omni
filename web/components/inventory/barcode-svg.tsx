import { barcodeModules, detectBarcodeType, isCode128Text, isValidGtin } from "@/lib/inventory/barcodes";
import type { BarcodeType } from "@/lib/types";

/**
 * Barcode as inline SVG (no external service, prints sharp). EAN-13 / UPC-A when the digits validate,
 * else Code 128 of the text. Bars are merged runs of modules; a quiet zone of 10 modules on each side.
 */
/** `stretch`: fill the box (bars scale evenly across the width; use with showText={false} and print the digits as HTML). */
export function BarcodeSvg({ value, type, height = 40, className = "", showText = true, stretch = false }: { value: string; type?: BarcodeType; height?: number; className?: string; showText?: boolean; stretch?: boolean }) {
  const t = type ?? detectBarcodeType(value);
  const usable = t === "code128" ? isCode128Text(value) : isValidGtin(value);
  const kind: BarcodeType = usable ? t : "code128";
  if (!isCode128Text(value)) return <span className="text-xs text-danger">Barcode tidak valid</span>;
  const modules = barcodeModules(value, kind);
  const quiet = 10;
  const width = modules.length + quiet * 2;
  const bars: { x: number; w: number }[] = [];
  for (let i = 0; i < modules.length; i++) {
    if (modules[i] !== "1") continue;
    const start = i;
    while (modules[i + 1] === "1") i++;
    bars.push({ x: start + quiet, w: i - start + 1 });
  }
  const textH = showText ? 9 : 0;
  return (
    <svg viewBox={`0 0 ${width} ${height + textH}`} className={className} role="img" aria-label={`Barcode ${value}`} preserveAspectRatio={stretch ? "none" : undefined} shapeRendering="crispEdges">
      <rect width={width} height={height + textH} fill="#fff" />
      {bars.map((b) => <rect key={b.x} x={b.x} y={0} width={b.w} height={height} fill="#000" />)}
      {showText && (
        <text x={width / 2} y={height + 8} textAnchor="middle" fontSize={8} fontFamily="monospace" fill="#000">
          {value}
        </text>
      )}
    </svg>
  );
}
