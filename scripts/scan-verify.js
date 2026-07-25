const base = "https://playvortex.io";
const timeout = (ms) => {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
};

(async () => {
  const paths = [
    "/api/users/1",
    "/api/users/search?q=a",
    "/api/discord/link",
    "/api/discord/verify",
    "/api/account/link",
    "/api/link/discord",
    "/api/auth/link",
    "/api/verification",
    "/api/users/me/discord",
  ];

  for (const path of paths) {
    try {
      const response = await fetch(`${base}${path}`, {
        signal: timeout(8000),
        headers: { Accept: "application/json", Referer: `${base}/` },
      });
      const text = await response.text();
      console.log(response.status, path, text.slice(0, 120));
    } catch (error) {
      console.log("ERR", path, error.message);
    }
  }
})();
