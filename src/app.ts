import { tokenFrom, verifyAccessJwt, type KeyFetcher } from "./access";
import type { Env } from "./env";
import { text, withSecurityHeaders } from "./headers";
import { APP_CSS, shellHtml } from "./shell";

export interface Deps {
  getKeys: KeyFetcher;
  nowSeconds: () => number;
}

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const configured = (v: string | undefined) => !!v && !v.includes("REPLACE_ME");

/** NFR-003: POST and other writes must come from our own origin. */
function sameOrigin(req: Request): boolean {
  const expected = new URL(req.url).origin;
  const origin = req.headers.get("Origin");
  if (origin) return origin === expected;
  return req.headers.get("Sec-Fetch-Site") === "same-origin";
}

export async function handle(req: Request, env: Env, deps: Deps): Promise<Response> {
  return withSecurityHeaders(await route(req, env, deps));
}

async function route(req: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(req.url);

  // HTTPS only (NFR-003). Plain http is allowed for local `wrangler dev` only.
  if (url.protocol === "http:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    url.protocol = "https:";
    return Response.redirect(url.toString(), 301);
  }

  if (!configured(env.ACCESS_TEAM_DOMAIN) || !configured(env.ACCESS_AUD) || !configured(env.ALLOWED_EMAIL)) {
    console.error("access_not_configured");
    return text(500, "The app is not set up yet.");
  }

  // FR-003: every request needs a valid Access token, even one that reaches the Worker directly.
  const token = tokenFrom(req);
  if (!token) return text(403, "Sign in to use this app.");
  let result;
  try {
    result = await verifyAccessJwt(token, {
      teamDomain: env.ACCESS_TEAM_DOMAIN,
      audience: env.ACCESS_AUD,
      allowedEmail: env.ALLOWED_EMAIL,
      nowSeconds: deps.nowSeconds(),
      getKeys: deps.getKeys,
    });
  } catch {
    console.error("access_keys_unavailable");
    return text(503, "Sign-in check is unavailable. Try again.");
  }
  if (!result.ok) {
    // Reason codes only. Never log names, emails or phone numbers (NFR-004).
    console.warn(`access_denied:${result.reason}`);
    return text(403, "Sign in to use this app.");
  }

  if (UNSAFE.has(req.method) && !sameOrigin(req)) {
    console.warn("cross_origin_write_blocked");
    return text(403, "This request was blocked.");
  }

  if (req.method === "GET" || req.method === "HEAD") {
    if (url.pathname === "/") {
      return new Response(shellHtml(), { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    if (url.pathname === "/app.css") {
      return new Response(APP_CSS, { headers: { "Content-Type": "text/css; charset=utf-8" } });
    }
  }
  return text(404, "Page not found.");
}
