import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Email codes (OTP), self-registration and password reset.

const req = vi.hoisted(() => {
  const store = new Map<string, string>();
  const hdrs = new Map<string, string>();
  return {
    store,
    hdrs,
    cookies: { get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined), set: (k: string, v: string) => void store.set(k, v), delete: (k: string) => void store.delete(k) },
  };
});
vi.mock("next/headers", () => ({ cookies: async () => req.cookies, headers: async () => new Headers([...req.hdrs]) }));

const FALLBACK = Symbol.for("drack-omni.test-tenant");
const g = globalThis as Record<symbol, unknown>;

type Sent = { to: string; subject: string; text: string; html: string; headers: Record<string, string>; from: string };

/** Fresh modules on a temp dir; emails go to a fake Resend that records them. */
async function load(env: Record<string, string> = {}, opts: { d1?: boolean } = {}) {
  vi.resetModules();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-otp-"));
  vi.stubEnv("ERP_DATA_FILE", path.join(dir, "db.json"));
  vi.stubEnv("USERS_FILE", path.join(dir, "users.json"));
  vi.stubEnv("MARKETPLACE_MODE", "demo");
  vi.stubEnv("ADMIN_EMAIL", "");
  vi.stubEnv("ADMIN_PASSWORD", "");
  vi.stubEnv("RESEND_API_KEY", "re_test_key");
  vi.stubEnv("MAIL_FROM", "Drack Omni <noreply@drack.test>");
  vi.stubEnv("APP_URL", "https://drack.test");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const sent: Sent[] = [];
  const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
    expect(String(url)).toBe("https://api.resend.com/emails");
    const body = JSON.parse(String(init!.body));
    sent.push({ to: body.to[0], subject: body.subject, text: body.text, html: body.html, from: body.from, headers: init!.headers as Record<string, string> });
    return Response.json({ id: "email_1" });
  });
  vi.stubGlobal("fetch", fetchMock);
  const store = await import("@/lib/auth/otp-store");
  let sql: DatabaseSync | undefined;
  if (opts.d1) {
    sql = new DatabaseSync(":memory:");
    sql.exec(fs.readFileSync(path.join(__dirname, "..", "migrations", "0002_tenancy_auth_codes.sql"), "utf8"));
    store.setOtpStoreForTests(store.d1OtpStore(sqliteD1(sql)));
  } else {
    store.setOtpStoreForTests(undefined);
  }
  const otp = await import("@/lib/auth/otp");
  const signup = await import("@/lib/auth/signup");
  const users = await import("@/lib/auth/users");
  const codeOf = (m: Sent) => /Kode: (\d{6})/.exec(m.text)?.[1];
  return { dir, sent, fetchMock, store, otp, signup, users, sql, codeOf };
}

const T0 = Date.UTC(2026, 10, 20, 3, 0, 0);
const IP = "203.0.113.7";
const plainCompose = (code: string) => ({ subject: `${code} adalah kode`, html: `<b>${code}</b>`, text: `Kode: ${code}` });

beforeEach(() => {
  req.store.clear();
  req.hdrs.clear();
});
afterEach(() => {
  g[FALLBACK] = "t1";
});

