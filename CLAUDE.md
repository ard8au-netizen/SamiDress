# SamiDress Job Tracker

Read docs/PRD.md before making any change. Every change must pass the tests in section 12. If a change alters behaviour covered by a test, update the test first.

- Run all checks with `npm test` (type check, then Vitest).
- Worker name `samidress`, served only on https://samidress.rahman-solutions.com behind Cloudflare Access.
- Secrets (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ALLOWED_EMAIL`) are set with `npx wrangler secret put`. Never commit them.
- Design tokens: design-system/samidress/ and PRD section 10.
- Never log customer names, phone numbers or emails (NFR-004).
