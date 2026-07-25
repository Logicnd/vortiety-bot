const base = "https://playvortex.io";

(async () => {
  const home = await fetch(`${base}/home`, { signal: AbortSignal.timeout(8000) });
  const html = await home.text();
  const meRefs = [...html.matchAll(/\bme\.([a-zA-Z_]+)/g)].map((m) => m[1]);
  console.log("me fields:", [...new Set(meRefs)].join(", "));

  const authCss = await fetch(`${base}/auth.css?v=6f1f2f9f`, { signal: AbortSignal.timeout(8000) });
  console.log("auth.css status", authCss.status, "bytes", (await authCss.text()).length);
})();