describe.each([["file store", false], ["D1 store", true]] as const)("OTP machinery (%s)", (_, d1) => {
  it("stores only an HMAC of the code (and of the email), never the code itself", async () => {
    const app = await load({}, { d1 });
    const r = await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 });
    expect(r).toMatchObject({ ok: true, devMode: false });
    const code = app.codeOf(app.sent[0])!;
    const row = await app.store.otpStore().get(app.otp.emailHash("x@toko.id"), "register");
    expect(row!.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.codeHash).toBe(app.otp.codeHash("register", "x@toko.id", code));
    expect(row!.codeHash).not.toContain(code);
    // Bound to email and purpose: the same digits hash differently elsewhere.
    expect(app.otp.codeHash("reset", "x@toko.id", code)).not.toBe(row!.codeHash);
    expect(app.otp.codeHash("register", "y@toko.id", code)).not.toBe(row!.codeHash);
    const raw = d1 ? JSON.stringify(app.sql!.prepare("SELECT * FROM auth_codes").all()) : fs.readFileSync(path.join(app.dir, "auth-codes.json"), "utf8");
    expect(raw).not.toContain(code);
    expect(raw).not.toContain("x@toko.id");
  });

  it("a correct code works once (single use)", async () => {
    const app = await load({}, { d1 });
    await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 });
    const code = app.codeOf(app.sent[0])!;
    expect(await app.otp.verifyCode({ purpose: "register", email: "x@toko.id", code, ip: IP, now: T0 + 1000 })).toEqual({ ok: true });
    expect(await app.otp.verifyCode({ purpose: "register", email: "x@toko.id", code, ip: IP, now: T0 + 2000 })).toMatchObject({ ok: false, error: expect.stringMatching(/salah atau sudah kedaluwarsa/) });
  });

  it("expires after 10 minutes", async () => {
    const app = await load({}, { d1 });
    await app.otp.requestCode({ purpose: "reset", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 });
    const code = app.codeOf(app.sent[0])!;
    expect(await app.otp.verifyCode({ purpose: "reset", email: "x@toko.id", code, ip: IP, now: T0 + 10 * 60 * 1000 + 1 })).toMatchObject({ ok: false, error: expect.stringMatching(/kedaluwarsa/) });
  });

  it("locks the code after 5 wrong tries, even for the right code afterwards", async () => {
    const app = await load({}, { d1 });
    await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 });
    const code = app.codeOf(app.sent[0])!;
    const wrong = code === "000000" ? "111111" : "000000";
    const msgs = [];
    for (let i = 0; i < 5; i++) msgs.push((await app.otp.verifyCode({ purpose: "register", email: "x@toko.id", code: wrong, ip: IP, now: T0 + i })) as { error: string });
    expect(msgs.map((m) => m.error)).toEqual(["Kode salah. Sisa 4 percobaan.", "Kode salah. Sisa 3 percobaan.", "Kode salah. Sisa 2 percobaan.", "Kode salah. Sisa 1 percobaan.", expect.stringMatching(/terkunci/)]);
    expect(await app.otp.verifyCode({ purpose: "register", email: "x@toko.id", code, ip: IP, now: T0 + 10 })).toMatchObject({ ok: false, locked: true });
    // A malformed code does not use up a try.
    expect(await app.otp.verifyCode({ purpose: "register", email: "x@toko.id", code: "12ab", ip: IP, now: T0 })).toMatchObject({ error: "Kode harus 6 digit angka." });
  });

  it("parallel guesses cannot exceed 5 tries", async () => {
    const app = await load({}, { d1 });
    await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 });
    const code = app.codeOf(app.sent[0])!;
    const guesses = Array.from({ length: 12 }, (_, i) => String((Number(code) + 1 + i) % 1_000_000).padStart(6, "0"));
    await Promise.all(guesses.map((c) => app.otp.verifyCode({ purpose: "register", email: "x@toko.id", code: c, ip: IP, now: T0 + 5 })));
    const row = await app.store.otpStore().get(app.otp.emailHash("x@toko.id"), "register");
    expect(row!.attempts).toBe(5);
  });

  it("60 s cooldown between sends; a new code replaces the old one and resets the tries", async () => {
    const app = await load({}, { d1 });
    await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 });
    const first = app.codeOf(app.sent[0])!;
    expect(await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 + 30_000 })).toMatchObject({ ok: false, retryAfterS: 30, error: "Tunggu 30 detik sebelum meminta kode baru." });
    expect(app.sent).toHaveLength(1);
    await app.otp.verifyCode({ purpose: "register", email: "x@toko.id", code: first === "000000" ? "111111" : "000000", ip: IP, now: T0 + 40_000 });
    expect(await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 + 60_000 })).toMatchObject({ ok: true });
    const second = app.codeOf(app.sent[1])!;
    expect((await app.store.otpStore().get(app.otp.emailHash("x@toko.id"), "register"))!.attempts).toBe(0);
    if (first !== second) expect(await app.otp.verifyCode({ purpose: "register", email: "x@toko.id", code: first, ip: IP, now: T0 + 61_000 })).toMatchObject({ ok: false });
    expect(await app.otp.verifyCode({ purpose: "register", email: "x@toko.id", code: second, ip: IP, now: T0 + 62_000 })).toEqual({ ok: true });
  });

  it("at most 5 sends per email per hour, and 20 per IP per hour", async () => {
    const app = await load({}, { d1 });
    for (let i = 0; i < 5; i++) expect(await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 + i * 61_000 })).toMatchObject({ ok: true });
    expect(await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 + 5 * 61_000 })).toMatchObject({ ok: false, error: expect.stringMatching(/Terlalu banyak permintaan kode untuk email ini/) });
    // An hour later the window has moved.
    expect(await app.otp.requestCode({ purpose: "register", email: "x@toko.id", ip: IP, compose: plainCompose, now: T0 + 3600_000 + 1 })).toMatchObject({ ok: true });

    const other = "198.51.100.9";
    for (let i = 0; i < 20; i++) expect(await app.otp.requestCode({ purpose: "register", email: `u${i}@toko.id`, ip: other, compose: plainCompose, now: T0 })).toMatchObject({ ok: true });
    expect(await app.otp.requestCode({ purpose: "register", email: "u99@toko.id", ip: other, compose: plainCompose, now: T0 })).toMatchObject({ ok: false, error: expect.stringMatching(/jaringan ini/) });
  });

  it("caps tries per IP across emails", async () => {
    const app = await load({}, { d1 });
    for (let i = 0; i < 60; i++) await app.otp.verifyCode({ purpose: "register", email: `n${i}@toko.id`, code: "123456", ip: IP, now: T0 });
    expect(await app.otp.verifyCode({ purpose: "register", email: "n@toko.id", code: "123456", ip: IP, now: T0 })).toMatchObject({ ok: false, error: expect.stringMatching(/jaringan ini/) });
  });
});

