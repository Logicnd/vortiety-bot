const id = process.argv[2] || "18202";
const html = await fetch(`https://playvortex.io/users/${id}/profile`, {
  headers: { Referer: "https://playvortex.io/" },
}).then((r) => r.text());

const patterns = [
  /class="profile-username"[^>]*>([^<]+)/,
  /profile-username[^>]*>([^<]+)/,
  /<h1[^>]*>([^<]+)/,
  /"display_name"\s*:\s*"([^"]+)"/,
  /"username"\s*:\s*"([^"]+)"/,
];

for (const p of patterns) {
  const m = html.match(p);
  if (m) console.log(p.toString(), "=>", m[1]);
}
