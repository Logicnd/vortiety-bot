const base = "https://playvortex.io";

(async () => {
  const home = await fetch(`${base}/home`, { signal: AbortSignal.timeout(8000) });
  const html = await home.text();
  const fetches = [...new Set([...html.matchAll(/fetch\(['"]([^'"]+)['"]/g)].map((m) => m[1]))];
  console.log("=== /home fetch calls ===");
  console.log(fetches.join("\n"));

  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1])
    .filter((s) => s.includes("fetch") || s.includes("/api/") || s.includes("/me"));

  console.log("\n=== inline script snippets ===");
  for (const script of scripts.slice(0, 5)) {
    console.log(script.slice(0, 500));
    console.log("---");
  }

  console.log("\n=== POST /login missing fingerprint ===");
  const missingFp = await fetch(`${base}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: `${base}/` },
    body: new URLSearchParams({ username: "x", password: "y" }).toString(),
  });
  console.log(missingFp.status, await missingFp.text());

  console.log("\n=== POST /login empty fingerprint fields ===");
  const emptyFp = await fetch(`${base}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: `${base}/` },
    body: new URLSearchParams({
      username: "x",
      password: "y",
      fingerprint: "",
      fp_token: "",
    }).toString(),
  });
  console.log(emptyFp.status, await emptyFp.text());
})();
