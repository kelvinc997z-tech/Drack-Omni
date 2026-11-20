import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { freshApp, oauthStateCookie, testSessionToken } from "./helpers";

// cookies() needs a Next request scope; replace it with an in-memory jar.
const jar = vi.hoisted(() => {
  const store = new Map<string, string>();
  return {
    store,
    api: {
      get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined),
      set: (k: string, v: string) => void store.set(k, v),
      delete: (k: string) => void store.delete(k),
    },
  };
});
vi.mock("next/headers", () => ({ cookies: async () => jar.api }));

const LIVE = { MARKETPLACE_MODE: "live", SHOPEE_PARTNER_ID: "1", SHOPEE_PARTNER_KEY: "k", TIKTOK_APP_KEY: "a", TIKTOK_APP_SECRET: "s", TIKTOK_SERVICE_ID: "svc" };
const ctx = (channel: string) => ({ params: Promise.resolve({ channel }) });

beforeEach(async () => {
  jar.store.clear();
  jar.store.set("session", await testSessionToken());
});

describe("GET /api/cron/sync", () => {
  const call = async (auth?: string, secret: string | undefined = "s3cret") => {
    await freshApp(secret === undefined ? {} : { CRON_SECRET: secret });
    if (secret === undefined) vi.stubEnv("CRON_SECRET", "");
    const { GET } = await import("@/app/api/cron/sync/route");
    return GET(new NextRequest("http://localhost/api/cron/sync", { headers: auth ? { authorization: auth } : {} }));
  };

  it("401 without a bearer token", async () => {
    expect((await call()).status).toBe(401);
  });
  it("401 with the wrong token or scheme", async () => {
    expect((await call("Bearer nope")).status).toBe(401);
    expect((await call("Bearer s3cre")).status).toBe(401);
    expect((await call("s3cret")).status).toBe(401);
    expect((await call("Basic s3cret")).status).toBe(401);
  });
  it("401 when CRON_SECRET is not configured, even for 'Bearer '", async () => {
    expect((await call("Bearer ", undefined)).status).toBe(401);
    expect((await call("Bearer undefined", undefined)).status).toBe(401);
  });
  it("200 with the right token and reports what it did", async () => {
    const res = await call("Bearer s3cret");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, failed: 0 });
    expect(typeof body.orders).toBe("number");
  });
});

