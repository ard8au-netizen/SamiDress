import { describe, expect, it } from "vitest";
import { handle } from "../src/app";
import { SECURITY_HEADERS } from "../src/headers";
import { AUD, NOW, ORIGIN, env, fetcherFor, goodClaims, makeSigner } from "./helpers";

const signer = await makeSigner();
const deps = { getKeys: fetcherFor([signer.pub]), nowSeconds: () => NOW };
const req = (token?: string, init: RequestInit & { path?: string } = {}) => {
  const headers = new Headers(init.headers);
  if (token) headers.set("Cf-Access-Jwt-Assertion", token);
  return new Request(ORIGIN + (init.path ?? "/"), { ...init, headers });
};

describe("TC-A03: no Access token", () => {
  it("returns 403 and no app data", async () => {
    const res = await handle(req(), env, deps);
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain("Jobs");
  });
});

describe("TC-A04: expired or altered token", () => {
  it("accepts a valid token", async () => {
    const res = await handle(req(await signer.sign(goodClaims())), env, deps);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("You are signed in");
  });
  it("rejects an expired token", async () => {
    const res = await handle(req(await signer.sign(goodClaims({ exp: NOW - 1 }))), env, deps);
    expect(res.status).toBe(403);
  });
  it("rejects a token whose payload was altered after signing", async () => {
    const [h, , s] = (await signer.sign(goodClaims())).split(".");
    const forged = btoa(JSON.stringify(goodClaims({ email: "someone@else.com" }))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    const res = await handle(req(`${h}.${forged}.${s}`), env, deps);
    expect(res.status).toBe(403);
  });
  it("rejects a token signed by a different key", async () => {
    const other = await makeSigner("key-1");
    const res = await handle(req(await other.sign(goodClaims())), env, deps);
    expect(res.status).toBe(403);
  });
  it("rejects the wrong audience", async () => {
    const res = await handle(req(await signer.sign(goodClaims({ aud: ["other-app"] }))), env, deps);
    expect(res.status).toBe(403);
  });
  it("rejects the wrong issuer", async () => {
    const res = await handle(req(await signer.sign(goodClaims({ iss: "https://evil.cloudflareaccess.com" }))), env, deps);
    expect(res.status).toBe(403);
  });
  it("rejects an email that is not the allowed one (TC-A02 defence in depth)", async () => {
    const res = await handle(req(await signer.sign(goodClaims({ email: "someone@else.com" }))), env, deps);
    expect(res.status).toBe(403);
  });
  it("matches the allowed email without regard to case", async () => {
    const res = await handle(req(await signer.sign(goodClaims({ email: "Owner@Example.com" }))), env, deps);
    expect(res.status).toBe(200);
  });
  it("rejects alg none and garbage tokens", async () => {
    const none = `${btoa(JSON.stringify({ alg: "none", kid: "key-1" }))}.${btoa(JSON.stringify(goodClaims()))}.`;
    expect((await handle(req(none), env, deps)).status).toBe(403);
    expect((await handle(req("not-a-jwt"), env, deps)).status).toBe(403);
  });
  it("reads the CF_Authorization cookie when the header is missing", async () => {
    const t = await signer.sign(goodClaims());
    const res = await handle(req(undefined, { headers: { Cookie: `a=1; CF_Authorization=${t}` } }), env, deps);
    expect(res.status).toBe(200);
  });
  it("refetches keys once when the key id is unknown (rotation)", async () => {
    const rotated = await makeSigner("key-2");
    let calls = 0;
    const getKeys = async (_d: string, o?: { refresh?: boolean }) => { calls++; return o?.refresh ? [rotated.pub] : [signer.pub]; };
    const res = await handle(req(await rotated.sign(goodClaims())), env, { getKeys, nowSeconds: () => NOW });
    expect(res.status).toBe(200);
    expect(calls).toBe(2);
  });
  it("fails closed when Access is not configured", async () => {
    const res = await handle(req(await signer.sign(goodClaims())), { ...env, ACCESS_AUD: "REPLACE_ME" }, deps);
    expect(res.status).toBe(500);
  });
});

describe("TC-A06: security headers", () => {
  it("are on the HTML page, the stylesheet and error responses", async () => {
    const t = await signer.sign(goodClaims());
    for (const res of [await handle(req(t), env, deps), await handle(req(t, { path: "/app.css" }), env, deps), await handle(req(), env, deps)]) {
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(k)).toBe(v);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
  });
});

describe("TC-A07: cross-origin POST", () => {
  it("is rejected", async () => {
    const t = await signer.sign(goodClaims());
    const res = await handle(req(t, { method: "POST", headers: { Origin: "https://evil.example" }, body: "x=1" }), env, deps);
    expect(res.status).toBe(403);
  });
  it("is rejected when Origin is missing and the fetch is cross-site", async () => {
    const t = await signer.sign(goodClaims());
    const res = await handle(req(t, { method: "POST", headers: { "Sec-Fetch-Site": "cross-site" }, body: "x=1" }), env, deps);
    expect(res.status).toBe(403);
  });
  it("same-origin POST gets past the origin check", async () => {
    const t = await signer.sign(goodClaims());
    const res = await handle(req(t, { method: "POST", headers: { Origin: ORIGIN }, body: "x=1" }), env, deps);
    expect(res.status).toBe(404);
  });
});

describe("HTTPS only", () => {
  it("redirects plain http to https", async () => {
    const res = await handle(new Request("http://jobs.example.com/"), env, deps);
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("https://jobs.example.com/");
  });
});

void AUD;
