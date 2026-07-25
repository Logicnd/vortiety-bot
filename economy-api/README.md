# vortiety-economy

Public Vertex Points API for Discord Vortality + the Vortex07 extension chip.

Deploy as its **own** Vercel project with Root Directory `economy-api`.

## Env

| Variable | Required | Description |
|----------|----------|-------------|
| `REDIS_URL` | yes | **Dedicated** Upstash Redis — never the forum/`vortex07-api` DB |
| `ECONOMY_SECRET` | yes | HMAC secret shared with the Discord bot |

## Routes

- `GET /health`
- `GET /v1/economy/catalog`
- `GET /v1/economy/me?playvortexId=`
- `GET /v1/economy/wallet?discordId=` (HMAC)
- `POST /v1/economy/daily|weekly|buy|equip` (HMAC for Discord id)
- `POST /v1/economy/bind/start` (HMAC)
- `POST /v1/economy/bind/complete` (code + playvortexId)

## Deploy

```bash
# from repo root — link project with Root Directory = economy-api
cd economy-api
npm install
vercel --prod
```

Or: Git push to `Logicnd/vortiety-bot` with Vercel Root Directory set to `economy-api`.
