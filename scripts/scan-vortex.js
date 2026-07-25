const base = "https://playvortex.io";

function timeout(ms) {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

async function go(method, path, body, contentType = "application/json") {
  const opts = {
    method,
    signal: timeout(8000),
    headers: {
      Accept: "application/json",
      Referer: `${base}/`,
    },
  };

  if (body !== undefined) {
    opts.headers["Content-Type"] = contentType;
    opts.body =
      contentType === "application/json"
        ? JSON.stringify(body)
        : new URLSearchParams(body).toString();
  }

  try {
    const response = await fetch(`${base}${path}`, opts);
    const text = await response.text();
    const cookie = response.headers.get("set-cookie");
    console.log(
      `${method.padEnd(7)} ${path} -> ${response.status} cookie=${cookie ? "yes" : "no"} ${text.slice(0, 140)}`,
    );
    return response;
  } catch (error) {
    console.log(`${method.padEnd(7)} ${path} -> ERR ${error.message}`);
  }
}

(async () => {
  console.log("=== METHOD PROBES ===");
  for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
    await go(method, "/api/auth/login");
  }

  console.log("\n=== LOGIN PATH PROBES ===");
  const loginPaths = [
    "/api/login",
    "/api/users/login",
    "/api/users/sign-in",
    "/api/users/authenticate",
    "/api/authenticate",
    "/api/sessions",
    "/api/sessions/login",
    "/api/auth/sessions",
    "/api/auth/session/login",
    "/api/users/me/login",
    "/api/access-token",
    "/api/auth/access-token",
  ];

  for (const path of loginPaths) {
    await go("POST", path, { username: "demo", password: "demo" });
    await go(
      "POST",
      path,
      { username: "demo", password: "demo" },
      "application/x-www-form-urlencoded",
    );
  }

  console.log("\n=== DOCS PROBES ===");
  for (const path of ["/docs", "/redoc", "/api/docs", "/swagger.json", "/api/openapi.json"]) {
    await go("GET", path);
  }

  console.log("\n=== HOME SCRIPTS ===");
  const home = await fetch(`${base}/`, { signal: timeout(8000) });
  const html = await home.text();
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((match) => match[1]);
  console.log(scripts.join("\n"));

  for (const script of scripts.slice(0, 3)) {
    const url = script.startsWith("http") ? script : `${base}${script}`;
    const response = await fetch(url, { signal: timeout(12000) });
    const js = await response.text();
    const apis = [...new Set(js.match(/\/api\/[a-zA-Z0-9_\-/${}.]+/g) || [])]
      .filter((path) => /auth|login|user|friend|session|token|sign/i.test(path))
      .sort();
    console.log(`\n=== ${script} (${js.length} bytes) ===`);
    console.log(apis.join("\n"));
  }
})();
