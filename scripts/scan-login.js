const base = "https://playvortex.io";

function timeout(ms) {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

async function probe(method, path, body) {
  const opts = {
    method,
    signal: timeout(8000),
    headers: { Accept: "application/json", Referer: `${base}/` },
  };
  if (body) {
    opts.headers["Content-Type"] = "application/x-www-form-urlencoded";
    opts.body = new URLSearchParams(body).toString();
  }
  const r = await fetch(`${base}${path}`, opts);
  const text = await r.text();
  console.log(
    `${method} ${path} -> ${r.status} cookie=${r.headers.get("set-cookie") ? "yes" : "no"} ${text.slice(0, 180)}`,
  );
}

(async () => {
  await probe("GET", "/me");
  await probe("GET", "/api/users/me");
  await probe("GET", "/home");
  await probe("GET", "/logout");
  await probe("POST", "/logout");

  const register = await fetch(`${base}/register`, { signal: timeout(8000) });
  const html = await register.text();
  console.log("\n=== register page fetch calls ===");
  console.log([...html.matchAll(/fetch\('([^']+)'/g)].map((m) => m[1]).join("\n"));
  console.log("\n=== register inline script snippet ===");
  const script = html.match(/addEventListener\('submit'[\s\S]{0,1200}/)?.[0] || "none";
  console.log(script.slice(0, 1200));

  const fp = await fetch(`${base}/js/fingerprint.js?v=6f1f2f9f`, { signal: timeout(15000) });
  const fpText = await fp.text();
  console.log("\n=== fingerprint.js first 800 chars ===");
  console.log(fpText.slice(0, 800));
  console.log("\n=== fingerprint.js last 800 chars ===");
  console.log(fpText.slice(-800));

  for (const term of ["_fpReady", "_fpToken", "_fingerprint", "fp_token", "/fp", "/api/fp"]) {
    const idx = fpText.indexOf(term);
    console.log(`\n${term} @ ${idx}:`, idx >= 0 ? fpText.slice(Math.max(0, idx - 80), idx + 120) : "missing");
  }
})();
