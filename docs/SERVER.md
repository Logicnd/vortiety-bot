# Vortex Discord server guide

Recommended layout for your **Vortex fan server** (bot + Vortex07 extension). Tweak names to match your `· channel-name` style.

## Main community server

### START
| Channel | Purpose | Pinned message |
|---------|---------|----------------|
| `· welcome` | Auto welcome from Vortality + short intro | "Welcome to Vortex — home for playvortex.io fans and Vortex07 users." |
| `· rules` | Server rules (use Discord rules channel if you want) | 5–8 bullet rules: be respectful, no leaks without spoiler, no self-promo spam, English in main chat, follow playvortex ToS |

### VORTEX (product)
| Channel | Purpose |
|---------|---------|
| `· devlogs` | Extension/bot development updates (you post) |
| `· progress` | WIP screenshots, small wins |
| `· extension-updates` | **Rename** one of your duplicate `announcements` channels to this — version bumps only |

Remove the duplicate `announcements` in IMPORTANT vs VORTEX. Keep **one** announcements channel:

### IMPORTANT
| Channel | Purpose |
|---------|---------|
| `· announcements` | Big news only: releases, downtime, major features |

### COMMUNITY
| Channel | Purpose |
|---------|---------|
| `· chat` | General talk |
| `· commands` | Bot command spam (`/lookup`, `/game`, `/leaderboard`) |
| `· suggestions` | Forum channel OR text — feature ideas for extension/bot |
| `· bug-reports` | Repro steps + browser version |

### Optional (when you grow)
- `· media` — screenshots from playvortex
- `· off-topic` — non-Vortex chat
- `· support` — help installing the extension

## Extension support server (second server)

Your screenshot shows `suggestions`, `updates`, `leaks`. Good minimal set:

| Channel | Purpose |
|---------|---------|
| `· updates` | Extension releases (webhook from `UPDATES_WEBHOOK_URL`) |
| `· suggestions` | Forum for feature requests |
| `· leaks` | Teasers / early previews (slow mode recommended) |
| `· chat` | Support & discussion |

## Roles (simple)

| Role | Who |
|------|-----|
| `owner` | You |
| `dev` | Extension/bot contributors |
| `booster` | Nitro boosters (matches in-game booster badge vibe) |
| `linked` | Optional: users who ran `/link` (manual or bot role later) |
| `member` | Default after rules |

## Bot setup checklist

1. Add `WELCOME_CHANNEL_ID` to `.env` → ID of `· welcome`
2. Set `UPDATES_WEBHOOK_URL` → `· updates` in extension server (optional fallback for extension posts)
3. Enable **Server Members Intent** in Discord Developer Portal (for join events)
4. Pin in `· commands`:
   ```
   /help — all commands
   /extension — what Vortex07 is
   /lookup <username> — find a player
   /link — link playvortex (safe code flow, no password)
   /leaderboard — top rep
   ```

## Sample welcome pin (`· welcome`)

```
Welcome to Vortex

This server is for fans of playvortex.io and the Vortex07 Chrome extension.

Get started
· Read · rules
· Install Vortex07 (link in · extension-updates when live)
· Play at https://playvortex.io
· Use /help in · commands

Extension adds retro UI, reputation, game ratings, forum overlay, and more.
```

## Sample rules pin

```
1. Respect everyone — no harassment or slurs
2. No NSFW
3. Don't share other people's private info
4. Keep bot commands in · commands
5. Suggestions go in · suggestions — be specific
6. We are not affiliated with Roblox or playvortex staff unless stated
```

## Branding tips

- Server icon: use `assets/icons/icon128.png` from the extension repo
- Embed color: `#5c4a9e` (Vortex purple — already used by Vortality)
- Channel naming: keep lowercase `· name` — it's clean and on-brand

## Cross-link

Extension settings already point to `https://discord.gg/bVq4fTeDVS`. Use the **same invite** in bot `/extension` and server About Me so everything feels one community.