describe("GET /reports/export", () => {
  it("returns a CSV attachment named after the range", async () => {
    await freshApp();
    const { GET } = await import("@/app/(app)/reports/export/route");
    const res = await GET(new NextRequest("http://localhost/reports/export?from=2026-11-01&to=2026-11-13"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="pesanan_2026-11-01_2026-11-13.csv"');
    const buf = new Uint8Array(await res.arrayBuffer());
    expect([...buf.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("does not let the filename be injected through the query", async () => {
    await freshApp();
    const { GET } = await import("@/app/(app)/reports/export/route");
    const res = await GET(new NextRequest(`http://localhost/reports/export?from=${encodeURIComponent('x"; evil')}`));
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="pesanan_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv"$/);
  });
});

describe("authentication on protected route handlers", () => {
  it("export and OAuth routes return 401 without a valid session", async () => {
    await freshApp();
    for (const v of [undefined, "garbage", "eyJhbGciOiJIUzI1NiJ9.e30.invalid"]) {
      jar.store.clear();
      if (v) jar.store.set("session", v);
      const exp = await import("@/app/(app)/reports/export/route");
      expect((await exp.GET(new NextRequest("http://localhost/reports/export"))).status).toBe(401);
      const start = await import("@/app/api/auth/[channel]/route");
      expect((await start.GET(new NextRequest("http://localhost/api/auth/shopee"), ctx("shopee"))).status).toBe(401);
      const cb = await import("@/app/api/auth/[channel]/callback/route");
      expect((await cb.GET(new NextRequest("http://localhost/api/auth/shopee/callback?code=x"), ctx("shopee"))).status).toBe(401);
    }
  });
});

describe("GET /api/auth/[channel]", () => {
  it("400 when not in live mode", async () => {
    await freshApp();
    const { GET } = await import("@/app/api/auth/[channel]/route");
    const res = await GET(new NextRequest("http://localhost/api/auth/shopee"), ctx("shopee"));
    expect(res.status).toBe(400);
    expect(jar.store.has("oauth_state")).toBe(false);
  });

  it.each(["lazada", "toString", "constructor", "__proto__", "hasOwnProperty"])("404 for unknown channel %s", async (channel) => {
    await freshApp(LIVE);
    const { GET } = await import("@/app/api/auth/[channel]/route");
    const res = await GET(new NextRequest(`http://localhost/api/auth/${channel}`), ctx(channel));
    expect(res.status).toBe(404);
    expect(jar.store.has("oauth_state")).toBe(false);
  });

  it("sets a random state cookie and redirects to the marketplace with a callback carrying it", async () => {
    await freshApp({ ...LIVE, APP_URL: "https://erp.example" });
    const { GET } = await import("@/app/api/auth/[channel]/route");
    const res = await GET(new NextRequest("http://localhost/api/auth/shopee"), ctx("shopee"));
    expect(res.status).toBe(302);
    const { readOAuthState } = await import("@/lib/auth/oauth-state");
    const signed = (await readOAuthState(jar.store.get("oauth_state")))!;
    expect(signed).toMatchObject({ tenantId: "t1", userId: "u_test" });
    const state = signed.state;
    expect(state).toMatch(/^[0-9a-f]{32}$/);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/api/v2/shop/auth_partner");
    expect(loc.searchParams.get("redirect")).toBe(`https://erp.example/api/auth/shopee/callback?state=${state}`);
  });
});

describe("GET /api/auth/[channel]/callback", () => {
  const cb = async (channel: string, qs: string, env: Record<string, string> = LIVE) => {
    await freshApp(env);
    const { GET } = await import("@/app/api/auth/[channel]/callback/route");
    return GET(new NextRequest(`http://localhost/api/auth/${channel}/callback?${qs}`), ctx(channel));
  };

  it("404 when not in live mode", async () => {
    jar.store.set("oauth_state", await oauthStateCookie("abc"));
    expect((await cb("shopee", "state=abc&code=x", {})).status).toBe(404);
  });

  it.each(["lazada", "toString", "constructor"])("404 for unknown channel %s", async (channel) => {
    jar.store.set("oauth_state", await oauthStateCookie("abc"));
    expect((await cb(channel, "state=abc&code=x")).status).toBe(404);
  });

  it("400 without a state cookie", async () => {
    expect((await cb("shopee", "state=abc&code=x")).status).toBe(400);
  });

  it("400 with a mismatched state and the cookie is consumed", async () => {
    jar.store.set("oauth_state", await oauthStateCookie("abc"));
    expect((await cb("shopee", "state=zzz&code=x")).status).toBe(400);
    expect(jar.store.has("oauth_state")).toBe(false);
  });

  it("400 with an empty state even if the cookie is set", async () => {
    jar.store.set("oauth_state", await oauthStateCookie("abc"));
    expect((await cb("tiktok", "code=x")).status).toBe(400);
  });

  it("400 when the code is missing after a valid state", async () => {
    jar.store.set("oauth_state", await oauthStateCookie("abc"));
    expect((await cb("shopee", "state=abc")).status).toBe(400);
  });

  it("502 when the token exchange fails (no store is added)", async () => {
    jar.store.set("oauth_state", await oauthStateCookie("abc"));
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "invalid_code", message: "bad code" }, { status: 400 })));
    const res = await cb("shopee", "state=abc&code=x&shop_id=42");
    expect(res.status).toBe(502);
    expect(await res.text()).toMatch(/bad code/);
  });

  it("accepts TikTok's echoed callback URL as state and stores the shop", async () => {
    jar.store.set("oauth_state", await oauthStateCookie("abc"));
    vi.stubGlobal("fetch", vi.fn(async (u: string | URL) => {
      const url = new URL(String(u));
      if (url.pathname === "/api/v2/token/get")
        return Response.json({ code: 0, message: "", data: { access_token: "AT", refresh_token: "RT", access_token_expire_in: Math.floor(Date.now() / 1000) + 3600 } });
      return Response.json({ code: 0, message: "", data: { shops: [{ cipher: "ROW_new", name: "Shop" }] } });
    }));
    const state = encodeURIComponent("https://erp.example/api/auth/tiktok/callback?state=abc");
    const res = await cb("tiktok", `state=${state}&code=x`);
    expect(res.status).toBe(302);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/stores");
    const { readDB } = await import("@/lib/db");
    expect(readDB().stores.find((s) => s.externalShopId === "ROW_new")).toMatchObject({ channel: "tiktok", accessToken: "AT", status: "connected" });
  });
});
