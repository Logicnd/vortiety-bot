import { SlashCommandBuilder } from "discord.js";
import { replyEmbeds, withCommand } from "../../utils/commandKit.js";
import {
  infoEmbed,
  successEmbed,
  errorEmbed,
  vortexEmbed,
  VORTEX_GOLD,
} from "../../utils/brand.js";
import {
  claimVpDaily,
  claimVpWeekly,
  equipVpItem,
  fetchVpCatalog,
  fetchVpWallet,
  formatVpApiError,
  purchaseVpItem,
  startVpBind,
} from "../../utils/vpEconomy.js";
import {
  ECONOMY_TIER_LABELS,
  ECONOMY_TIER_ORDER,
  resolveShopCatalog,
} from "../../data/economyCatalog.js";
import {
  economyEmbedStyle,
  formatVp,
  formatVpDelta,
} from "../../utils/currency.js";

export const data = new SlashCommandBuilder()
  .setName("economy")
  .setDescription("Vertex Points — daily rewards, shop & cosmetics (Discord wallet)")
  .setDMPermission(false)
  .addSubcommand((sub) =>
    sub.setName("daily").setDescription("Claim your daily Vertex Points (VP)"),
  )
  .addSubcommand((sub) =>
    sub.setName("weekly").setDescription("Claim your weekly VP bonus (once per week)"),
  )
  .addSubcommand((sub) =>
    sub.setName("wallet").setDescription("View your VP balance, streak & equipped flair"),
  )
  .addSubcommand((sub) =>
    sub.setName("shop").setDescription("Browse cosmetics you can buy with VP"),
  )
  .addSubcommand((sub) =>
    sub
      .setName("buy")
      .setDescription("Buy a cosmetic from the shop")
      .addStringOption((option) =>
        option
          .setName("item")
          .setDescription("Item id from /economy shop (e.g. frame-purple)")
          .setRequired(true),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName("equip")
      .setDescription("Equip an owned cosmetic")
      .addStringOption((option) =>
        option
          .setName("item")
          .setDescription("Item id from /economy shop")
          .setRequired(true),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName("bind")
      .setDescription("Get a one-time code to show VP in the Vortex07 extension"),
  );

function formatItemLine(item, owned, equipped) {
  if (item.grantOnly) {
    return `**${item.name}** (\`${item.id}\`) — _Auto-unlock only_\n_${item.description}_`;
  }
  const cost = Number(item.cost) || 0;
  let price = cost === 0 ? "Free" : formatVp(cost);
  if (Number(item.requireRep) > 0) price += ` · **${item.requireRep}+ rep**`;
  const status = equipped ? " · equipped" : owned ? " · owned" : "";
  return `**${item.name}** (\`${item.id}\`) — ${price}${status}\n_${item.description}_`;
}

const PURCHASE_ERRORS = {
  "already-owned": "You already own that. Use `/economy equip` instead.",
  "insufficient-balance": "Not enough VP — earn more with `/economy daily`.",
  "insufficient-rep": (r) =>
    `Need **${r.requireRep ?? "?"}** reputation (you have **${r.haveRep ?? 0}**).`,
  "grant-only": "That item unlocks automatically — not sold in shop.",
  "unknown-item": "Unknown item id. Check `/economy shop`.",
};

function formatFlair(cosmetics = {}) {
  return [cosmetics.title?.name, cosmetics.badge?.name, cosmetics.frame?.name]
    .filter(Boolean)
    .join(" · ");
}

async function runDaily(interaction, discordId) {
  let result;
  try {
    result = await claimVpDaily(discordId);
  } catch (error) {
    return replyEmbeds(interaction, [
      errorEmbed("Daily claim unavailable", formatVpApiError(error)),
    ]);
  }

  const balance = Number(result.balance) || 0;
  const streak = Number(result.streak) || 0;

  if (!result.ok) {
    const nextClaim = Number(result.nextClaimAt)
      ? `<t:${Math.floor(Number(result.nextClaimAt) / 1000)}:R>`
      : "tomorrow (UTC)";
    return replyEmbeds(interaction, [
      infoEmbed(
        "Daily already claimed",
        `Come back ${nextClaim} for more VP.`,
        economyEmbedStyle({
          fields: [
            { name: "Balance", value: formatVp(balance), inline: true },
            { name: "Streak", value: `${streak} day${streak === 1 ? "" : "s"}`, inline: true },
          ],
        }),
      ),
    ]);
  }

  return replyEmbeds(interaction, [
    successEmbed(
      "Daily Vertex Points claimed!",
      `${formatVpDelta(result.reward)} added${Number(result.streakBonus) > 0 ? ` (+${result.streakBonus} streak)` : ""}.`,
      economyEmbedStyle({
        color: VORTEX_GOLD,
        fields: [
          { name: "Balance", value: formatVp(balance), inline: true },
          { name: "Streak", value: `${streak} day${streak === 1 ? "" : "s"}`, inline: true },
          {
            name: "Next reward",
            value: formatVp(Number(result.nextDailyReward) || 12, { bold: false }),
            inline: true,
          },
        ],
      }),
    ),
  ]);
}

async function runWeekly(interaction, discordId) {
  let result;
  try {
    result = await claimVpWeekly(discordId);
  } catch (error) {
    return replyEmbeds(interaction, [
      errorEmbed("Weekly claim unavailable", formatVpApiError(error)),
    ]);
  }

  const balance = Number(result.balance) || 0;
  if (!result.ok) {
    return replyEmbeds(interaction, [
      infoEmbed(
        "Weekly already claimed",
        "Come back next calendar week for more VP.",
        economyEmbedStyle({
          fields: [{ name: "Balance", value: formatVp(balance), inline: true }],
        }),
      ),
    ]);
  }

  return replyEmbeds(interaction, [
    successEmbed(
      "Weekly bonus claimed!",
      `${formatVpDelta(result.reward)} added to your wallet.`,
      economyEmbedStyle({
        color: VORTEX_GOLD,
        fields: [{ name: "Balance", value: formatVp(balance), inline: true }],
      }),
    ),
  ]);
}

async function runWallet(interaction, discordId) {
  let state;
  try {
    state = await fetchVpWallet(discordId);
  } catch (error) {
    return replyEmbeds(interaction, [
      errorEmbed("Wallet unavailable", formatVpApiError(error)),
    ]);
  }

  const balance = Number(state.balance) || 0;
  const streak = Number(state.streak) || 0;
  const dailyNote = state.canClaimDaily
    ? "`/economy daily` is ready!"
    : "Daily claimed — back tomorrow (UTC).";
  const weeklyNote = state.earn?.canClaimWeekly
    ? "`/economy weekly` is ready!"
    : "Weekly claimed this week.";
  const flair = formatFlair(state.cosmetics);
  const bindNote = state.playvortexId
    ? `Bound to playvortex \`${state.playvortexId}\``
    : "Not bound to V07 yet — `/economy bind`";

  return replyEmbeds(interaction, [
    vortexEmbed(
      economyEmbedStyle({
        title: "Vertex Points wallet",
        description: `${dailyNote}\n${weeklyNote}\n_${bindNote}_`,
        fields: [
          { name: "Balance", value: formatVp(balance), inline: true },
          { name: "Streak", value: `${streak} day${streak === 1 ? "" : "s"}`, inline: true },
          { name: "Total earned", value: formatVp(Number(state.totalEarned) || 0), inline: true },
          ...(flair
            ? [{ name: "Equipped flair", value: flair }]
            : [{ name: "Equipped flair", value: "_Nothing equipped — `/economy shop`_" }]),
          { name: "Earn more", value: "`/economy daily` · `/economy weekly`" },
        ],
      }),
    ),
  ]);
}

async function runShop(interaction, discordId) {
  let state;
  try {
    state = await fetchVpWallet(discordId);
  } catch (error) {
    return replyEmbeds(interaction, [
      errorEmbed("Shop unavailable", formatVpApiError(error)),
    ]);
  }

  let catalog = resolveShopCatalog(state);
  try {
    const shopPayload = await fetchVpCatalog();
    if (Array.isArray(shopPayload?.catalog) && shopPayload.catalog.length) {
      catalog = shopPayload.catalog;
    }
  } catch {
    /* bundled */
  }

  const owned = new Set(state.owned || []);
  const equipped = new Set(Object.values(state.equipped || {}).filter(Boolean));
  const sections = [];
  for (const tier of ECONOMY_TIER_ORDER) {
    const items = catalog.filter((item) => (item.tier || "common") === tier);
    if (!items.length) continue;
    sections.push(
      `**${ECONOMY_TIER_LABELS[tier] || tier}**\n${items
        .map((item) => formatItemLine(item, owned.has(item.id), equipped.has(item.id)))
        .join("\n")}`,
    );
  }

  return replyEmbeds(interaction, [
    vortexEmbed(
      economyEmbedStyle({
        title: "V07 Shop — cosmetics",
        description: sections.join("\n\n").slice(0, 3900) || "_Catalog empty._",
        fields: [
          { name: "Your balance", value: formatVp(Number(state.balance) || 0), inline: true },
          {
            name: "Buy / equip",
            value: "`/economy buy item:<id>` · `/economy equip item:<id>`",
          },
        ],
      }),
    ),
  ]);
}

async function runBuy(interaction, discordId) {
  const itemId = interaction.options.getString("item", true).trim().toLowerCase();
  let result;
  try {
    result = await purchaseVpItem(discordId, itemId);
  } catch (error) {
    return replyEmbeds(interaction, [
      errorEmbed("Purchase failed", formatVpApiError(error)),
    ]);
  }

  if (!result.ok) {
    const handler = PURCHASE_ERRORS[result.error];
    const message =
      typeof handler === "function"
        ? handler(result)
        : handler || "Something went wrong.";
    return replyEmbeds(interaction, [errorEmbed("Could not buy", message)]);
  }

  return replyEmbeds(interaction, [
    successEmbed(
      "Purchased!",
      `**${itemId}** is yours. Equip with \`/economy equip item:${itemId}\`.`,
      economyEmbedStyle({
        fields: [
          { name: "Spent", value: formatVp(result.spent || 0), inline: true },
          { name: "Balance", value: formatVp(result.balance || 0), inline: true },
        ],
      }),
    ),
  ]);
}

async function runEquip(interaction, discordId) {
  const itemId = interaction.options.getString("item", true).trim().toLowerCase();
  let result;
  try {
    result = await equipVpItem(discordId, itemId);
  } catch (error) {
    return replyEmbeds(interaction, [
      errorEmbed("Equip failed", formatVpApiError(error)),
    ]);
  }

  if (!result.ok) {
    const messages = {
      "not-owned": "Buy it with `/economy buy` first.",
      "unknown-item": "Unknown item id. Check `/economy shop`.",
    };
    return replyEmbeds(interaction, [
      errorEmbed("Could not equip", messages[result.error] || "Something went wrong."),
    ]);
  }

  const slot = result.slot || "cosmetic";
  const name = result.cosmetics?.[slot]?.name || itemId;
  return replyEmbeds(interaction, [
    successEmbed("Equipped!", `**${name}** is on your flair (${slot}).`, economyEmbedStyle()),
  ]);
}

async function runBind(interaction, discordId) {
  let result;
  try {
    result = await startVpBind(discordId);
  } catch (error) {
    return replyEmbeds(interaction, [
      errorEmbed("Bind code unavailable", formatVpApiError(error)),
    ]);
  }

  if (!result?.ok || !result.code) {
    return replyEmbeds(interaction, [
      errorEmbed("Bind failed", result?.error || "Could not issue a code."),
    ]);
  }

  const mins = Math.max(1, Math.round((result.expiresInSec || 900) / 60));
  return replyEmbeds(interaction, [
    successEmbed(
      "Vortex07 bind code",
      [
        `Your code: \`${result.code}\``,
        "",
        "1. Open playvortex with **Vortex07**",
        "2. Click the **VP · bind** chip (or set Vortality API URL in the extension popup)",
        `3. Paste the code (expires in ~${mins} min)`,
        "",
        "_Discord claims work with zero bind. Extension chip needs the bot API online._",
      ].join("\n"),
      economyEmbedStyle({ color: VORTEX_GOLD }),
    ),
  ]);
}

export const execute = withCommand("economy", async (interaction) => {
  const discordId = interaction.user.id;
  const sub = interaction.options.getSubcommand(true);

  switch (sub) {
    case "daily":
      return runDaily(interaction, discordId);
    case "weekly":
      return runWeekly(interaction, discordId);
    case "wallet":
      return runWallet(interaction, discordId);
    case "shop":
      return runShop(interaction, discordId);
    case "buy":
      return runBuy(interaction, discordId);
    case "equip":
      return runEquip(interaction, discordId);
    case "bind":
      return runBind(interaction, discordId);
    default:
      return replyEmbeds(interaction, [
        infoEmbed("Unknown subcommand", "Try `/economy daily` or `/economy wallet`."),
      ]);
  }
});
