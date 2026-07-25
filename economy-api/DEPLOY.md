# Deploy / env for vortiety-economy

Project: https://vercel.com/kieranhoath3-1129s-projects/vortiety-economy
Live: https://vortiety-economy.vercel.app

## Required env (Vercel project settings)

1. Create a **new** Upstash Redis database (do NOT reuse vortex07-api / forum Redis).
2. In Vercel ? vortiety-economy ? Settings ? Environment Variables:
   - `REDIS_URL` = Upstash redis://... connection string
   - `ECONOMY_SECRET` = `vortex07-vote-hmac-v2-5-0-playvortex` (must match bot `.env`)
3. Redeploy (Deployments ? Redeploy) after saving env.

## Bot

Restart Vortality after pulling these changes. `/economy daily` works via local fallback until Redis is set; `/economy bind` needs cloud Redis so the extension chip can complete the code.
