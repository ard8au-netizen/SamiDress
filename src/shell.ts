/**
 * M1 placeholder screen. Proves sign-in, headers and styling work end to end.
 * Screens from the mockup arrive in M2 onwards. No inline styles or scripts (CSP).
 */
export function shellHtml(): string {
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>SamiDress Job Tracker</title>
<link rel="stylesheet" href="/app.css">
</head>
<body>
<header class="hdr"><h1>SamiDress</h1></header>
<main class="main">
<p>You are signed in. Jobs will appear here.</p>
<a class="btn" href="/cdn-cgi/access/logout">Sign out</a>
</main>
</body>
</html>`;
}

export const APP_CSS = `:root{--bg:#F8FAFC;--surface:#FFFFFF;--text:#0F172A;--border:#DCE4F2;--primary:#2563EB;
--font:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 var(--font)}
.hdr{height:56px;display:flex;align-items:center;justify-content:center;background:var(--surface);border-bottom:1px solid var(--border)}
.hdr h1{font-size:22px;margin:0}
.main{max-width:480px;margin:0 auto;padding:16px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 16px;border-radius:6px;background:var(--primary);color:#fff;font-weight:600;text-decoration:none}
.btn:focus-visible{outline:3px solid var(--primary);outline-offset:2px}
`;
