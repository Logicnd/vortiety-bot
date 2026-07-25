const base = "https://playvortex.io";

(async () => {
  const html = await fetch(`${base}/settings`).then((r) => r.text());
  const fetches = [
    ...new Set([...html.matchAll(/fetch\(['"]([^'"]+)['"]/g)].map((m) => m[1])),
  ];
  console.log("settings fetches:\n", fetches.join("\n"));
  console.log("discord mention:", /discord/i.test(html));
  console.log(html.slice(0, 4000));
})();
