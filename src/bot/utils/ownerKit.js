import http from "http";
import config from "../../config.js";
import { canUseOwner } from "../../utils/permissions.js";
import { VORTEX_GOLD, VORTEX_ERROR, VORTEX_SUCCESS, ICONS, prefixTitle } from "./brand.js";
import { replyEmbeds, withCommand } from "./commandKit.js";
import { LOADING_LABELS } from "./flair.js";

export const FOOTER_OWNER = "Vortality · Owner";

export function ownerEmbed(partial = {}) {
  return {
    color: VORTEX_GOLD,
    footer: { text: FOOTER_OWNER },
    timestamp: new Date().toISOString(),
    ...partial,
  };
}

export function ownerErrorEmbed(title, description, extra = {}) {
  return ownerEmbed({ title: prefixTitle(ICONS.error, title), description, color: VORTEX_ERROR, ...extra });
}

export function ownerSuccessEmbed(title, description, extra = {}) {
  return ownerEmbed({ title: prefixTitle(ICONS.owner, title), description, color: VORTEX_SUCCESS, ...extra });
}

export async function assertOwner(interaction) {
  if (!canUseOwner(interaction.user.id)) {
    await replyEmbeds(
      interaction,
      [
        ownerErrorEmbed(
          "Owner only",
          "This command is restricted to bot owners — not moderators or admins.",
        ),
      ],
    );
    return false;
  }
  return true;
}

export function withOwnerCommand(name, handler) {
  return withCommand(
    name,
    async (interaction) => {
      if (!(await assertOwner(interaction))) return;
      await handler(interaction);
    },
    { defer: true, ephemeral: true, loading: LOADING_LABELS.owner },
  );
}

export async function replyOwnerSuccess(interaction, title, fields = []) {
  return replyEmbeds(interaction, [
    ownerSuccessEmbed(title, null, { fields }),
  ]);
}

export async function replyOwnerError(interaction, title, description) {
  return replyEmbeds(interaction, [ownerErrorEmbed(title, description)]);
}

export function callLocalApi(path, { method = "GET", body = null, auth = false } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {};

    if (payload) {
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = String(Buffer.byteLength(payload));
    }
    if (auth) {
      headers["x-api-key"] = config.apiKey;
    }

    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: Number(config.port),
        path,
        method,
        headers,
        timeout: 12_000,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, data, raw: true });
          }
        });
      },
    );

    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Local API timed out"));
    });

    if (payload) req.write(payload);
    req.end();
  });
}

export function formatUptime(seconds) {
  const s = Math.floor(Number(seconds) || 0);
  const days = Math.floor(s / 86_400);
  const hours = Math.floor((s % 86_400) / 3_600);
  const minutes = Math.floor((s % 3_600) / 60);
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes || !parts.length) parts.push(`${minutes}m`);
  return parts.join(" ");
}
