/** Worker bindings. All three are set with `wrangler secret put` (or .dev.vars locally). Never commit them. */
export interface Env {
  /** Cloudflare Access team domain, for example "rahman-solutions.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN: string;
  /** Audience (AUD) tag of the Access application that protects this Worker. */
  ACCESS_AUD: string;
  /** The only email address allowed to use the app (Samira's). Checked as well as the Access policy. */
  ALLOWED_EMAIL: string;
}