describe("email sending (Resend)", () => {
  it("sends the branded code email with an Idempotency-Key and the expected subject", async () => {
    const app = await load();
    await app.users.saveUsers([]);
    const r = await app.signup.startRegistration("new@toko.id", IP);
    expect(r).toMatchObject({ ok: true, devMode: false });
    const m = app.sent[0];
    const code = app.codeOf(m)!;
    expect(m.subject).toBe(`${code} adalah kode verifikasi Drack Omni Anda`);
    expect(m.from).toBe("Drack Omni <noreply@drack.test>");
    expect(m.to).toBe("new@toko.id");
    expect(m.headers["Authorization"]).toBe("Bearer re_test_key");
    expect(m.headers["Idempotency-Key"]).toMatch(/^otp-register-[0-9a-f]{32}-\d+$/);
    expect(m.html).toContain(code);
    expect(m.html).toContain("#17357a");
    expect(m.html).not.toMatch(/<img/i);
  });

  it("production without RESEND_API_KEY refuses with a clear message and stores nothing", async () => {
    const app = await load({ NODE_ENV: "production", AUTH_SECRET: "x".repeat(40), RESEND_API_KEY: "" });
    const log = vi.spyOn(console, "info");
    const r = await app.signup.startRegistration("new@toko.id", IP);
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/RESEND_API_KEY/) });
    expect(app.fetchMock).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(await app.store.otpStore().get(app.otp.emailHash("new@toko.id"), "register")).toBeNull();
  });

  it("development without RESEND_API_KEY logs the email to the console instead", async () => {
    const app = await load({ NODE_ENV: "development", RESEND_API_KEY: "" });
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const r = await app.signup.startRegistration("new@toko.id", IP);
    expect(r).toMatchObject({ ok: true, devMode: true });
    expect(app.fetchMock).not.toHaveBeenCalled();
    expect(String(log.mock.calls[0][0])).toMatch(/\[mail:dev\][\s\S]*Kode: \d{6}/);
  });

  it("production with a key never writes the code to the logs", async () => {
    const app = await load({ NODE_ENV: "production", AUTH_SECRET: "x".repeat(40) });
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((k) => vi.spyOn(console, k));
    await app.signup.startRegistration("new@toko.id", IP);
    const code = app.codeOf(app.sent[0])!;
    for (const s of spies) for (const call of s.mock.calls) expect(JSON.stringify(call)).not.toContain(code);
  });

  it("a Resend failure is reported and the code is dropped so the user can retry at once", async () => {
    const app = await load();
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"message":"domain not verified"}', { status: 403 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await app.signup.startRegistration("new@toko.id", IP)).toMatchObject({ ok: false, error: expect.stringMatching(/gagal dikirim/) });
    expect(await app.store.otpStore().get(app.otp.emailHash("new@toko.id"), "register")).toBeNull();
  });
});

