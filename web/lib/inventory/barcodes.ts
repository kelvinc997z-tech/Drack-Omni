import type { BarcodeType, Product } from "../types";

// Barcodes (pure, no external service): check digits, validation, internal EAN-13, bar patterns for SVG
// labels (EAN-13 / UPC-A / Code 128) and GS1-128 parsing (AI 01 GTIN, 10 lot, 17 expiry, ...).

export const DEFAULT_BARCODE_PREFIX = "200"; // GS1 range 200–299: restricted circulation, for in-store numbers

const digitsOnly = (s: string) => /^\d+$/.test(s);

/** GS1 check digit for a GTIN body (EAN-8/UPC-A/EAN-13/GTIN-14 without its last digit). */
export function gtinCheckDigit(body: string) {
  if (!digitsOnly(body)) throw new Error("Hanya angka");
  let sum = 0;
  // Weights 3,1,3,1… from the rightmost body digit.
  for (let i = body.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += Number(body[i]) * w;
  return (10 - (sum % 10)) % 10;
}

export const isValidGtin = (code: string) => digitsOnly(code) && [8, 12, 13, 14].includes(code.length) && gtinCheckDigit(code.slice(0, -1)) === Number(code.at(-1));
export const isValidEan13 = (code: string) => code.length === 13 && isValidGtin(code);
export const isValidUpcA = (code: string) => code.length === 12 && isValidGtin(code);
export const isCode128Text = (code: string) => code.length >= 1 && code.length <= 40 && /^[\x20-\x7e]+$/.test(code);

export const BARCODE_TYPE_LABEL: Record<BarcodeType, string> = { ean13: "EAN-13", upca: "UPC-A", code128: "Code 128" };

export function detectBarcodeType(code: string): BarcodeType {
  if (digitsOnly(code) && code.length === 13) return "ean13";
  if (digitsOnly(code) && code.length === 12) return "upca";
  return "code128";
}

/** Validate a barcode typed by the user. Throws a user-facing message; returns the normalised code and type. */
export function validateBarcode(raw: string, type?: BarcodeType | ""): { code: string; type: BarcodeType } {
  const code = raw.trim().replace(/\s+/g, "");
  if (!code) throw new Error("Barcode kosong");
  const t = type || detectBarcodeType(code);
  if (t === "ean13") {
    if (!digitsOnly(code) || code.length !== 13) throw new Error("EAN-13 harus 13 angka");
    if (!isValidEan13(code)) throw new Error(`Digit cek EAN-13 salah: seharusnya ${code.slice(0, 12)}${gtinCheckDigit(code.slice(0, 12))}`);
  } else if (t === "upca") {
    if (!digitsOnly(code) || code.length !== 12) throw new Error("UPC-A harus 12 angka");
    if (!isValidUpcA(code)) throw new Error(`Digit cek UPC-A salah: seharusnya ${code.slice(0, 11)}${gtinCheckDigit(code.slice(0, 11))}`);
  } else if (!isCode128Text(code)) throw new Error("Code 128: 1–40 karakter huruf, angka atau tanda baca biasa");
  return { code: t === "code128" ? code.toUpperCase() : code, type: t };
}

/** Internal EAN-13 from a prefix: prefix + running number + check digit, skipping codes already used. */
export function generateEan13(prefix: string, used: Iterable<string>, start = 1) {
  const p = (prefix || DEFAULT_BARCODE_PREFIX).trim();
  if (!digitsOnly(p) || p.length < 2 || p.length > 9) throw new Error("Awalan barcode harus 2–9 angka");
  const taken = new Set(used);
  const room = 12 - p.length;
  for (let n = start; n < 10 ** room; n++) {
    const body = p + String(n).padStart(room, "0");
    const code = body + gtinCheckDigit(body);
    if (!taken.has(code)) return code;
  }
  throw new Error("Nomor barcode untuk awalan ini sudah habis");
}

// ---- Bar patterns -------------------------------------------------------------------------------

const EAN_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const EAN_R = EAN_L.map((p) => [...p].map((b) => (b === "1" ? "0" : "1")).join(""));
const EAN_G = EAN_R.map((p) => [...p].reverse().join(""));
const EAN_PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** EAN-13 (UPC-A = EAN-13 with a leading 0) as 95 modules, "1" = bar. */
export function ean13Modules(code: string) {
  const c = code.length === 12 ? `0${code}` : code;
  if (!isValidEan13(c)) throw new Error("EAN-13 tidak valid");
  const parity = EAN_PARITY[Number(c[0])];
  let out = "101";
  for (let i = 1; i <= 6; i++) out += (parity[i - 1] === "L" ? EAN_L : EAN_G)[Number(c[i])];
  out += "01010";
  for (let i = 7; i <= 12; i++) out += EAN_R[Number(c[i])];
  return out + "101";
}

/** Code 128 symbol widths (bar, space, bar, space, bar, space), values 0–105, then the stop pattern. */
export const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

/** Code 128 symbol values with check symbol: set C for even-length digit strings, else set B. */
export function code128Values(text: string) {
  if (!isCode128Text(text)) throw new Error("Teks Code 128 tidak valid");
  const values: number[] = [];
  if (digitsOnly(text) && text.length % 2 === 0) {
    values.push(105);
    for (let i = 0; i < text.length; i += 2) values.push(Number(text.slice(i, i + 2)));
  } else {
    values.push(104);
    for (const ch of text) values.push(ch.charCodeAt(0) - 32);
  }
  const check = values.reduce((a, v, i) => a + v * (i === 0 ? 1 : i), 0) % 103;
  return [...values, check, 106];
}

/** Code 128 as modules ("1" = bar), quiet zones not included. */
export function code128Modules(text: string) {
  let out = "";
  for (const v of code128Values(text)) {
    const widths = CODE128_PATTERNS[v];
    [...widths].forEach((w, i) => (out += (i % 2 === 0 ? "1" : "0").repeat(Number(w))));
  }
  return out;
}

/** Modules for a product barcode of any supported type. */
export function barcodeModules(code: string, type: BarcodeType = detectBarcodeType(code)) {
  return type === "code128" ? code128Modules(code) : ean13Modules(code);
}

// ---- GS1-128 -------------------------------------------------------------------------------------

const GS = "\u001d";
const FIXED: Record<string, number> = { "00": 18, "01": 14, "02": 14, "11": 6, "12": 6, "13": 6, "15": 6, "16": 6, "17": 6, "20": 2 };
const VARIABLE: Record<string, number> = { "10": 20, "21": 20, "30": 8, "37": 8 };

export type Gs1 = { gtin?: string; lot?: string; expiry?: string | null; bestBefore?: string | null; serial?: string; count?: number; ais: Record<string, string> };

/** GS1 date YYMMDD → YYYY-MM-DD; DD 00 = last day of that month. */
export function gs1Date(v: string) {
  if (!/^\d{6}$/.test(v)) return null;
  const y = 2000 + Number(v.slice(0, 2)), m = Number(v.slice(2, 4));
  let d = Number(v.slice(4, 6));
  if (m < 1 || m > 12) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d === 0) d = last;
  if (d > last) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Parse a GS1-128 / GS1 DataMatrix string: "(01)08991234567898(17)271231(10)LOT42", the raw form with
 * FNC1 as GS (ASCII 29) between variable fields, optionally prefixed by a symbology id (]C1, ]d2, ]Q3).
 * Returns null when the text is not GS1 element strings (a plain EAN-13 or SKU).
 */
