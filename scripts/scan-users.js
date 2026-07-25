const base = "https://playvortex.io";
const timeout = (ms) => {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
};

(async () => {
  const home = await fetch(`${base}/home`, { signal: timeout(8000) });
  const html = await home.text();
  const searches = [...new Set([...html.matchAll(/fetch\(['"]([^'"]+)['"]/g)].map((m) => m[1]))];
  console.log("home fetches:", searches.filter((s) => /user|search|profile|setting/i.test(s)).join("\n"));

  for (const id of [1, 2, 100]) {
    const response = await fetch(`${base}/api/users/${id}`, {
      signal: timeout(8000),
      headers: { Accept: "application/json", Referer: `${base}/` },
    });
    console.log("GET /api/users/" + id, response.status, (await response.text()).slice(0, 160));
  }

  for (const path of ["/api/users/search?q=the", "/api/search/users?q=the"]) {
    const response = await fetch(`${base}${path}`, {
      signal: timeout(8000),
      headers: { Accept: "application/json", Referer: `${base}/` },
    });
    console.log("GET", path, response.status, (await response.text()).slice(0, 200));
  }

  const settings = await fetch(`${base}/settings`, { signal: timeout(8000) });
  console.log("GET /settings", settings.status, (await settings.text()).slice(0, 300));
})();