describe("no account enumeration", () => {
  it("registering a taken email: same response, an 'account exists' email without a code, and the same verify errors", async () => {
    const app = await load();
    app.users.saveUsers([{ id: "u1", email: "taken@toko.id", name: "T", passwordHash: app.users.hashPassword("password-t-123"), createdAt: "" }]);
    const a = await app.signup.startRegistration("taken@toko.id", IP);
    const b = await app.signup.startRegistration("free@toko.id", IP);
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
    expect(a).toMatchObject({ ok: true, devMode: false });
    expect(app.sent[0].subject).toBe("Email ini sudah terdaftar di Drack Omni");
    expect(app.sent[0].text).not.toMatch(/\d{6}/);
    expect(app.sent[0].text).toContain("https://drack.test/login");
    expect(app.sent[1].subject).toMatch(/^\d{6} adalah kode verifikasi Drack Omni Anda$/);
    // A code is stored and limited for the taken email too, so wrong guesses read the same.
    const ra = await app.otp.verifyCode({ purpose: "register", email: "taken@toko.id", code: "123456", ip: IP });
    const realFree = app.codeOf(app.sent[1])!;
    const rb = await app.otp.verifyCode({ purpose: "register", email: "free@toko.id", code: realFree === "123456" ? "654321" : "123456", ip: IP });
    expect(ra).toEqual(rb);
    // Cooldown applies to both alike.
    expect((await app.signup.startRegistration("taken@toko.id", IP)).ok).toBe(false);
    expect((await app.signup.startRegistration("free@toko.id", IP)).ok).toBe(false);
  });

  it("built-in accounts (demo, ADMIN_EMAIL) count as taken", async () => {
    const app = await load({ ADMIN_EMAIL: "boss@drack.online", ADMIN_PASSWORD: "admin-password-1" });
    await app.signup.startRegistration("boss@drack.online", IP);
    await app.signup.startRegistration("demo@drack.site", "198.51.100.1");
    expect(app.sent.map((m) => m.subject)).toEqual(["Email ini sudah terdaftar di Drack Omni", "Email ini sudah terdaftar di Drack Omni"]);
  });

  it("reset for an unknown, deactivated or env-admin email sends the 'no account' email, never a code", async () => {
    const app = await load({ ADMIN_EMAIL: "boss@drack.online", ADMIN_PASSWORD: "admin-password-1" });
    app.users.saveUsers([{ id: "u2", email: "off@toko.id", name: "Off", passwordHash: "x", createdAt: "", active: false }]);
    for (const [i, e] of ["nobody@toko.id", "off@toko.id", "boss@drack.online"].entries()) expect(await app.signup.startReset(e, `10.0.0.${i}`)).toMatchObject({ ok: true });
    expect(app.sent.map((m) => m.subject)).toEqual(Array(3).fill("Permintaan ganti password Drack Omni"));
    for (const m of app.sent) expect(m.text).not.toMatch(/\b\d{6}\b/);
  });
});

