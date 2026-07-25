import {
  BOOSTER_STYLE,
  CHANNEL_TOUCH_BY_ID,
  PIN_MESSAGES,
  ROLE_ORDER_IDS,
  ROLE_STYLE_BY_ID,
  UPGRADE_MIN_DURATION_MS,
  UPGRADE_PHASES,
  UPGRADE_STEP_DELAY_MS,
} from "./server-upgrade-plan.js";
import {
  buildFrozenSet,
  FROZEN_CATEGORY_ID,
  isFrozenId,
  saveInventoryFile,
  scanGuildInventory,
} from "./guild-snapshot.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function tick(progress, label, fn) {
  progress?.(label);
  const result = await fn();
  await sleep(UPGRADE_STEP_DELAY_MS);
  return result;
}

async function phase(progress, index, label, fn) {
  progress?.(`**Phase ${index + 1}/${UPGRADE_PHASES.length}** — ${label}`);
  await sleep(UPGRADE_STEP_DELAY_MS);
  return fn();
}

/**
 * Edit-only server polish — never creates, deletes, renames, moves, or archives.
 * VORTEX category (1517286604052365392) and its channels are completely skipped.
 *
 * @param {import('discord.js').Guild} guild
 * @param {{ onProgress?: (label: string) => void | Promise<void>, repin?: boolean, touchPerms?: boolean }} options
 */
