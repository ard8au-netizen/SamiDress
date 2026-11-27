import type { Jwk, KeyFetcher } from "../src/access";
import type { Env } from "../src/env";

export const TEAM = "test-team.cloudflareaccess.com";
export const AUD = "test-aud-123";
export const EMAIL = "owner@example.com";
export const NOW = 1_800_000_000;
export const ORIGIN = "https://jobs.example.com";
export const env: Env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ALLOWED_EMAIL: EMAIL };

const enc = new TextEncoder();
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64json = (o: unknown) => b64url(enc.encode(JSON.stringify(o)));

export async function makeSigner(kid = "key-1") {
  const pair = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const pub = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as Jwk;
  pub.kid = kid;
  const sign = async (claims: Record<string, unknown>, header: Record<string, unknown> = {}) => {
    const h = b64json({ alg: "RS256", kid, typ: "JWT", ...header });
    const p = b64json(claims);
    const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, enc.encode(`${h}.${p}`)));
    return `${h}.${p}.${b64url(sig)}`;
  };
  return { pub, sign };
}

export const goodClaims = (over: Record<string, unknown> = {}) => ({
  aud: [AUD], iss: `https://${TEAM}`, email: EMAIL, iat: NOW - 60, nbf: NOW - 60, exp: NOW + 3600, type: "app", ...over,
});

export const fetcherFor = (keys: Jwk[]): KeyFetcher => async () => keys;
