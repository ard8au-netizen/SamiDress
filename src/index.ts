import { cachedKeyFetcher } from "./access";
import { handle } from "./app";
import type { Env } from "./env";

const getKeys = cachedKeyFetcher();

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    return handle(req, env, { getKeys, nowSeconds: () => Math.floor(Date.now() / 1000) });
  },
} satisfies ExportedHandler<Env>;