export function parseGs1(raw: string): Gs1 | null {
  let s = raw.trim();
  const hadPrefix = /^\](C1|d2|Q3|e0)/.test(s);
  s = s.replace(/^\](C1|d2|Q3|e0)/, "");
  const ais: Record<string, string> = {};
  if (s.startsWith("(")) {
    const re = /\((\d{2,4})\)([^(]*)/g;
    let m: RegExpExecArray | null;
    let consumed = 0;
    while ((m = re.exec(s))) {
      ais[m[1]] = m[2].trim();
      consumed += m[0].length;
    }
    if (consumed !== s.length) return null;
  } else {
    if (!hadPrefix && !s.includes(GS) && s.length < 16) return null;
    let i = 0;
    while (i < s.length) {
      if (s[i] === GS) { i++; continue; }
      const ai = s.slice(i, i + 2);
      if (FIXED[ai]) {
        const v = s.slice(i + 2, i + 2 + FIXED[ai]);
        if (v.length !== FIXED[ai]) return null;
        ais[ai] = v;
        i += 2 + FIXED[ai];
      } else if (VARIABLE[ai]) {
        const end = s.indexOf(GS, i + 2);
        const v = s.slice(i + 2, end < 0 ? undefined : end);
        if (!v || v.length > VARIABLE[ai]) return null;
        ais[ai] = v;
        i = end < 0 ? s.length : end + 1;
      } else return null;
    }
  }
  if (!Object.keys(ais).length) return null;
  if (ais["01"] && !(digitsOnly(ais["01"]) && ais["01"].length === 14)) return null;
  const out: Gs1 = { ais };
  if (ais["01"]) out.gtin = ais["01"];
  if (ais["10"]) out.lot = ais["10"].toUpperCase();
  if (ais["17"]) out.expiry = gs1Date(ais["17"]);
  if (ais["15"]) out.bestBefore = gs1Date(ais["15"]);
  if (!out.expiry && out.bestBefore) out.expiry = out.bestBefore;
  if (ais["21"]) out.serial = ais["21"];
  const count = ais["30"] ?? ais["37"];
  if (count && digitsOnly(count) && Number(count) > 0) out.count = Number(count);
  return out;
}

/** GTIN-14 and its shorter forms compare equal: leading zeros are padding. */
const gtinKey = (code: string) => (digitsOnly(code) && [8, 12, 13, 14].includes(code.length) ? code.replace(/^0+/, "") : null);

/** The product a scanned code refers to: exact barcode (case-insensitive), GTIN equivalent, or GS1 AI 01. */
export function matchBarcode<P extends Pick<Product, "sku" | "barcode">>(products: P[], raw: string): P | null {
  const code = raw.trim().toUpperCase();
  if (!code) return null;
  const exact = products.find((p) => p.barcode && p.barcode.toUpperCase() === code);
  if (exact) return exact;
  const gs1 = parseGs1(raw);
  const key = gtinKey(gs1?.gtin ?? code);
  if (!key) return null;
  return products.find((p) => p.barcode && gtinKey(p.barcode) === key) ?? null;
}
