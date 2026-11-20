import { jwtVerify, SignJWT } from "jose";
import { authSecret } from "./secret";

/**
 * Marketplace OAuth state, bound to the tenant and user that started the flow. The random `state` goes
 * to the marketplace and comes back on the callback; the cookie holds it signed together with the tenant
 * and user, so a callback can only attach stores to the business whose user started the flow (a session
 * that changed in between, or a forged cookie, is rejected).
 */
export const OAUTH_STATE_COOKIE = "oauth_state";
const TYP = "oauth-state";

export async function signOAuthState(input: { state: string; tenantId: string; userId: string; channel: string }) {
  return new SignJWT({ typ: TYP, st: input.state, tid: input.tenantId, uid: input.userId, ch: input.channel })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(authSecret());
}

/** The signed state, or null when the cookie is missing, forged or older than 10 minutes. */
export async function readOAuthState(cookie: string | undefined): Promise<{ state: string; tenantId: string; userId: string; channel: string } | null> {
  if (!cookie) return null;
  try {
    const { payload: p } = await jwtVerify(cookie, authSecret(), { algorithms: ["HS256"] });
    if (p.typ !== TYP || typeof p.st !== "string" || typeof p.tid !== "string" || typeof p.uid !== "string") return null;
    return { state: p.st, tenantId: p.tid, userId: p.uid, channel: String(p.ch ?? "") };
  } catch {
    return null;
  }
}