describe("registration and password reset through the server actions", () => {
  async function expectRedirect(p: Promise<unknown>) {
    try {
      await p;
    } catch (e) {
      const digest = String((e as { digest?: string }).digest ?? "");
      if (digest.startsWith("NEXT_REDIRECT")) return digest.split(";")[2];
      throw e;
    }
    throw new Error("expected a redirect");
  }
  const form = (data: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(data)) f.append(k, v);
    return f;
  };

  it("email → code → details creates a new tenant with this user as Owner, empty data, and signs them in", async () => {
    const app = await load();
    req.hdrs.set("cf-connecting-ip", IP);
    const actions = await import("@/app/signup-actions");
    expect(await expectRedirect(actions.requestCodeAction(null, form({ purpose: "register", email: " Siti@Toko.ID " })))).toBe("/daftar/verifikasi");
    expect(req.store.has("otp_pending")).toBe(true);
    // Without the ticket the last step refuses.
    expect(await actions.completeRegistrationAction(null, form({ name: "Siti", business: "Toko Siti", password: "password-s-123", confirm: "password-s-123" }))).toMatchObject({ error: expect.stringMatching(/kedaluwarsa/) });
    const code = app.codeOf(app.sent[0])!;
    expect(await actions.verifyCodeAction(null, form({ purpose: "register", code: code === "000000" ? "111111" : "000000" }))).toMatchObject({ error: "Kode salah. Sisa 4 percobaan." });
    expect(await expectRedirect(actions.verifyCodeAction(null, form({ purpose: "register", code })))).toBe("/daftar/lengkapi");
    expect(req.store.has("otp_pending")).toBe(false);
    expect(await actions.completeRegistrationAction(null, form({ name: "Siti", business: "Toko Siti", password: "pendek", confirm: "pendek" }))).toMatchObject({ error: "Password minimal 10 karakter" });
    expect(await actions.completeRegistrationAction(null, form({ name: "Siti", business: "Toko Siti", password: "password-s-123", confirm: "password-x-123" }))).toMatchObject({ error: "Konfirmasi password tidak sama" });
    expect(await expectRedirect(actions.completeRegistrationAction(null, form({ name: "Siti", business: "Toko Siti", password: "password-s-123", confirm: "password-s-123" })))).toBe("/dashboard?selamat=1");
    expect(req.store.has("otp_ticket")).toBe(false);

    const { decrypt } = await import("@/lib/auth/session");
    const session = (await decrypt(req.store.get("session")))!;
    expect(session).toMatchObject({ email: "siti@toko.id", name: "Siti", role: "owner" });
    expect(session.tenantId).not.toBe("t1");
    const tenants = await import("@/lib/auth/tenants");
    expect(tenants.getTenant(session.tenantId)).toMatchObject({ name: "Toko Siti" });
    const stored = app.users.loadUsers().find((u) => u.email === "siti@toko.id")!;
    expect(stored).toMatchObject({ role: "owner", tenantId: session.tenantId, active: true });
    expect(app.users.authenticate("siti@toko.id", "password-s-123")).toMatchObject({ tenantId: session.tenantId });
    g[FALLBACK] = undefined;
    const { withTenant } = await import("@/lib/tenant");
    const dbm = await import("@/lib/db");
    const data = withTenant(session.tenantId, () => dbm.readDB());
    expect([data.orders.length, data.stores.length, data.products.length, data.listings.length]).toEqual([0, 0, 0, 0]);
    // The ticket cannot be replayed for a second business.
    expect(await actions.completeRegistrationAction(null, form({ name: "Siti", business: "Toko Dua", password: "password-s-123", confirm: "password-s-123" }))).toMatchObject({ error: expect.stringMatching(/kedaluwarsa/) });
    expect(tenants.loadTenants()).toHaveLength(2);
  });

  it("password reset: email → code → new password; the old password stops working and the ticket is spent", async () => {
    const app = await load();
    req.hdrs.set("x-forwarded-for", `${IP}, 10.0.0.1`);
    app.users.saveUsers([{ id: "u1", email: "rani@toko.id", name: "Rani", passwordHash: app.users.hashPassword("password-lama-1"), createdAt: "", role: "cs", tenantId: "bxyz" }]);
    const actions = await import("@/app/signup-actions");
    expect(await expectRedirect(actions.requestCodeAction(null, form({ purpose: "reset", email: "rani@toko.id" })))).toBe("/lupa-password/verifikasi");
    const code = app.codeOf(app.sent[0])!;
    expect(app.sent[0].subject).toBe(`${code} adalah kode verifikasi Drack Omni Anda`);
    // A register ticket/pending cookie is no use for the reset flow and vice versa.
    expect(await actions.verifyCodeAction(null, form({ purpose: "register", code }))).toMatchObject({ error: expect.stringMatching(/berakhir/) });
    expect(await expectRedirect(actions.verifyCodeAction(null, form({ purpose: "reset", code })))).toBe("/lupa-password/baru");
    const ticket = req.store.get("otp_ticket")!;
    expect(await expectRedirect(actions.resetPasswordAction(null, form({ password: "password-baru-1", confirm: "password-baru-1" })))).toBe("/login?reset=1");
    expect(app.users.authenticate("rani@toko.id", "password-lama-1")).toBeNull();
    expect(app.users.authenticate("rani@toko.id", "password-baru-1")).toMatchObject({ id: "u1", tenantId: "bxyz" });
    expect(app.users.loadUsers()[0]).toMatchObject({ role: "cs", tenantId: "bxyz" });
    // Replaying the same ticket after the password changed fails.
    req.store.set("otp_ticket", ticket);
    expect(await actions.resetPasswordAction(null, form({ password: "password-lagi-1", confirm: "password-lagi-1" }))).toMatchObject({ error: expect.stringMatching(/tidak berlaku/) });
    expect(app.users.authenticate("rani@toko.id", "password-baru-1")).not.toBeNull();
  });

  it("flow tokens are not sessions, and a session token is not a flow token", async () => {
    await load();
    const otp = await import("@/lib/auth/otp");
    const session = await import("@/lib/auth/session");
    const ticket = await otp.signFlowToken("otp-ticket", { purpose: "register", email: "a@b.id" });
    expect(await session.decrypt(ticket)).toBeNull();
    const s = await session.encrypt({ userId: "u", email: "a@b.id", name: "A" });
    expect(await otp.readFlowToken("otp-ticket", s, "register")).toBeNull();
    expect(await otp.readFlowToken("otp-pending", ticket, "register")).toBeNull();
    expect(await otp.readFlowToken("otp-ticket", ticket, "reset")).toBeNull();
    expect(otp.maskEmail("budi@toko.id")).toBe("bu••@toko.id");
  });
});

function sqliteD1(sql: DatabaseSync) {
  type St = import("@/lib/store/d1").D1StatementLike & { exec(): void };
  const statement = (text: string, values: unknown[] = []): St => ({
    bind: (...v: unknown[]) => statement(text, v),
    all: async <T,>() => ({ results: sql.prepare(text).all(...(values as never[])) as T[] }),
    run: async () => sql.prepare(text).run(...(values as never[])),
    exec: () => void sql.prepare(text).run(...(values as never[])),
  });
  return {
    prepare: (text: string) => statement(text),
    async batch(stmts: import("@/lib/store/d1").D1StatementLike[]) {
      sql.exec("BEGIN");
      try {
        for (const s of stmts) (s as St).exec();
        sql.exec("COMMIT");
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
      return [];
    },
  };
}
