/** Quick local check — run while Vortality is up: node scripts/health-check.mjs */
import http from "http";

const PORT = process.env.PORT || 3210;

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: PORT,
        path,
        method,
        headers: body
          ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
          : {},
        timeout: 5000,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => resolve({ status: res.statusCode, body: data }));
      },
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("timeout"));
    });
    if (payload) req.write(payload);
    req.end();
  });
}

try {
  const ping = await request("GET", "/api/discord/ping");
  console.log(`PING ${ping.status}: ${ping.body}`);

  const refresh = await request("POST", "/api/discord/link/refresh", {
    sessionCookie: "session=faketest",
  });
  console.log(`REFRESH ${refresh.status}: ${refresh.body}`);
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  console.error(`Is Vortality running? npm run dev  (port ${PORT})`);
  process.exit(1);
}
