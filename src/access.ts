/**
 * Cloudflare Access JWT verification (FR-003): signature, audience, issuer, expiry,
 * plus the single allowed email as a second check behind the Access policy (FR-001).
 */

export interface Jwk extends JsonWebKey {
  kid?: string;
}
export type KeyFetcher = (teamDomain: string, opts?: { refresh?: boolean }) => Promise<Jwk[]>;

export interface VerifyOptions {
  teamDomain: string;
  audience: string;
  allowedEmail: string;
  nowSeconds: number;
  getKeys: KeyFetcher;
}

export type VerifyResult = { ok: true; email: string } | { ok: false; reason: string };

const CLOCK_SKEW_SECONDS = 60;
const dec = new TextDecoder();
const enc = new TextEncoder();

function b64urlToBytes(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("bad base64url");
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function parseJson(part: string): Record<string, unknown> {
  const v: unknown = JSON.parse(dec.decode(b64urlToBytes(part)));
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("not an object");
  return v as Record<string, unknown>;
}

export async function verifyAccessJwt(token: string, o: VerifyOptions): Promise<VerifyResult> {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "malformed" };
  const [h, p, s] = parts as [string, string, string];

  let header: Record<string, unknown>, payload: Record<string, unknown>, sig: Uint8Array;
  try {
    header = parseJson(h);
    payload = parseJson(p);
    sig = b64urlToBytes(s);
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (header.alg !== "RS256" || typeof header.kid !== "string") return { ok: false, reason: "bad_header" };

  // Find the signing key. Refetch once if the kid is unknown, to follow key rotation.
  let keys = await o.getKeys(o.teamDomain);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await o.getKeys(o.teamDomain, { refresh: true });
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) return { ok: false, reason: "unknown_key" };

  let valid = false;
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, sig, enc.encode(`${h}.${p}`));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "bad_signature" };

  const aud = payload.aud;
  const auds = Array.isArray(aud) ? aud : [aud];
  if (!auds.includes(o.audience)) return { ok: false, reason: "bad_audience" };
  if (payload.iss !== `https://${o.teamDomain}`) return { ok: false, reason: "bad_issuer" };
  if (typeof payload.exp !== "number" || payload.exp <= o.nowSeconds) return { ok: false, reason: "expired" };
  if (typeof payload.nbf === "number" && payload.nbf > o.nowSeconds + CLOCK_SKEW_SECONDS)
    return { ok: false, reason: "not_yet_valid" };
  if (typeof payload.email !== "string" || payload.email.toLowerCase() !== o.allowedEmail.trim().toLowerCase())
    return { ok: false, reason: "email_not_allowed" };

  return { ok: true, email: payload.email };
}

/** Fetches the Access signing keys, cached in memory for an hour. */
export function cachedKeyFetcher(fetchFn: typeof fetch = fetch): KeyFetcher {
  let cache: { domain: string; keys: Jwk[]; at: number } | null = null;
  return async (teamDomain, opts) => {
    const fresh = cache && cache.domain === teamDomain && Date.now() - cache.at < 3_600_000;
    if (fresh && !opts?.refresh) return cache!.keys;
    const res = await fetchFn(`https://${teamDomain}/cdn-cgi/access/certs`);
    if (!res.ok) throw new Error(`certs fetch failed: ${res.status}`);
    const body = (await res.json()) as { keys?: Jwk[] };
    cache = { domain: teamDomain, keys: body.keys ?? [], at: Date.now() };
    return cache.keys;
  };
}

/** Access sends the token in this header. The CF_Authorization cookie is a fallback. */
export function tokenFrom(req: Request): string | null {
  const h = req.headers.get("Cf-Access-Jwt-Assertion");
  if (h) return h;
  const cookie = req.headers.get("Cookie") ?? "";
  const m = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return m ? m[1]! : null;
}
