# Vortality

Discord bot + local API for the **Vortex07** Chrome extension and [playvortex.io](https://playvortex.io) community.

## What it does

- Hub-style slash commands with dropdowns for games, players, profiles & community feeds
- Proxies authenticated playvortex.io requests (friends, profile) via encrypted session storage
- Auto session refresh via the Vortex07 extension (`Sync now` + background sync)
- Welcome embeds in your Discord server when members join (`WELCOME_CHANNEL_ID`)
- **Misc server flavor** — owner ping shield, bot mentions, VP/react nudges (not commands)
- Local Express API on port **3210** (default) for game data, Discord link routes, and external proxies

## Quick start

```bash
npm install
cp .env.example .env   # fill in values
npm run dev            # auto-restarts on file changes
```

Production:

```bash
npm start
```

Health check (bot must be running):

```bash
npm run health
```

## Environment

| Variable | Required | Description |
|----------|----------|-------------|
| `DISCORD_TOKEN` | yes | Bot token |
| `CLIENT_ID` | yes | Application ID |
| `PORT` | no | Local API port (default **3210**) |
| `API_KEY` | yes | Key for local API routes |
| `SESSION_SECRET` | yes | Encrypts stored playvortex sessions |
| `WELCOME_CHANNEL_ID` | no | Channel for bot welcome embeds on join |
| `COMMANDS_CHANNEL_ID` | no | Mentioned in welcome message for `/help` |
| `UPDATES_CHANNEL_ID` | no | Extension updates channel |
| `UPDATES_WEBHOOK_URL` | no | Webhook fallback for extension updates |
| `DISCORD_INVITE` | no | Community invite (default: extension server) |
| `VORTEX_URL` | no | playvortex base URL |
| `VORTEX07_API_URL` | no | Vortex07 social API (likes/forum/DM) |
| `VORTIETY_ECONOMY_URL` | no | Public VP API (`https://vortiety-economy.vercel.app`) |
| `ECONOMY_SECRET` | yes* | HMAC secret — must match vortiety-economy Vercel env |
| `OWNER_IDS` | no | Comma-separated Discord user IDs |

\* Required for `/economy` commands against the cloud ledger. Deploy `economy-api/` as its own Vercel project with a **dedicated** Upstash `REDIS_URL` (never the forum Redis).

**Discord Developer Portal → Bot → Privileged Gateway Intents:** enable **Server Members Intent** and **Message Content Intent** (needed for welcome events + misc chat reactions).

## Account linking

1. Run the bot (`npm run dev`) — API listens on `http://127.0.0.1:3210`
2. Reload the Vortex07 extension
3. Sign in on playvortex.io
4. Run `/link` in Discord → paste code in **Vortex07 Settings → Link Discord**
5. After the first link, use **Sync now** in settings whenever `/sync` says the session expired

## Commands (42)

### System
| Command | Description |
|---------|-------------|
| `/help` | Command menu with categories |
| `/ping` | Latency + Vortex07 API health |
| `/extension` | Vortex07 extension info |

### Account
| Command | Description |
|---------|-------------|
| `/link` | Link playvortex.io with a one-time code |
| `/unlink` | Unlink your account |
| `/sync` | Link diagnostics + fix steps |
| `/whoami` | Your link status + Vortex07 stats |
| `/profile` | Your profile — friends, requests & stats (dropdown) |

### Vortex07
| Command | Description |
|---------|-------------|
| `/player` | Look up any player — rep, status, views & guestbook (dropdown) |
| `/community` | Leaderboard, activity & forum threads (dropdown) |

### Games
| Command | Description |
|---------|-------------|
| `/game` | Browse catalog or inspect a game — Vortex07 ratings & comments (dropdown) |

### Discord utility
| Command | Description |
|---------|-------------|
| `/avatar` | User avatar |
| `/userinfo` | Discord user info |
| `/serverinfo` | Server info |

### Moderation
| Command | Description |
|---------|-------------|
| `/ban` | Ban a member (optional message purge) |
| `/unban` | Unban by user ID |
| `/banlist` | View recent bans |
| `/kick` | Kick a member |
| `/timeout` | Timeout a member |
| `/untimeout` | Remove a timeout |
| `/warn` | Issue a warning |
| `/warnings` | View or clear warnings |
| `/delwarn` | Remove a specific warning case |
| `/clear` | Bulk delete messages |
| `/purge` | Delete messages from one member |
| `/slowmode` | Set channel slowmode |
| `/lock` | Lock channel for @everyone |
| `/unlock` | Unlock channel |

### Owner (OWNER_IDS only — not mods)
| Command | Description |
|---------|-------------|
| `/announce` | Post Vortex07 extension update |
| `/broadcast` | Send embed announcement to a channel |
| `/sessions` | All linked accounts & session health |
| `/linklookup` | Deep inspect a user's link |
| `/unlinkuser` | Force-unlink any Discord user |
| `/syncsessions` | Re-validate all sessions via API |
| `/apistats` | Local API monitoring stats |
| `/apireset` | Reset API monitoring counters |
| `/v07probe` | Probe Vortex07 cloud API |
| `/deploycmds` | Re-register slash commands |
| `/upgradeserver` | Edit-only polish — role colours, topics, optional pins. **VORTEX category frozen** |
| `/guildscan` | Full ID scan → `data/guild-inventory.json` |
| `/extractchat` | Pull N recent messages → `vortex07/dev/chat-extracts/` |
| `/guildaudit` | Deep server audit |
| `/shutdown` | Stop bot + API (`confirm:true`) |

## Server setup

See [docs/SERVER.md](docs/SERVER.md) for recommended channel layout, pinned messages, and roles.

**One-shot apply:** as a bot owner (`OWNER_IDS`), run `/guildscan` first, then `/upgradeserver`. The **🟪 VORTEX** category (`1517286604052365392`) and its channels are never modified.

## Links

- Extension repo: `vortex07` (Chrome extension)
- Community: https://discord.gg/bVq4fTeDVS
- playvortex.io: https://playvortex.io