export async function runServerUpgrade(guild, options = {}) {
  const { onProgress, repin = false, touchPerms = false } = options;
  const startedAt = Date.now();
  let phaseIndex = 0;
  const log = (label) => onProgress?.(label);

  const summary = {
    mode: "edit-only",
    frozen: { category: null, channels: 0, skipped: 0 },
    roles: { styled: 0, reordered: 0, skipped: 0 },
    channels: { touched: 0, skipped: 0 },
    pins: { posted: 0 },
    inventoryPath: "data/guild-inventory.json",
    errors: [],
  };

  const bumpPhase = async (fn) => {
    const label = UPGRADE_PHASES[phaseIndex] || "Working";
    const result = await phase(log, phaseIndex, label, fn);
    phaseIndex += 1;
    return result;
  };

  let frozenSet = new Set();

  // ── Phase 0: Preflight scan ────────────────────────────
  await bumpPhase(async () => {
    await tick(log, "Fetching live guild state", async () => {
      await guild.roles.fetch();
      await guild.channels.fetch();
    });

    frozenSet = buildFrozenSet(guild);
    summary.frozen.category = FROZEN_CATEGORY_ID;
    summary.frozen.channels = frozenSet.size - 1;

    await tick(log, `Frozen zone locked · **${frozenSet.size - 1}** VORTEX channels`, async () => {});
  });

  // ── Phase 1: Role colours + hoist ──────────────────────
  await bumpPhase(async () => {
    for (const [roleId, style] of Object.entries(ROLE_STYLE_BY_ID)) {
      const role = guild.roles.cache.get(roleId);
      if (!role) {
        summary.roles.skipped += 1;
        continue;
      }
      if (role.managed && roleId !== role.id) {
        summary.roles.skipped += 1;
        continue;
      }

      try {
        await tick(log, `Role style · **${role.name}**`, () =>
          role.edit({
            color: style.color ?? role.color,
            hoist: style.hoist ?? role.hoist,
            ...(style.mentionable != null ? { mentionable: style.mentionable } : {}),
          }),
        );
        summary.roles.styled += 1;
      } catch (error) {
        summary.errors.push(`Role ${role.name}: ${error.message}`);
        summary.roles.skipped += 1;
      }
    }
  });

  // ── Phase 2: Booster ───────────────────────────────────
  await bumpPhase(async () => {
    const booster = guild.roles.premiumSubscriberRole;
    if (!booster) {
      await tick(log, "No Server Booster role yet (0 boosts)", async () => {});
      return;
    }
    try {
      await tick(log, "Booster role · neon pink", () => booster.edit(BOOSTER_STYLE));
      summary.roles.styled += 1;
    } catch (error) {
      summary.errors.push(`Booster: ${error.message}`);
    }
  });

  // ── Phase 3: Role order ────────────────────────────────
  await bumpPhase(async () => {
    const botTop = guild.members.me?.roles.highest?.position ?? 0;
    for (let i = 0; i < ROLE_ORDER_IDS.length; i += 1) {
      const role = guild.roles.cache.get(ROLE_ORDER_IDS[i]);
      if (!role || role.managed || role.position >= botTop) continue;
      const targetPos = botTop - 1 - i;
      if (targetPos <= 0) continue;
      try {
        await tick(log, `Role stack · **${role.name}**`, () =>
          role.setPosition(targetPos).catch(() => role.edit({ position: targetPos })),
        );
        summary.roles.reordered += 1;
      } catch (error) {
        summary.errors.push(`Order ${role.name}: ${error.message}`);
      }
    }
  });

  // ── Phase 4: Channel touch-ups (non-frozen) ────────────
  await bumpPhase(async () => {
    if (touchPerms) {
      summary.errors.push("touchPerms requested but skipped — server perms left unchanged");
    }

    for (const [channelId, touch] of Object.entries(CHANNEL_TOUCH_BY_ID)) {
      if (isFrozenId(frozenSet, channelId)) {
        summary.channels.skipped += 1;
        summary.frozen.skipped += 1;
        continue;
      }

      const channel = guild.channels.cache.get(channelId);
      if (!channel?.isTextBased?.()) {
        summary.channels.skipped += 1;
        continue;
      }

      try {
        const payload = {};
        if (touch.topic != null) payload.topic = touch.topic;
        if (touch.slowmode != null) payload.rateLimitPerUser = touch.slowmode;

        if (Object.keys(payload).length) {
          await tick(log, `Channel touch · **${channel.name}**`, () => channel.edit(payload));
          summary.channels.touched += 1;
        }
      } catch (error) {
        summary.errors.push(`Channel ${channel.name}: ${error.message}`);
      }
    }
  });

  // ── Phase 5: Pins (optional, non-frozen) ───────────────
  await bumpPhase(async () => {
    if (!repin) {
      await tick(log, "Pins skipped (repin:false)", async () => {});
      return;
    }

    for (const [channelId, touch] of Object.entries(CHANNEL_TOUCH_BY_ID)) {
      if (!touch.pin) continue;
      if (isFrozenId(frozenSet, channelId)) {
        summary.frozen.skipped += 1;
        continue;
      }

      const channel = guild.channels.cache.get(channelId);
      const content = PIN_MESSAGES[touch.pin];
      if (!channel?.isTextBased?.() || !content) continue;

      try {
        await tick(log, `Pin · **${channel.name}**`, async () => {
          const message = await channel.send({ content: content.slice(0, 2000) });
          await message.pin().catch(() => {});
          summary.pins.posted += 1;
        });
      } catch (error) {
        summary.errors.push(`Pin ${channel.name}: ${error.message}`);
      }
    }
  });

  // ── Phase 6: Rescan inventory ──────────────────────────
  await bumpPhase(async () => {
    try {
      const inventory = scanGuildInventory(guild);
      await tick(log, "Writing **guild-inventory.json**", async () => {
        saveInventoryFile(inventory);
      });
      summary.inventory = {
        categories: inventory.categories.length,
        channels: inventory.channels.length,
        roles: inventory.roles.length,
      };
    } catch (error) {
      summary.errors.push(`Inventory save: ${error.message}`);
    }
  });

  const elapsed = Date.now() - startedAt;
  if (UPGRADE_MIN_DURATION_MS > 0 && elapsed < UPGRADE_MIN_DURATION_MS) {
    const padSteps = Math.ceil((UPGRADE_MIN_DURATION_MS - elapsed) / UPGRADE_STEP_DELAY_MS);
    for (let i = 0; i < padSteps; i += 1) {
      await tick(log, "Final sync…", async () => {});
    }
  }

  summary.elapsedSec = Math.round((Date.now() - startedAt) / 1000);
  return summary;
}

export function formatUpgradeSummary(summary, elapsedSec = null) {
  const sec = elapsedSec ?? summary.elapsedSec;
  const lines = [
    "**Edit-only pass** — no channels renamed, moved, created, or deleted.",
    `**VORTEX frozen** — category \`1517286604052365392\` + **${summary.frozen.channels}** channels untouched (**${summary.frozen.skipped}** skips).`,
    "",
    `Roles styled — **${summary.roles.styled}** · reordered — **${summary.roles.reordered}**`,
    `Channels touched (topic/slowmode only) — **${summary.channels.touched}**`,
    `Pins — **${summary.pins.posted}** · Inventory — \`${summary.inventoryPath}\``,
  ];

  if (summary.inventory) {
    lines.push(
      `Live scan — **${summary.inventory.categories}** categories · **${summary.inventory.channels}** channels · **${summary.inventory.roles}** roles`,
    );
  }

  if (sec != null) lines.push(`Runtime — **${sec}s**`);

  if (summary.errors.length) {
    lines.push("", `**${summary.errors.length} note(s):**`);
    for (const err of summary.errors.slice(0, 5)) lines.push(`• ${err}`);
  }

  return lines.join("\n");
}
