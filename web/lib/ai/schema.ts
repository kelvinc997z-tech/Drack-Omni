// Response schemas in the Gemini `responseSchema` format (OpenAPI subset) plus a validator for the parsed
// reply. The model is asked to follow the schema, but its output is still untrusted input: every reply is
// parsed safely and checked here before any field is used.

export type Schema =
  | { type: "STRING"; description?: string; enum?: string[]; nullable?: boolean }
  | { type: "INTEGER" | "NUMBER"; description?: string; nullable?: boolean }
  | { type: "BOOLEAN"; description?: string; nullable?: boolean }
  | { type: "ARRAY"; description?: string; items: Schema; nullable?: boolean }
  | { type: "OBJECT"; description?: string; properties: Record<string, Schema>; required?: string[]; propertyOrdering?: string[]; nullable?: boolean };

export const str = (description?: string, extra: { enum?: string[]; nullable?: boolean } = {}): Schema => ({ type: "STRING", ...(description ? { description } : {}), ...extra });
export const int = (description?: string): Schema => ({ type: "INTEGER", ...(description ? { description } : {}) });
export const num = (description?: string): Schema => ({ type: "NUMBER", ...(description ? { description } : {}) });
export const arr = (items: Schema, description?: string): Schema => ({ type: "ARRAY", items, ...(description ? { description } : {}) });
/** Object whose properties are all required unless listed in `optional`; property order follows the literal. */
export function obj(properties: Record<string, Schema>, optional: string[] = [], description?: string): Schema {
  const keys = Object.keys(properties);
  return { type: "OBJECT", properties, required: keys.filter((k) => !optional.includes(k)), propertyOrdering: keys, ...(description ? { description } : {}) };
}

/**
 * Structural check of a parsed reply against its schema: types, required properties, array items.
 * Enum values are NOT errors here: each feature maps unknown values to its own safe default
 * (the order agent turns them into HOLD). Returns a list of problems; empty = valid.
 */
export function validate(schema: Schema, value: unknown, path = "$"): string[] {
  if (value === null || value === undefined) return schema.nullable ? [] : [`${path}: kosong`];
  switch (schema.type) {
    case "STRING":
      return typeof value === "string" ? [] : [`${path}: bukan teks`];
    case "INTEGER":
    case "NUMBER":
      return typeof value === "number" && Number.isFinite(value) ? [] : [`${path}: bukan angka`];
    case "BOOLEAN":
      return typeof value === "boolean" ? [] : [`${path}: bukan boolean`];
    case "ARRAY":
      if (!Array.isArray(value)) return [`${path}: bukan daftar`];
      return value.flatMap((v, i) => validate(schema.items, v, `${path}[${i}]`));
    case "OBJECT": {
      if (typeof value !== "object" || Array.isArray(value)) return [`${path}: bukan objek`];
      const o = value as Record<string, unknown>;
      const errors: string[] = [];
      for (const k of schema.required ?? []) if (o[k] === undefined) errors.push(`${path}.${k}: tidak ada`);
      for (const [k, s] of Object.entries(schema.properties)) if (o[k] !== undefined) errors.push(...validate(s, o[k], `${path}.${k}`));
      return errors;
    }
  }
}

/** JSON.parse that never throws; also strips a ```json fence some models add despite the MIME type. */
export function parseJsonSafe(text: string): { ok: true; value: unknown } | { ok: false } {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return { ok: true, value: JSON.parse(t) };
  } catch {
    return { ok: false };
  }
}

/** Plain text field from the model: trimmed, control characters removed, length capped. */
export function cleanText(v: unknown, max: number, fallback = ""): string {
  if (typeof v !== "string") return fallback;
  const t = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!t) return fallback;
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export function cleanList(v: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map((x) => cleanText(x, maxLen)).filter(Boolean))].slice(0, maxItems);
}
