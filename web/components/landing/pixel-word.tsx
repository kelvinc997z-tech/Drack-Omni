/*
 * A word drawn as a dot matrix (5×7 lowercase glyphs). The real text sits next to it for
 * screen readers and search; the dots are aria-hidden. Dots fade in column by column, then a
 * slow light sweep runs across them (CSS only; paused off-screen through [data-live], static
 * under prefers-reduced-motion).
 */
const GLYPHS: Record<string, string[]> = {
  a: [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"],
  b: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."],
  c: [".....", ".....", ".###.", "#....", "#....", "#....", ".###."],
  e: [".....", ".....", ".###.", "#...#", "#####", "#....", ".###."],
  f: ["..##.", ".#...", "####.", ".#...", ".#...", ".#...", ".#..."],
  i: ["..#..", ".....", ".##..", "..#..", "..#..", "..#..", ".###."],
  k: ["#....", "#....", "#..#.", "#.#..", "##...", "#.#..", "#..#."],
  n: [".....", ".....", "####.", "#...#", "#...#", "#...#", "#...#"],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  s: [".....", ".....", ".####", "#....", ".###.", "....#", "####."],
  t: [".#...", ".#...", "####.", ".#...", ".#...", ".#...", "..##."],
  u: [".....", ".....", "#...#", "#...#", "#...#", "#..##", ".##.#"],
  ".": [".....", ".....", ".....", ".....", ".....", ".....", ".#..."],
};

/** Columns of one glyph with empty leading/trailing columns trimmed. */
function columns(ch: string) {
  const g = GLYPHS[ch];
  if (!g) return null;
  const used = [0, 1, 2, 3, 4].filter((c) => g.some((row) => row[c] === "#"));
  const from = Math.min(...used);
  const to = Math.max(...used);
  return { g, from, to };
}

function layout(text: string) {
  const dots: { x: number; y: number }[] = [];
  let x = 0;
  for (const ch of text) {
    if (ch === " ") {
      x += 3;
      continue;
    }
    const c = columns(ch);
    if (!c) continue;
    for (let col = c.from; col <= c.to; col++) {
      for (let row = 0; row < 7; row++) if (c.g[row]![col] === "#") dots.push({ x: x + (col - c.from), y: row });
    }
    x += c.to - c.from + 2;
  }
  return { dots, width: x - 1 };
}

export function PixelWord({ text, className = "" }: { text: string; className?: string }) {
  const { dots, width } = layout(text.toLowerCase());
  return (
    <span className={`lp-pixel ${className}`}>
      <span className="sr-only">{text}</span>
      <svg aria-hidden viewBox={`-0.6 -0.6 ${width + 1.2} 8.2`} className="lp-pixel-svg">
        <g fill="#ffffff">
          {dots.map((d) => (
            <circle key={`${d.x}-${d.y}`} cx={d.x} cy={d.y} r="0.36" style={{ animationDelay: `${d.x * 22}ms, ${700 + d.x * 45}ms` }} />
          ))}
        </g>
      </svg>
    </span>
  );
}
