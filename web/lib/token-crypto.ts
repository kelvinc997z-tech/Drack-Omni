/**
 * Marketplace OAuth tokens at rest: AES-256-GCM via WebCrypto (works in Node and Cloudflare Workers).
 *
 * Key: secret TOKEN_ENC_KEY (any long random string, e.g. `openssl rand -base64 32`), stretched with
 * SHA-256 to 256 bits. Stored form: "enc:v1:<iv base64>:<ciphertext+tag base64>".
 *
 * Without TOKEN_ENC_KEY, tokens are stored as plaintext with a warning; outside production only
 * (in production saving a token fails instead). Plaintext values from before encryption was enabled
 * still decrypt (they are returned as they are) and are encrypted on the next save.
 */
const PREFIX = "enc:v1:";

let cached: { raw: string; key: Promise<CryptoKey> } | null = null;
let warned = false;

function keyFor(raw: string) {
  if (cached?.raw !== raw) {
    cached = {
      raw,
      key: crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)).then((d) => crypto.subtle.importKey("raw", d, "AES-GCM", false, ["encrypt", "decrypt"])),
    };
  }
  return cached.key;
}

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
const unb64 = (s: string) => new Uint8Array(Buffer.from(s, "base64"));

export const isEncrypted = (value: string | undefined) => !!value?.startsWith(PREFIX);

export async function encryptToken(plain: string): Promise<string> {
  const raw = process.env.TOKEN_ENC_KEY;
  if (!raw) {
    if (process.env.NODE_ENV === "production") throw new Error("TOKEN_ENC_KEY belum di-set: token toko tidak boleh disimpan tanpa enkripsi (docs/deploy-cloudflare.md)");
    if (!warned) {
      warned = true;
      console.warn("[token-crypto] TOKEN_ENC_KEY belum di-set: token marketplace disimpan tanpa enkripsi (hanya boleh di dev/test)");
    }
    return plain;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFor(raw), new TextEncoder().encode(plain)));
  return `${PREFIX}${b64(iv)}:${b64(ct)}`;
}

export async function decryptToken(value: string): Promise<string> {
  if (!isEncrypted(value)) return value;
  const raw = process.env.TOKEN_ENC_KEY;
  if (!raw) throw new Error("Token toko terenkripsi tetapi TOKEN_ENC_KEY belum di-set");
  const [iv, ct] = value.slice(PREFIX.length).split(":");
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await keyFor(raw), unb64(ct));
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error("Token toko tidak bisa didekripsi (TOKEN_ENC_KEY berubah?). Sambungkan ulang toko.");
  }
}
